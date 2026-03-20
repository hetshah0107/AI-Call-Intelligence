import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import mongoose from "mongoose";
import { fileURLToPath } from "url";
import { Call } from "../models/Call.js";
import { logAudit } from "../services/audit.js";
import { processNextPending } from "../services/processor.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadRoot = path.join(__dirname, "../../uploads");

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(uploadRoot, { recursive: true });
    cb(null, uploadRoot);
  },
  filename: (_req, file, cb) => {
    const safe = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    cb(null, safe);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 26 * 1024 * 1024 }
});

async function hashFile(filePath) {
  const hash = crypto.createHash("sha256");
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath);
    stream.on("data", (c) => hash.update(c));
    stream.on("error", reject);
    stream.on("end", resolve);
  });
  return hash.digest("hex");
}

export const callsRouter = express.Router();

callsRouter.post("/upload", upload.single("audio"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Missing audio file (field name: audio)" });
    }
    const filePath = req.file.path;
    const fileHash = await hashFile(filePath);
    const agentName = (req.body?.agentName || "Sales Rep").toString().slice(0, 120);

    const existing = await Call.findOne({ userId: req.userId, fileHash });
    if (existing) {
      fs.unlink(filePath, () => {});
      if (existing.status === "failed") {
        await Call.findByIdAndUpdate(existing._id, {
          $set: {
            status: "pending",
            errorMessage: "",
            processingStartedAt: null,
            processingFinishedAt: null
          }
        });
        await logAudit(existing._id, "requeued_after_failed_duplicate_upload", fileHash);
        processNextPending().catch(() => {});
        const refreshed = await Call.findById(existing._id);
        return res.status(200).json({
          duplicate: true,
          requeued: true,
          message: "Previous run failed; recording re-queued for processing",
          call: refreshed
        });
      }
      await logAudit(existing._id, "upload_duplicate_ignored", fileHash);
      return res.status(200).json({
        duplicate: true,
        message: "Same file already processed (idempotent)",
        call: existing
      });
    }

    const doc = await Call.create({
      userId: req.userId,
      originalName: req.file.originalname,
      storedPath: filePath,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      fileHash,
      agentName,
      status: "pending"
    });
    await logAudit(doc._id, "upload_received", req.file.originalname, { size: req.file.size });

    processNextPending().catch(() => {});

    res.status(201).json({ duplicate: false, call: doc });
  } catch (e) {
    next(e);
  }
});

callsRouter.get("/", async (req, res, next) => {
  try {
    const {
      q,
      sentiment,
      agent,
      status,
      limit = "50",
      skip = "0"
    } = req.query;
    const filter = { userId: req.userId };
    if (sentiment) filter["analysis.sentiment"] = sentiment;
    if (agent) filter.agentName = new RegExp(agent.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    if (status) filter.status = status;

    if (q) {
      const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { transcript: rx },
        { "analysis.summary": rx },
        { agentName: rx },
        { originalName: rx }
      ];
    }

    const items = await Call.find(filter)
      .sort({ createdAt: -1 })
      .skip(Math.max(0, parseInt(skip, 10) || 0))
      .limit(Math.min(100, parseInt(limit, 10) || 50))
      .lean();

    const total = await Call.countDocuments(filter);

    res.json({ items, total });
  } catch (e) {
    next(e);
  }
});

callsRouter.post("/:id/retry", async (req, res, next) => {
  try {
    const call = await Call.findOne({ _id: req.params.id, userId: req.userId });
    if (!call) return res.status(404).json({ error: "Not found" });
    if (call.status !== "failed") {
      return res.status(400).json({ error: "Only failed calls can be retried" });
    }
    if (!fs.existsSync(call.storedPath)) {
      return res.status(400).json({ error: "Original audio file is missing; upload again" });
    }
    await Call.findByIdAndUpdate(call._id, {
      $set: {
        status: "pending",
        errorMessage: "",
        processingStartedAt: null,
        processingFinishedAt: null
      }
    });
    await logAudit(call._id, "manual_retry", "");
    processNextPending().catch(() => {});
    const updated = await Call.findById(call._id);
    res.json({ call: updated });
  } catch (e) {
    next(e);
  }
});

callsRouter.get("/compare", async (req, res, next) => {
  try {
    const raw = (req.query.ids || "")
      .toString()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    const ids = raw.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (!ids.length) {
      return res.status(400).json({ error: "Provide ids=comma,separated (valid Mongo ids)" });
    }
    const calls = await Call.find({ userId: req.userId, _id: { $in: ids }, status: "completed" }).lean();
    res.json({ calls });
  } catch (e) {
    next(e);
  }
});

callsRouter.get("/:id", async (req, res, next) => {
  try {
    const call = await Call.findOne({ _id: req.params.id, userId: req.userId });
    if (!call) return res.status(404).json({ error: "Not found" });
    res.json(call);
  } catch (e) {
    next(e);
  }
});

callsRouter.get("/:id/audio", async (req, res, next) => {
  try {
    const call = await Call.findOne({ _id: req.params.id, userId: req.userId });
    if (!call) return res.status(404).json({ error: "Not found" });
    if (!fs.existsSync(call.storedPath)) return res.status(404).json({ error: "Audio missing" });
    res.setHeader("Content-Type", call.mimeType || "audio/mpeg");
    res.sendFile(path.resolve(call.storedPath));
  } catch (e) {
    next(e);
  }
});

callsRouter.delete("/:id", async (req, res, next) => {
  try {
    const call = await Call.findOne({ _id: req.params.id, userId: req.userId });
    if (!call) return res.status(404).json({ error: "Not found" });
    fs.unlink(call.storedPath, () => {});
    await call.deleteOne();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
