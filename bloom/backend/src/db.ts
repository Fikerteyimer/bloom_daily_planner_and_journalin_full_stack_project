import mongoose from "mongoose";
import { config } from "./config.js";
import { Entry, Session, Task, User } from "./models.js";

export async function connect() {
  await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 8000 });
  // Build indexes (including unique email) before serving requests.
  await Promise.all([User.init(), Session.init(), Task.init(), Entry.init()]);
}

export const disconnect = () => mongoose.disconnect();
