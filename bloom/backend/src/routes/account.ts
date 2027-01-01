
import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { Session, User } from "../models.js";
import {
  HttpError,
  SESSION_COOKIE,
  cookieOptions,
  parse,
  preferencesSchema,
  publicUser,
  requireAuth,
  startSession,
} from "../lib.js";

export const account = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many attempts. Please wait a few minutes." },
});

const email = z.string().trim().toLowerCase().pipe(z.email());
const password = z.string().min(8, "At least 8 characters").max(72);

account.post("/auth/register", limiter, async (req, res) => {
  const data = parse(
    z.object({ email, password, name: z.string().trim().min(1).max(60) }),
    req.body
  );

  const passwordHash = await bcrypt.hash(data.password, 12);

  const user = await User.create({
    email: data.email,
    name: data.name,
    passwordHash,
  }).catch((error) => {
    if (error.code === 11000) {
      throw new HttpError(409, "An account with that email already exists.");
    }
    throw error;
  });

  await startSession(res, user._id);
  res.status(201).json(publicUser(user));
});

account.post("/auth/login", limiter, async (req, res) => {
  const data = parse(
    z.object({ email, password: z.string().max(72) }),
    req.body
  );

  const user = await User.findOne({ email: data.email }).lean();

  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
    throw new HttpError(401, "Email or password is incorrect.");
  }

  await startSession(res, user._id);
  res.json(publicUser(user));
});

account.post("/auth/logout", requireAuth, async (req, res) => {
  await Session.deleteOne({ _id: req.session._id });
  res.clearCookie(SESSION_COOKIE, cookieOptions).status(204).end();
});

account.get("/me", requireAuth, (req, res) => {
  res.json(publicUser(req.user));
});

account.patch("/me", requireAuth, async (req, res) => {
  const data = parse(
    z.object({
      name: z.string().trim().min(1).max(60).optional(),
      nickname: z.string().trim().min(1).max(30).optional(),
      bio: z.string().max(300).optional(),
      avatar: z
        .string()
        .max(400_000, "Picture is too large")
        .regex(
          /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
          "Unsupported picture"
        )
        .nullable()
        .optional(),
      preferences: z.record(z.string(), z.unknown()).optional(),
    }),
    req.body
  );

  const { preferences, ...profile } = data;

  const merged = preferences
    ? parse(preferencesSchema, {
        ...req.user.preferences,
        ...preferences,
      })
    : undefined;

  const changes = { ...profile, ...(merged && { preferences: merged }) };

  if (Object.keys(changes).length === 0) {
    return void res.json(publicUser(req.user));
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    changes,
    { returnDocument: "after" }
  ).lean();

  res.json(publicUser(user!));
});

account.post("/me/password", limiter, requireAuth, async (req, res) => {
  const data = parse(
    z.object({
      current: z.string().max(72),
      next: password,
    }),
    req.body
  );

  if (!(await bcrypt.compare(data.current, req.user.passwordHash))) {
    throw new HttpError(403, "Current password is incorrect.");
  }

  await User.updateOne(
    { _id: req.user._id },
    { passwordHash: await bcrypt.hash(data.next, 12) }
  );

  // Sign out every other device.
  await Session.deleteMany({
    userId: req.user._id,
    _id: { $ne: req.session._id },
  });

  res.status(204).end();
});
