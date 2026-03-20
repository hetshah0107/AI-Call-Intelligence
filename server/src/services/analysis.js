import { getOpenAI } from "./openaiClient.js";
import { BUSINESS_QUESTIONS } from "../constants/businessQuestionnaire.js";

const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
    properties: {
      summary: { type: "string", description: "2–4 sentences: purpose, topics, outcome" },
      sentiment: { type: "string", enum: ["positive", "neutral", "negative"] },
      sentimentConfidence: { type: "number", description: "0–1" },
      overallCallScore: { type: "number", description: "0–10 weighted quality score" },
      scoringRationale: { type: "string" },
      talkTime: {
        type: "object",
        additionalProperties: false,
        properties: {
          agentPercent: { type: "number" },
          customerPercent: { type: "number" }
        },
        required: ["agentPercent", "customerPercent"]
      },
      agentScores: {
        type: "object",
        additionalProperties: false,
        properties: {
          communicationClarity: { type: "number" },
          politeness: { type: "number" },
          businessKnowledge: { type: "number" },
          problemHandling: { type: "number" },
          listeningAbility: { type: "number" }
        },
        required: [
          "communicationClarity",
          "politeness",
          "businessKnowledge",
          "problemHandling",
          "listeningAbility"
        ]
      },
      questionnaire: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            id: { type: "string" },
            topic: { type: "string" },
            asked: { type: "boolean" },
            evidence: { type: "string" }
          },
          required: ["id", "topic", "asked", "evidence"]
        }
      },
      keywords: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            label: { type: "string" },
            icon: { type: "string" },
            count: { type: "number" }
          },
          required: ["label", "icon", "count"]
        }
      },
      actionItems: { type: "array", items: { type: "string" } },
      positiveObservations: { type: "array", items: { type: "string" } },
      negativeObservations: { type: "array", items: { type: "string" } },
      coachingSuggestions: { type: "array", items: { type: "string" } },
      alerts: { type: "array", items: { type: "string" } },
      evidenceQuotes: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            quote: { type: "string" },
            context: { type: "string" }
          },
          required: ["quote", "context"]
        }
      },
      conversationQualityNotes: { type: "string" }
    },
    required: [
      "summary",
      "sentiment",
      "sentimentConfidence",
      "overallCallScore",
      "scoringRationale",
      "talkTime",
      "agentScores",
      "questionnaire",
      "keywords",
      "actionItems",
      "positiveObservations",
      "negativeObservations",
      "coachingSuggestions",
      "alerts",
      "evidenceQuotes",
      "conversationQualityNotes"
    ]
};

function buildQuestionnairePromptBlock() {
  return BUSINESS_QUESTIONS.map((q) => `${q.id} [${q.topic}]: ${q.text}`).join("\n");
}

export async function analyzeTranscript(transcript, agentName = "Sales Rep") {
  const openai = getOpenAI();
  const model = process.env.OPENAI_ANALYSIS_MODEL || "gpt-4o-mini";

  const system = `You are an expert sales QA analyst for kitchen cabinet sales calls.
Return ONLY valid JSON matching the schema. Be evidence-based: quote short snippets in evidence and evidenceQuotes when possible.
For questionnaire: use EXACTLY these 15 items with matching id and topic strings:
${BUSINESS_QUESTIONS.map((q) => `${q.id}|${q.topic}`).join("\n")}
Set asked=true if the rep clearly addressed the topic OR asked something semantically equivalent (not only verbatim).
Agent display name: ${agentName}.
Estimate talk-time split from dialogue patterns (labels like Agent:/Customer: if present, else infer from typical call flow). Percentages must sum to 100.
Scores 1–10 for agent dimensions; overallCallScore 0–10 weighted toward discovery, listening, and outcomes.
Keywords: 5–8 items with emoji icons, approximate mention importance as count (1–10).
Flag alerts for negative sentiment spikes, missed discovery, or quality issues.
`;

  const user = `Transcript:\n"""${transcript.slice(0, 120000)}"""`;

  const res = await openai.chat.completions.create({
    model,
    temperature: 0.2,
    messages: [
      { role: "system", content: system + "\n\nPredefined questions reference:\n" + buildQuestionnairePromptBlock() },
      { role: "user", content: user }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "call_analysis",
        strict: true,
        schema: ANALYSIS_JSON_SCHEMA
      }
    }
  });

  const raw = res.choices[0]?.message?.content;
  if (!raw) throw new Error("Empty analysis response");
  const parsed = JSON.parse(raw);

  parsed.talkTime = {
    ...parsed.talkTime,
    method: "llm_estimate"
  };

  // Ensure questionnaire order matches canonical list
  const byId = new Map(parsed.questionnaire.map((q) => [q.id, q]));
  parsed.questionnaire = BUSINESS_QUESTIONS.map((q) => {
    const hit = byId.get(q.id);
    return {
      id: q.id,
      topic: q.topic,
      asked: hit?.asked ?? false,
      evidence: hit?.evidence ?? ""
    };
  });

  return parsed;
}
