import { AuditLog } from "../models/AuditLog.js";

export async function logAudit(callId, event, detail = "", meta = {}) {
  try {
    await AuditLog.create({ callId, event, detail, meta });
  } catch (e) {
    console.error("audit log failed", e.message);
  }
}
