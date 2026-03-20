import mongoose from "mongoose";

const questionnaireItemSchema = new mongoose.Schema(
  {
    id: String,
    topic: String,
    asked: Boolean,
    evidence: { type: String, default: "" }
  },
  { _id: false }
);

const keywordSchema = new mongoose.Schema(
  {
    label: String,
    icon: { type: String, default: "📌" },
    count: { type: Number, default: 1 }
  },
  { _id: false }
);

const evidenceQuoteSchema = new mongoose.Schema(
  {
    quote: String,
    context: { type: String, default: "" }
  },
  { _id: false }
);

const callSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    originalName: { type: String, required: true },
    storedPath: { type: String, required: true },
    mimeType: { type: String, default: "audio/mpeg" },
    sizeBytes: { type: Number, default: 0 },
    /** SHA-256 of file bytes — unique per user (compound index) */
    fileHash: { type: String, required: true },
    durationSec: { type: Number, default: null },
    agentName: { type: String, default: "Sales Rep" },
    status: {
      type: String,
      enum: ["pending", "transcribing", "analyzing", "completed", "failed"],
      default: "pending",
      index: true
    },
    errorMessage: { type: String, default: "" },
    transcript: { type: String, default: "" },
    transcriptSegments: { type: [mongoose.Schema.Types.Mixed], default: [] },
    analysis: {
      summary: { type: String, default: "" },
      sentiment: { type: String, enum: ["positive", "neutral", "negative"], default: "neutral" },
      sentimentConfidence: { type: Number, default: 0 },
      overallCallScore: { type: Number, default: 0 },
      scoringRationale: { type: String, default: "" },
      talkTime: {
        agentPercent: { type: Number, default: 50 },
        customerPercent: { type: Number, default: 50 },
        method: { type: String, default: "llm_estimate" }
      },
      agentScores: {
        communicationClarity: { type: Number, default: 5 },
        politeness: { type: Number, default: 5 },
        businessKnowledge: { type: Number, default: 5 },
        problemHandling: { type: Number, default: 5 },
        listeningAbility: { type: Number, default: 5 }
      },
      questionnaire: { type: [questionnaireItemSchema], default: [] },
      keywords: { type: [keywordSchema], default: [] },
      actionItems: { type: [String], default: [] },
      positiveObservations: { type: [String], default: [] },
      negativeObservations: { type: [String], default: [] },
      coachingSuggestions: { type: [String], default: [] },
      alerts: { type: [String], default: [] },
      evidenceQuotes: { type: [evidenceQuoteSchema], default: [] },
      conversationQualityNotes: { type: String, default: "" }
    },
    processingStartedAt: { type: Date, default: null },
    processingFinishedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

callSchema.index({ userId: 1, fileHash: 1 }, { unique: true });
callSchema.index({ userId: 1, createdAt: -1 });
callSchema.index({ "analysis.sentiment": 1 });

export const Call = mongoose.model("Call", callSchema);
