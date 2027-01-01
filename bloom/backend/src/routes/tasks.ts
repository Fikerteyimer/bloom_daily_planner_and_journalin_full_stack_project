import { Router } from "express";
import { z } from "zod";
import { Task, type TaskDoc } from "../models.js";
import { HttpError, isoDate, parse, requireAuth, uuidParam } from "../lib.js";

export const taskRoutes = Router();
taskRoutes.use(requireAuth);

const fields = {
  title: z.string().trim().min(1, "A task needs a title").max(140),
  description: z.string().max(2000),
  date: isoDate,
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).nullable(),
  priority: z.enum(["low", "medium", "high"]),
  category: z.string().trim().min(1).max(40),
};

const createSchema = z.object({
  title: fields.title,
  date: fields.date,
  description: fields.description.default(""),
  deadline: fields.deadline.default(null),
  priority: fields.priority.default("medium"),
  category: fields.category.default("Personal"),
});

const updateSchema = z.object({ ...fields, completed: z.boolean() }).partial();

const owned = (userId: string, id: string) => ({ _id: id, userId });

const reveal = (t: TaskDoc) => ({
  id: t._id,
  title: t.title,
  description: t.description,
  date: t.date,
  deadline: t.deadline,
  priority: t.priority,
  category: t.category,
  completed: t.completed,
  completedAt: t.completedAt,
});

taskRoutes.get("/", async (req, res) => {
  const q = parse(
    z.object({
      from: isoDate.optional(),
      to: isoDate.optional(),
      status: z.enum(["completed", "pending"]).optional(),
      priority: fields.priority.optional(),
      category: z.string().optional(),
    }),
    req.query,
  );
  const date = { ...(q.from && { $gte: q.from }), ...(q.to && { $lte: q.to }) };
  const rows = await Task.find({
    userId: req.user._id,
    ...(Object.keys(date).length && { date }),
    ...(q.status && { completed: q.status === "completed" }),
    ...(q.priority && { priority: q.priority }),
    ...(q.category && { category: q.category }),
  })
    .sort({ date: 1, createdAt: 1 })
    .lean();
  // Within a day, earliest deadline first and tasks without one last.
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.deadline ?? "~").localeCompare(b.deadline ?? "~"));
  res.json(rows.map(reveal));
});

taskRoutes.post("/", async (req, res) => {
  const data = parse(createSchema, req.body);
  const task = await Task.create({ ...data, userId: req.user._id });
  res.status(201).json(reveal(task));
});

taskRoutes.patch("/:id", async (req, res) => {
  const id = uuidParam(req);
  const data = parse(updateSchema, req.body);
  if (Object.keys(data).length === 0) throw new HttpError(400, "Nothing to update.");
  const completedAt = data.completed === undefined ? {} : { completedAt: data.completed ? new Date() : null };
  const task = await Task.findOneAndUpdate(
    owned(req.user._id, id),
    { ...data, ...completedAt },
    { returnDocument: "after" },
  ).lean();
  if (!task) throw new HttpError(404, "Task not found.");
  res.json(reveal(task));
});

taskRoutes.delete("/:id", async (req, res) => {
  const task = await Task.findOneAndDelete(owned(req.user._id, uuidParam(req)));
  if (!task) throw new HttpError(404, "Task not found.");
  res.status(204).end();
});
