/** Persist useful text for failed jobs (OpenAI often only sets message to "Connection error."). */
export function formatWorkerError(err) {
  const msg = err?.message || String(err);
  const cause = err?.cause;
  const causeStr = cause?.message || cause?.code || (typeof cause === "string" ? cause : "");
  let out = msg;
  if (causeStr && !msg.includes(causeStr)) {
    out = `${msg} (${causeStr})`;
  }
  if (/connection error\.?$/i.test(msg.trim()) || err?.name === "APIConnectionError") {
    out += " — Likely cannot reach api.openai.com (check internet, firewall, corporate proxy, VPN; try curl https://api.openai.com/v1/models from this server).";
  }
  return out.slice(0, 2000);
}
