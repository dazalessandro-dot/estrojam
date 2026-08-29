import "server-only";

import type { VisualDelta, VisualState } from "@/types/jam";

export type CollectiveImageGenerationResult = {
  imageUrl: string;
  model: string;
  generationKind: "generation" | "edit" | "placeholder";
  latencyMs: number;
};

function getImageModel() {
  return process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1";
}

function buildPrompt(args: { visualState: VisualState; visualDelta: VisualDelta; hasPreviousImage: boolean }) {
  return [
    "Create one evolving collective visual for a facilitated creativity session.",
    "Style: conceptual design sketch, rough collage, unfinished, ambiguous, hand-drawn, layered partial shapes, simplified human figures, exploratory product/architectural ideation.",
    "Avoid photorealism, advertising polish, cinematic lighting, hyper-detail, readable text, logos, and any sense that the solution is final.",
    args.hasPreviousImage
      ? "Preserve the existing composition, visual language, spatial relationships, and important elements. Change only what the semantic delta implies."
      : "Create the first shared sketch as an open-ended thinking object, not a final proposal.",
    `Current collective state: ${JSON.stringify(args.visualState)}`,
    `Semantic delta to apply: ${JSON.stringify(args.visualDelta)}`,
  ].join("\n");
}

function placeholderSvg(args: { visualState: VisualState; visualDelta: VisualDelta }) {
  const title = args.visualState.coreIdea ?? args.visualDelta.note;
  const motifs = [...args.visualState.emergingThemes, ...args.visualDelta.add].slice(0, 8);
  const labels = motifs.map((motif, index) => {
    const x = 120 + ((index * 137) % 680);
    const y = 180 + ((index * 91) % 520);
    return `<circle cx="${x}" cy="${y}" r="${28 + (index % 3) * 12}" fill="none" stroke="#1d2a22" stroke-width="3" opacity="${0.28 + index * 0.05}"/><path d="M${x - 45} ${y + 42} C ${x - 12} ${y + 15}, ${x + 20} ${y + 65}, ${x + 60} ${y + 20}" fill="none" stroke="#b65b38" stroke-width="4" opacity="0.55"/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#f4f0e8"/><g opacity="0.95"><path d="M120 728 C 270 590, 430 810, 620 658 S 842 552, 900 392" fill="none" stroke="#071016" stroke-width="5"/><path d="M168 346 C 270 220, 482 246, 602 352 S 802 492, 846 250" fill="none" stroke="#6f7f58" stroke-width="6" opacity="0.55"/>${labels.join("")}<rect x="104" y="820" width="816" height="2" fill="#071016" opacity="0.25"/><text x="104" y="874" font-family="Arial, sans-serif" font-size="24" fill="#071016" opacity="0.45">${title.replace(/[<>&]/g, "").slice(0, 72)}</text></g></svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function b64ToDataUrl(b64: string, outputFormat = "png") {
  return `data:image/${outputFormat};base64,${b64}`;
}

function dataUrlToBlob(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);

  if (!match) {
    return null;
  }

  return new Blob([Buffer.from(match[2], "base64")], { type: match[1] });
}

async function previousImageToBlob(imageUrl: string) {
  if (imageUrl.startsWith("data:")) {
    return dataUrlToBlob(imageUrl);
  }

  const response = await fetch(imageUrl);

  if (!response.ok) {
    return null;
  }

  return response.blob();
}

async function generateFromOpenAI(args: {
  visualState: VisualState;
  visualDelta: VisualDelta;
  previousImageUrl: string | null;
}): Promise<CollectiveImageGenerationResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = getImageModel();
  const started = Date.now();

  if (!apiKey) {
    return {
      imageUrl: placeholderSvg(args),
      model: "local-placeholder",
      generationKind: "placeholder",
      latencyMs: Date.now() - started,
    };
  }

  const prompt = buildPrompt({
    visualState: args.visualState,
    visualDelta: args.visualDelta,
    hasPreviousImage: Boolean(args.previousImageUrl),
  });

  if (args.previousImageUrl) {
    const image = await previousImageToBlob(args.previousImageUrl);

    if (image) {
      const form = new FormData();
      form.append("model", model);
      form.append("image", image, "collective-image.png");
      form.append("prompt", prompt);
      form.append("size", "1024x1024");
      form.append("quality", "low");
      form.append("output_format", "png");

      const response = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
        },
        body: form,
      });

      if (!response.ok) {
        throw new Error(`OpenAI image edit failed with ${response.status}`);
      }

      const payload = (await response.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
      const edited = payload.data?.[0];

      if (!edited?.b64_json && !edited?.url) {
        throw new Error("OpenAI image edit returned no image.");
      }

      return {
        imageUrl: edited.b64_json ? b64ToDataUrl(edited.b64_json) : edited.url!,
        model,
        generationKind: "edit",
        latencyMs: Date.now() - started,
      };
    }
  }

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      prompt,
      size: "1024x1024",
      quality: "low",
      output_format: "png",
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI image generation failed with ${response.status}`);
  }

  const payload = (await response.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const image = payload.data?.[0];

  if (!image?.b64_json && !image?.url) {
    throw new Error("OpenAI image generation returned no image.");
  }

  return {
    imageUrl: image.b64_json ? b64ToDataUrl(image.b64_json) : image.url!,
    model,
    generationKind: args.previousImageUrl ? "edit" : "generation",
    latencyMs: Date.now() - started,
  };
}

export async function generateCollectiveImage(args: {
  visualState: VisualState;
  visualDelta: VisualDelta;
  previousImageUrl: string | null;
}) {
  return generateFromOpenAI(args);
}
