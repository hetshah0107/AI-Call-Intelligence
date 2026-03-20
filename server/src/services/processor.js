import { Call } from "../models/Call.js";
import { transcribeAudioFile } from "./transcription.js";
import { analyzeTranscript } from "./analysis.js";
import { logAudit } from "./audit.js";
import { formatWorkerError } from "../util/formatError.js";

let processing = false;

export async function processNextPending() {
  if (processing) return;
  processing = true;
  try {
    const next = await Call.findOneAndUpdate(
      { status: "pending" },
      { $set: { status: "transcribing", processingStartedAt: new Date() } },
      { sort: { createdAt: 1 }, new: true }
    );
    if (!next) return;

    await logAudit(next._id, "processing_started", "", { hash: next.fileHash });

    try {
      const { text, segments, durationSec } = await transcribeAudioFile(next.storedPath);
      await Call.findByIdAndUpdate(next._id, {
        status: "analyzing",
        transcript: text,
        transcriptSegments: segments,
        durationSec: durationSec ?? next.durationSec
      });
      await logAudit(next._id, "transcription_complete", `chars=${text.length}`);

      const analysis = await analyzeTranscript(text, next.agentName);
      await Call.findByIdAndUpdate(next._id, {
        status: "completed",
        analysis,
        processingFinishedAt: new Date(),
        errorMessage: ""
      });
      await logAudit(next._id, "analysis_complete", `score=${analysis.overallCallScore}`);
      setImmediate(() => processNextPending().catch(() => {}));
    } catch (err) {
      const msg = formatWorkerError(err);
      await Call.findByIdAndUpdate(next._id, {
        status: "failed",
        errorMessage: msg,
        processingFinishedAt: new Date()
      });
      await logAudit(next._id, "processing_failed", msg);
      setImmediate(() => processNextPending().catch(() => {}));
    }
  } finally {
    processing = false;
  }
}

export function startWorker(intervalMs = 2000) {
  setInterval(() => {
    processNextPending().catch((e) => console.error("worker tick", e));
  }, intervalMs);
}
