import OpenAI from "openai";

let _client;

export function getOpenAI() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error("OPENAI_API_KEY is not set");
  }
  if (!_client) {
    const timeoutMs = parseInt(process.env.OPENAI_TIMEOUT_MS || "900000", 10);
    const maxRetries = parseInt(process.env.OPENAI_MAX_RETRIES || "4", 10);
    _client = new OpenAI({
      apiKey: key,
      timeout: timeoutMs,
      maxRetries
    });
  }
  return _client;
}
