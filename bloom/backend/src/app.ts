
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import cookieParser from "cookie-parser";
import { createRequire } from "node:module";

import { config } from "./config.js";
import { HttpError } from "./lib.js";
import { account } from "./routes/account.js";
import { taskRoutes } from "./routes/tasks.js";
import { journal } from "./routes/journal.js";

const require = createRequire(import.meta.url);
const helmet = require("helmet") as () => express.RequestHandler;

export const app = express();

// The Next.js server proxies /api to us, so trust that one local hop.
app.set("trust proxy", "loopback");

app.use(helmet());
app.use(express.json({ limit: "600kb" }));
app.use(cookieParser());

// CSRF defence: browsers must send state changes from our own frontend.
app.use((req, _res, next) => {
  const origin = req.get("origin");

  if (req.method !== "GET" && origin && origin !== config.frontendOrigin) {
    throw new HttpError(403, "Request origin not allowed.");
  }

  next();
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api", account);
app.use("/api/tasks", taskRoutes);
app.use("/api/journal", journal);

app.use((_req, res) => {
  res.status(404).json({ error: "Not found." });
});

app.use(
  (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      return void res
        .status(err.status)
        .json({ error: err.message, code: err.code });
    }

    const status = (err as { status?: number }).status;

    if (status && status < 500) {
      return void res
        .status(status)
        .json({ error: "That request could not be read." });
    }

    console.error(err);
    res.status(500).json({ error: "Something went wrong on our side." });
  }
);
