import { randomUUID } from "node:crypto";
import { Schema, model, type InferSchemaType } from "mongoose";

// String UUIDs keep ids identical in the database, the API and the URLs.
const id = { type: String, default: () => randomUUID() };
const owner = { type: String, required: true };
const text = (fallback?: string) =>
  fallback === undefined ? { type: String, required: true } : { type: String, default: fallback };
const optionalDate = { type: Date, default: null };

const userSchema = new Schema(
  {
    _id: id,
    email: { type: String, required: true, unique: true },
    passwordHash: text(),
    name: text(),
    nickname: text("beautiful"),
    bio: text(""),
    avatar: { type: String, default: null },
    preferences: { type: Schema.Types.Mixed, default: () => ({}) },
    journalPasswordHash: { type: String, default: null },
    journalRecoveryHash: { type: String, default: null },
    failedUnlocks: { type: Number, default: 0 },
    unlockBlockedUntil: optionalDate,
  },
  { timestamps: true, minimize: false },
);

const sessionSchema = new Schema({
  _id: { type: String, required: true }, // SHA-256 of the cookie token
  userId: { ...owner, index: true },
  expiresAt: { type: Date, required: true, expires: 0 }, // MongoDB removes expired sessions
  journalUnlockedUntil: optionalDate,
});

const taskSchema = new Schema(
  {
    _id: id,
    userId: owner,
    title: text(),
    description: text(""),
    date: text(), // YYYY-MM-DD in the user's local calendar
    deadline: { type: String, default: null }, // YYYY-MM-DDTHH:mm, local
    priority: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    category: text("Personal"),
    completed: { type: Boolean, default: false },
    completedAt: optionalDate,
  },
  { timestamps: true },
);
taskSchema.index({ userId: 1, date: 1 });

const entrySchema = new Schema(
  {
    _id: id,
    userId: owner,
    date: text(),
    title: text(), // encrypted
    content: text(), // encrypted
    mood: { type: String, default: null },
  },
  { timestamps: true, collection: "journal_entries" },
);
entrySchema.index({ userId: 1, date: -1 });

export const User = model("User", userSchema);
export const Session = model("Session", sessionSchema);
export const Task = model("Task", taskSchema);
export const Entry = model("Entry", entrySchema);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: string };
export type SessionDoc = InferSchemaType<typeof sessionSchema> & { _id: string };
export type TaskDoc = InferSchemaType<typeof taskSchema> & { _id: string };
export type EntryDoc = InferSchemaType<typeof entrySchema> & { _id: string; updatedAt: Date };
