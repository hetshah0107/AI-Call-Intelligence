import express from "express";
import { Call } from "../models/Call.js";

export const dashboardRouter = express.Router();

dashboardRouter.get("/summary", async (req, res, next) => {
  try {
    const completed = await Call.find({ userId: req.userId, status: "completed" }).lean();
    const totalCallsProcessed = completed.length;
    const sentimentSplit = { positive: 0, neutral: 0, negative: 0 };
    let scoreSum = 0;
    let durationSum = 0;
    let durationCount = 0;
    const keywordMap = new Map();
    let actionItemsTotal = 0;

    for (const c of completed) {
      const s = c.analysis?.sentiment;
      if (s && sentimentSplit[s] != null) sentimentSplit[s] += 1;
      if (typeof c.analysis?.overallCallScore === "number") {
        scoreSum += c.analysis.overallCallScore;
      }
      if (c.durationSec != null && c.durationSec > 0) {
        durationSum += c.durationSec;
        durationCount += 1;
      }
      const kws = c.analysis?.keywords || [];
      for (const k of kws) {
        const key = (k.label || "").toLowerCase();
        if (!key) continue;
        keywordMap.set(key, (keywordMap.get(key) || 0) + (k.count || 1));
      }
      actionItemsTotal += (c.analysis?.actionItems || []).length;
    }

    const avgCallScore =
      totalCallsProcessed > 0 ? Math.round((scoreSum / totalCallsProcessed) * 10) / 10 : 0;
    const avgCallDurationSec =
      durationCount > 0 ? Math.round(durationSum / durationCount) : 0;

    const topKeywords = [...keywordMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([label, weight]) => ({ label, weight }));

    res.json({
      totalCallsProcessed,
      sentimentSplit,
      avgCallScore,
      avgCallDurationSec,
      topKeywords,
      actionItemsTotal
    });
  } catch (e) {
    next(e);
  }
});
