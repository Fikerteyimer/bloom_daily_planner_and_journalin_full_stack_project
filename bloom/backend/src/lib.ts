import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { CookieOptions, NextFunction, Request, Response } from "express";
import { z } from "zod";
import { config } from "./config.js";
import { Session, User, type SessionDoc, type UserDoc } from "./models.js";

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, `${issue.path.join(".") || "input"}: ${issue.message}`);
  }
  return result.data;
}

export const uuidParam = (req: Request) => parse(z.uuid(), req.params.id);

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, "That date does not exist");

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

/** AES-256-GCM so journal text is unreadable in a database dump. */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", config.encryptionKey, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decrypt(stored: string): string {
  const raw = Buffer.from(stored, "base64");
  const decipher = createDecipheriv("aes-256-gcm", config.encryptionKey, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

export const SESSION_COOKIE = "bloom_session";
const SESSION_MS = 1000 * 60 * 60 * 24 * 14;
export const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: config.production,
  path: "/",
};

export async function startSession(res: Response, userId: string) {
  const token = newToken();
  await Session.create({
    _id: sha256(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_MS),
  });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
}

declare global {
  namespace Express {
    interface Request {
      user: UserDoc;
      session: SessionDoc;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string") throw new HttpError(401, "Please sign in.");
  const session = await Session.findById(sha256(token)).lean();
  if (!session || session.expiresAt < new Date()) throw new HttpError(401, "Please sign in.");
  const user = await User.findById(session.userId).lean();
  if (!user) throw new HttpError(401, "Please sign in.");
  req.user = user;
  req.session = session;
  next();
}

export function publicUser(u: UserDoc) {
  return {
    id: u._id,
    email: u.email,
    name: u.name,
    nickname: u.nickname,
    bio: u.bio,
    avatar: u.avatar,
    preferences: preferencesSchema.parse(u.preferences ?? {}),
    hasJournalPassword: Boolean(u.journalPasswordHash),
  };
}

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #f4a6c0");

export const preferencesSchema = z.object({
  theme: z.enum(["light", "dark"]).default("light"),
  background: hex.default("#fdf6f3"),
  accent: hex.default("#c2607f"),
  appFont: z.enum(["playfair", "lora", "dancing"]).default("playfair"),
  journalColor: hex.default("#fff8ef"),
  paperStyle: z.enum(["lined", "grid", "dotted", "plain", "floral"]).default("lined"),
  decorTheme: z.enum(["blossom", "starlight", "hearts"]).default("blossom"),
  decorations: z.boolean().default(true),
  journalFont: z.enum(["caveat", "lora", "nunito", "dancing", "playfair"]).default("caveat"),
  textSize: z.number().int().min(14).max(30).default(22),
  autoLockMinutes: z.number().int().min(1).max(60).default(5),
  taskReminders: z.boolean().default(false),
  journalReminder: z.boolean().default(false),
  journalReminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("20:00"),
});
