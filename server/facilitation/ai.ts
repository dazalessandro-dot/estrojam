import "server-only";

import { z } from "zod";

import { normalizeFourOptions } from "@/lib/facilitation/interventions";
import type { FacilitationIntervention, FacilitationOption } from "@/types/jam";

type IdeaInput = {
  text: string;
  sourceType?: string;
};

type AnalyzeArgs = {
  challenge: string;
  ideas: IdeaInput[];
  previousInterventions: FacilitationIntervention[];
};

const biasResultSchema = z.object({
  bias: z.object({
    label: z.string().trim().min(1).max(120),
    explanation: z.string().trim().min(1).max(400),
    evidenceSummary: z.string().trim().min(1).max(400),
  }),
  provocations: z.array(z.string().trim().min(1).max(180)).length(4),
});

const fieldMissionResultSchema = z.object({
  missions: z
    .array(
      z.object({
        type: z.string().trim().min(1).max(80),
        prompt: z.string().trim().min(1).max(180),
        rationaleForFacilitator: z.string().trim().max(240).optional(),
      }),
    )
    .length(4),
});

function textModel() {
  return process.env.OPENAI_TEXT_MODEL ?? "gpt-4o-mini";
}

function recentIdeaText(ideas: IdeaInput[]) {
  return ideas
    .slice(-60)
    .map((idea, index) => `${index + 1}. ${idea.text}`)
    .join("\n");
}

function fallbackBias(args: AnalyzeArgs) {
  const joined = args.ideas.map((idea) => idea.text.toLowerCase()).join(" ");
  const hasScreens = /app|screen|phone|mobile|digital|platform|interface|software|web/.test(joined);
  const hasOwnership = /own|owner|ownership|buy|sell|private/.test(joined);
  const hasEfficiency = /fast|quick|efficient|cheap|save time|automate/.test(joined);

  if (hasScreens) {
    return {
      bias: {
        label: "Digital interface assumption",
        explanation: "We seem to be assuming this needs a screen.",
        evidenceSummary: "Several ideas lean toward apps, platforms or digital interfaces.",
      },
      provocations: [
        "What if screens were forbidden?",
        "How could this work entirely through physical interaction?",
        "What if the user never touched a device?",
        "What would this become before electricity existed?",
      ],
    };
  }

  if (hasOwnership) {
    return {
      bias: {
        label: "Ownership assumption",
        explanation: "We seem to be assuming someone needs to own this.",
        evidenceSummary: "Current ideas refer to buying, selling, private use or ownership.",
      },
      provocations: [
        "What if nobody could own it?",
        "What if it only worked when shared?",
        "What if access mattered more than possession?",
        "What if ownership made the experience worse?",
      ],
    };
  }

  if (hasEfficiency) {
    return {
      bias: {
        label: "Efficiency assumption",
        explanation: "We seem to be assuming faster is better.",
        evidenceSummary: "Several ideas focus on speed, convenience or optimization.",
      },
      provocations: [
        "What if slowing down made it better?",
        "What if the waiting itself had value?",
        "What if this should create attention instead of saving time?",
        "What if inefficiency became the useful part?",
      ],
    };
  }

  return {
    bias: {
      label: "Product assumption",
      explanation: "We seem to be treating this as a thing to build.",
      evidenceSummary: args.ideas.length ? "The room has enough ideas to challenge the format of the solution." : "The challenge itself can be reframed.",
    },
    provocations: [
      "What if the answer was a ritual, not a product?",
      "What if nothing new could be built?",
      "What if people solved this for each other?",
      "What if the best solution disappeared after use?",
    ],
  };
}

function fallbackFieldMissions() {
  return {
    missions: [
      {
        type: "analogy",
        prompt: "Find something around you that solves a similar problem.",
        rationaleForFacilitator: "Grounds abstract thinking in an existing pattern.",
      },
      {
        type: "principle",
        prompt: "Photograph something people understand without instructions.",
        rationaleForFacilitator: "Surfaces intuitive affordances.",
      },
      {
        type: "behavior",
        prompt: "Find a place where people naturally cooperate.",
        rationaleForFacilitator: "Looks for social cues and coordination.",
      },
      {
        type: "unexpected_reference",
        prompt: "Find something unrelated that could teach us something here.",
        rationaleForFacilitator: "Pulls the room away from obvious examples.",
      },
    ],
  };
}

async function chatJson(prompt: string, schemaName: string) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return null;
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: textModel(),
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.8,
    }),
  });

  if (!response.ok) {
    throw new Error(`${schemaName} generation failed with ${response.status}`);
  }

  const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error(`${schemaName} generation returned no content.`);
  }

  return JSON.parse(content) as unknown;
}

