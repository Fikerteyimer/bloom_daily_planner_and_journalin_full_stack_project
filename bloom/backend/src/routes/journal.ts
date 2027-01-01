import { Router, type NextFunction, type Request, type Response } from "express";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Entry, Session, User, type EntryDoc } from "../models.js";
import {
  HttpError, decrypt, encrypt, isoDate, parse, preferencesSchema, requireAuth, uuidParam,
} from "../lib.js";

export const journal = Router();
journal.use(requireAuth);

const MAX_ATTEMPTS = 5;
const BLOCK_MS = 5 * 60 * 1000;
/** Extra time so the browser can save a draft when its own idle timer fires. */
const GRACE_MS = 60 * 1000;

const secret = z.string().min(4, "At least 4 characters").max(72);

const lockMinutes = (req: Request) => preferencesSchema.parse(req.user.preferences).autoLockMinutes;
const unlockedUntil = (req: Request) => new Date(Date.now() + lockMinutes(req) * 60_000 + GRACE_MS);
const isUnlocked = (req: Request) =>
  Boolean(req.session.journalUnlockedUntil && req.session.journalUnlockedUntil > new Date());

async function setUnlocked(req: Request, until: Date | null) {
  await Session.updateOne({ _id: req.session._id }, { journalUnlockedUntil: until });
}

async function lockAllSessions(userId: string) {
  await Session.updateMany({ userId }, { journalUnlockedUntil: null });
}

/** Counts failed guesses per account, so changing IP or device does not help. */
async function guard(req: Request, check: () => Promise<boolean>, message: string) {
  const blocked = req.user.unlockBlockedUntil;
  if (blocked && blocked > new Date()) {
    throw new HttpError(429, "Too many wrong attempts. Your journal is resting for a few minutes.");
  }
  // Reserve the attempt before checking, so parallel requests cannot exceed the limit.
  const updated = await User.findOneAndUpdate(
    { _id: req.user._id },
    { $inc: { failedUnlocks: 1 } },
    { returnDocument: "after" },
  ).lean();
  const n = updated!.failedUnlocks;
  if (n > MAX_ATTEMPTS || !(await check())) {
    if (n >= MAX_ATTEMPTS) {
      await User.updateOne(
        { _id: req.user._id },
        { failedUnlocks: 0, unlockBlockedUntil: new Date(Date.now() + BLOCK_MS) },
      );
    }
    throw new HttpError(403, message);
  }
  await User.updateOne({ _id: req.user._id }, { failedUnlocks: 0, unlockBlockedUntil: null });
}

function newRecoveryCode() {
  return randomBytes(10).toString("hex").toUpperCase().match(/.{4}/g)!.join("-");
}
const normaliseCode = (code: string) => code.replace(/[^a-z0-9]/gi, "").toUpperCase();

async function storeSecret(userId: string, password: string) {
  const recoveryCode = newRecoveryCode();
  await User.updateOne(
    { _id: userId },
    {
      journalPasswordHash: await bcrypt.hash(password, 12),
      journalRecoveryHash: await bcrypt.hash(normaliseCode(recoveryCode), 12),
    },
  );
  return recoveryCode;
}

journal.get("/status", (req, res) => {
  res.json({
    configured: Boolean(req.user.journalPasswordHash),
    unlocked: isUnlocked(req),
    autoLockMinutes: lockMinutes(req),
  });
});

journal.post("/setup", async (req, res) => {
  const { password } = parse(z.object({ password: secret }), req.body);
  if (req.user.journalPasswordHash) throw new HttpError(409, "A journal password already exists.");
  const recoveryCode = await storeSecret(req.user._id, password);
  await setUnlocked(req, unlockedUntil(req));
  res.status(201).json({ recoveryCode });
});

journal.post("/unlock", async (req, res) => {
  const { password } = parse(z.object({ password: z.string().max(72) }), req.body);
  const hash = req.user.journalPasswordHash;
  if (!hash) throw new HttpError(409, "Create a journal password first.");
  await guard(req, () => bcrypt.compare(password, hash), "That password does not open this diary.");
  await setUnlocked(req, unlockedUntil(req));
  res.status(204).end();
});

journal.post("/lock", async (req, res) => {
  await setUnlocked(req, null);
  res.status(204).end();
});

