import fs from "fs";
import path from "path";
import OpenAI from "openai";
import { getOpenAI } from "./openaiClient.js";

const MAX_BYTES = 25 * 1024 * 1024; // OpenAI Whisper API limit
const TRANSCRIBE_ATTEMPTS = parseInt(process.env.WHISPER_TRANSCRIBE_ATTEMPTS || "4", 10);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function isRetryableTranscribeError(err) {
  const name = err?.name || "";
  const msg = `${err?.message || ""} ${err?.cause?.message || ""} ${err?.cause?.code || ""}`;
  if (/Authentication|401|API key|invalid_api_key/i.test(msg)) return false;
  return (
    name === "APIConnectionError" ||
    name === "APIConnectionTimeoutError" ||
    /ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|EPIPE|socket hang up|fetch failed|network/i.test(
      msg
    )
  );
}

export async function transcribeAudioFile(filePath) {
  const stat = await fs.promises.stat(filePath);
  if (stat.size > MAX_BYTES) {
    throw new Error(
      `Audio file exceeds ${MAX_BYTES / 1024 / 1024}MB Whisper API limit. Trim or compress the file.`
    );
  }

  /** Full buffer + File upload avoids mid-stream ECONNRESET issues from fs.ReadStream multipart. */
  const buf = await fs.promises.readFile(filePath);
  const baseName = path.basename(filePath);
  const openai = getOpenAI();

  let lastErr;
  for (let attempt = 1; attempt <= TRANSCRIBE_ATTEMPTS; attempt++) {
    const file = await OpenAI.toFile(buf, baseName);
    try {
      const result = await openai.audio.transcriptions.create({
        file,
        model: "whisper-1",
        response_format: "verbose_json"
      });
      const text = result.text || "";
      const segments = (result.segments || []).map((s) => ({
        start: s.start,
        end: s.end,
        text: s.text
      }));
      const durationSec = result.duration != null ? Math.round(result.duration) : null;
      return { text, segments, durationSec };
    } catch (err) {
      lastErr = err;
      if (!isRetryableTranscribeError(err) || attempt === TRANSCRIBE_ATTEMPTS) {
        throw err;
      }
      await sleep(1200 * 2 ** (attempt - 1));
    }
  }
  throw lastErr;
}