export async function generateBiasBreakerOptions(args: AnalyzeArgs) {
  const fallback = fallbackBias(args);
  const previous = args.previousInterventions
    .filter((intervention) => intervention.type === "bias_breaker")
    .map((intervention) => intervention.selectedOption?.prompt ?? intervention.detectedBiasExplanation)
    .filter(Boolean)
    .join("\n");
  const prompt = [
    "You facilitate a human creativity session. Analyze current ideas and identify one useful assumption to challenge.",
    "Do not accuse participants. Say 'We seem to be assuming...' and generate exactly four meaningfully different provocative questions.",
    "The facilitator will choose; do not rank options and do not launch anything.",
    `Challenge: ${args.challenge}`,
    `Ideas:\n${recentIdeaText(args.ideas) || "No participant ideas yet. Use the challenge only."}`,
    `Previous Bias Breakers to avoid repeating:\n${previous || "None"}`,
    'Return JSON: {"bias":{"label":"","explanation":"","evidenceSummary":""},"provocations":["","","",""]}',
  ].join("\n\n");

  try {
    const parsed = biasResultSchema.parse((await chatJson(prompt, "Bias Breaker")) ?? fallback);
    return {
      detectedBiasLabel: parsed.bias.label,
      detectedBiasExplanation: parsed.bias.explanation,
      evidenceSummary: parsed.bias.evidenceSummary,
      options: normalizeFourOptions(parsed.provocations.map((item) => ({ prompt: item }))),
    };
  } catch {
    return {
      detectedBiasLabel: fallback.bias.label,
      detectedBiasExplanation: fallback.bias.explanation,
      evidenceSummary: fallback.bias.evidenceSummary,
      options: normalizeFourOptions(fallback.provocations.map((item) => ({ prompt: item }))),
    };
  }
}

export async function regenerateBiasBreakerOptions(args: {
  challenge: string;
  intervention: FacilitationIntervention;
}) {
  const fallbackPrompts = [
    "What if this had to work through sound?",
    "What if the environment itself was the interface?",
    "What if users never knew technology was involved?",
    "What if this had no visual interface at all?",
  ];
  const prompt = [
    "Generate exactly four new Bias Breaker provocations for the same assumption.",
    "Keep the detected bias unchanged. Make the four questions meaningfully different from each other and from the existing options.",
    `Challenge: ${args.challenge}`,
    `Detected assumption: ${args.intervention.detectedBiasExplanation ?? args.intervention.detectedBiasLabel}`,
    `Existing options: ${args.intervention.options.map((option) => option.prompt).join(" | ")}`,
    'Return JSON: {"provocations":["","","",""]}',
  ].join("\n\n");
  const schema = z.object({ provocations: z.array(z.string().trim().min(1).max(180)).length(4) });

  try {
    const parsed = schema.parse((await chatJson(prompt, "Bias Breaker regeneration")) ?? { provocations: fallbackPrompts });
    return normalizeFourOptions(parsed.provocations.map((item) => ({ prompt: item })));
  } catch {
    return normalizeFourOptions(fallbackPrompts.map((item) => ({ prompt: item })));
  }
}

export async function generateFieldInjectMissions(args: AnalyzeArgs): Promise<FacilitationOption[]> {
  const fallback = fallbackFieldMissions();
  const prompt = [
    "You facilitate a human creativity session. Create exactly four real-world Field Inject missions.",
    "The missions must make people look away from the screen and find or photograph something around them.",
    "Vary mission types: analogy, principle, failure, behavior, material, emotion, extreme, unexpected reference, or system.",
    "The facilitator will choose; do not rank options and do not launch anything.",
    `Challenge: ${args.challenge}`,
    `Ideas:\n${recentIdeaText(args.ideas) || "No participant ideas yet. Use the challenge only."}`,
    'Return JSON: {"missions":[{"type":"","prompt":"","rationaleForFacilitator":""},{"type":"","prompt":"","rationaleForFacilitator":""},{"type":"","prompt":"","rationaleForFacilitator":""},{"type":"","prompt":"","rationaleForFacilitator":""}]}',
  ].join("\n\n");

  try {
    const parsed = fieldMissionResultSchema.parse((await chatJson(prompt, "Field Inject")) ?? fallback);
    return normalizeFourOptions(parsed.missions);
  } catch {
    return normalizeFourOptions(fallback.missions);
  }
}

export function interpretFieldReference(explanation: string) {
  const keywords = Array.from(
    new Set(
      explanation
        .toLowerCase()
        .replace(/[^a-z0-9àèéìòù]+/gi, " ")
        .split(/\s+/)
        .filter((word) => word.length > 3),
    ),
  ).slice(0, 8);

  return {
    principle: explanation.slice(0, 240),
    keywords,
  };
}
