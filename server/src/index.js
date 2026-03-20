import "./env.js";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import morgan from "morgan";
import path from "path";
import { fileURLToPath } from "url";
import { authRouter } from "./routes/auth.js";
import { authRequired } from "./middleware/auth.js";
import { callsRouter } from "./routes/calls.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { startWorker } from "./services/processor.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const PORT = process.env.PORT || 4000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/call-intelligence";

if (!process.env.JWT_SECRET) {
  console.warn("Warning: JWT_SECRET is not set — authentication will fail until you add it to .env");
}

app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
app.use(express.json({ limit: "2mb" }));
app.use(morgan("dev"));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "call-intelligence-api" });
});

app.use("/api/auth", authRouter);
app.use("/api/dashboard", authRequired, dashboardRouter);
app.use("/api/calls", authRequired, callsRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Server error" });
});

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log("MongoDB connected");
  startWorker(2000);
  app.listen(PORT, () => console.log(`API http://localhost:${PORT}`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