journal.post("/change-password", async (req, res) => {
  const data = parse(z.object({ current: z.string().max(72), next: secret }), req.body);
  const hash = req.user.journalPasswordHash;
  if (!hash) throw new HttpError(409, "Create a journal password first.");
  await guard(req, () => bcrypt.compare(data.current, hash), "Current journal password is incorrect.");
  const recoveryCode = await storeSecret(req.user._id, data.next);
  await lockAllSessions(req.user._id);
  res.json({ recoveryCode });
});

// Reset needs BOTH the account password and the one-time recovery code.
journal.post("/reset", async (req, res) => {
  const data = parse(
    z.object({ accountPassword: z.string().max(72), recoveryCode: z.string().max(40), next: secret }),
    req.body,
  );
  const recovery = req.user.journalRecoveryHash;
  if (!recovery) throw new HttpError(409, "Create a journal password first.");
  await guard(
    req,
    async () =>
      (await bcrypt.compare(data.accountPassword, req.user.passwordHash)) &&
      (await bcrypt.compare(normaliseCode(data.recoveryCode), recovery)),
    "Account password or recovery code is incorrect.",
  );
  const recoveryCode = await storeSecret(req.user._id, data.next);
  await lockAllSessions(req.user._id);
  res.json({ recoveryCode });
});

// Last resort when the recovery code is lost: the diary is erased, never revealed.
journal.post("/erase", async (req, res) => {
  const data = parse(z.object({ accountPassword: z.string().max(72), confirm: z.literal("ERASE") }), req.body);
  await guard(req, () => bcrypt.compare(data.accountPassword, req.user.passwordHash), "Account password is incorrect.");
  // Entries go first: if anything fails midway, the password still guards what is left.
  await Entry.deleteMany({ userId: req.user._id });
  await User.updateOne({ _id: req.user._id }, { journalPasswordHash: null, journalRecoveryHash: null });
  await lockAllSessions(req.user._id);
  res.status(204).end();
});

// ---- Everything below requires an unlocked diary ----

async function requireUnlocked(req: Request, _res: Response, next: NextFunction) {
  if (!isUnlocked(req)) throw new HttpError(423, "Your journal is locked.", "JOURNAL_LOCKED");
  next();
}

journal.post("/touch", requireUnlocked, async (req, res) => {
  await setUnlocked(req, unlockedUntil(req));
  res.status(204).end();
});

const entrySchema = z.object({
  date: isoDate,
  title: z.string().trim().min(1, "Give your entry a title").max(140),
  content: z.string().max(50_000),
  mood: z.enum(["happy", "grateful", "sad", "anxious", "excited", "peaceful", "motivated"]).nullable(),
});

const reveal = (e: EntryDoc) => ({
  id: e._id,
  date: e.date,
  mood: e.mood,
  title: decrypt(e.title),
  content: decrypt(e.content),
  updatedAt: e.updatedAt,
});

const owned = (userId: string, id: string) => ({ _id: id, userId });

journal.get("/entries", requireUnlocked, async (req, res) => {
  const { q } = parse(z.object({ q: z.string().max(100).optional() }), req.query);
  const rows = await Entry.find({ userId: req.user._id }).sort({ date: -1, createdAt: -1 }).lean();
  let list = (rows as EntryDoc[]).map(reveal);
  if (q) {
    const needle = q.toLocaleLowerCase();
    list = list.filter((e) => `${e.title}\n${e.content}`.toLocaleLowerCase().includes(needle));
  }
  res.set("Cache-Control", "no-store").json(list);
});

journal.post("/entries", requireUnlocked, async (req, res) => {
  const data = parse(entrySchema, req.body);
  const row = await Entry.create({
    ...data, title: encrypt(data.title), content: encrypt(data.content), userId: req.user._id,
  });
  res.status(201).json(reveal(row as unknown as EntryDoc));
});

journal.put("/entries/:id", requireUnlocked, async (req, res) => {
  const id = uuidParam(req);
  const data = parse(entrySchema, req.body);
  const row = await Entry.findOneAndUpdate(
    owned(req.user._id, id),
    { ...data, title: encrypt(data.title), content: encrypt(data.content) },
    { returnDocument: "after" },
  ).lean();
  if (!row) throw new HttpError(404, "Entry not found.");
  res.json(reveal(row as EntryDoc));
});

journal.delete("/entries/:id", requireUnlocked, async (req, res) => {
  const row = await Entry.findOneAndDelete(owned(req.user._id, uuidParam(req)));
  if (!row) throw new HttpError(404, "Entry not found.");
  res.status(204).end();
});
