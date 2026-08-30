import "server-only";

import { fal } from "@fal-ai/client";

import type { VisualDelta, VisualState } from "@/types/jam";

export type CollectiveImageGenerationKind = "initial" | "evolve" | "placeholder";

export type CollectiveImageProviderType = "fal-fast-lcm" | "openai" | "streamdiffusion";

export type CollectiveImageResult = {
  imageUrl: string;
  provider: CollectiveImageProviderType | "local-placeholder";
  model: string;
  generationKind: CollectiveImageGenerationKind;
  latencyMs: number;
};

export type InitialImageInput = {
  visualState: VisualState;
  visualDelta: VisualDelta;
};

export type EvolveImageInput = InitialImageInput & {
  previousImageUrl: string;
};

export interface CollectiveImageProvider {
  createInitialImage(input: InitialImageInput): Promise<CollectiveImageResult>;
  evolveImage(input: EvolveImageInput): Promise<CollectiveImageResult>;
}

const DEFAULT_WIDTH = 512;
const DEFAULT_HEIGHT = 512;
const DEFAULT_STRENGTH = 0.35;
const DEFAULT_STEPS = 3;
const DEFAULT_GUIDANCE_SCALE = 1.5;

export function collectiveImageProviderType(): CollectiveImageProviderType {
  const value = process.env.COLLECTIVE_IMAGE_PROVIDER;

  return value === "openai" || value === "streamdiffusion" ? value : "fal-fast-lcm";
}

function imageModel() {
  return process.env.COLLECTIVE_IMAGE_MODEL ?? "fal-ai/fast-lcm-diffusion/image-to-image";
}

export function collectiveImageWidth() {
  const value = Number(process.env.COLLECTIVE_IMAGE_WIDTH ?? DEFAULT_WIDTH);

  return Number.isFinite(value) && value > 0 ? value : DEFAULT_WIDTH;
}

export function collectiveImageHeight() {
  const value = Number(process.env.COLLECTIVE_IMAGE_HEIGHT ?? DEFAULT_HEIGHT);

  return Number.isFinite(value) && value > 0 ? value : DEFAULT_HEIGHT;
}

function liveSteps() {
  const value = Number(process.env.COLLECTIVE_IMAGE_LIVE_STEPS ?? DEFAULT_STEPS);

  return Number.isFinite(value) && value > 0 ? value : DEFAULT_STEPS;
}

function imageStrength() {
  const value = Number(process.env.COLLECTIVE_IMAGE_DEFAULT_STRENGTH ?? DEFAULT_STRENGTH);

  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : DEFAULT_STRENGTH;
}

function getFalKey() {
  return process.env.FAL_KEY?.trim() || null;
}

export function buildCollectiveImagePrompt(args: { visualState: VisualState; visualDelta: VisualDelta; hasPreviousImage: boolean }) {
  const changeLines = [
    ...args.visualDelta.add.map((item) => `add or reveal ${item}`),
    ...args.visualDelta.reduce.map((item) => `reduce ${item}`),
    ...args.visualDelta.emphasize.map((item) => `emphasize ${item}`),
    ...args.visualDelta.avoid.map((item) => `avoid ${item}`),
  ].slice(0, 12);

  return [
    "Loose conceptual design sketch, rough collage, incomplete and ambiguous, layered partial shapes, simplified human figures, exploratory spatial ideation.",
    "Avoid photorealism, cinematic lighting, advertising polish, hyper-detail, logos, readable text, final-looking solutions.",
    args.hasPreviousImage
      ? "Preserve the existing composition, spatial relationships, visual language, and main silhouettes. Apply only a small evolution."
      : "Start from the rough seed sketch and open it into a shared thinking image, not a final proposal.",
    `Core idea: ${args.visualState.coreIdea ?? args.visualDelta.note}`,
    `Emerging themes: ${args.visualState.emergingThemes.slice(-8).join(", ") || "open-ended collective creativity"}`,
    `Change now: ${changeLines.join("; ") || args.visualDelta.note}`,
  ].join("\n");
}

export function placeholderCollectiveImageSvg(args: { visualState: VisualState; visualDelta: VisualDelta; width?: number; height?: number }) {
  const width = args.width ?? collectiveImageWidth();
  const height = args.height ?? collectiveImageHeight();
  const motifs = [
    args.visualState.coreIdea ?? "",
    ...args.visualState.emergingThemes,
    ...args.visualState.objects,
    ...args.visualDelta.add,
    ...args.visualDelta.reduce.map((item) => `less ${item}`),
    ...args.visualDelta.emphasize,
  ]
    .filter(Boolean)
    .slice(-14);
  const seed = stableHash([args.visualDelta.note, ...motifs].join("|"));
  const palette = ["#1d2a22", "#b65b38", "#6f7f58", "#31566b", "#8d6b3f"];
  const marks = motifs.map((motif, index) => {
    const hash = stableHash(`${motif}:${index}:${seed}`);
    const x = 42 + (hash % Math.max(80, width - 84));
    const y = 52 + ((hash >>> 7) % Math.max(80, height - 104));
    const r = 12 + ((hash >>> 13) % 28);
    const color = palette[hash % palette.length];
    const opacity = 0.26 + ((hash >>> 19) % 30) / 100;

    if (motif.startsWith("less ")) {
      return `<path d="M${x - r} ${y - r} L${x + r} ${y + r} M${x + r} ${y - r} L${x - r} ${y + r}" fill="none" stroke="${color}" stroke-width="3" opacity="${opacity}"/>`;
    }

    return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="${2 + (index % 3)}" opacity="${opacity}"/><path d="M${x - r - 8} ${y + r} C ${x - 4} ${y - r}, ${x + r} ${y + r + 12}, ${x + r + 24} ${y - 6}" fill="none" stroke="${color}" stroke-width="3" opacity="${Math.min(0.7, opacity + 0.12)}"/>`;
  });
  const baselineOffset = seed % 80;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#f4f0e8"/><path d="M${width * 0.08} ${height * 0.7} C ${width * 0.2} ${height * 0.48}, ${width * 0.42} ${height * 0.82}, ${width * 0.62} ${height * 0.62} S ${width * 0.76} ${height * 0.48}, ${width * 0.92} ${height * (0.32 + baselineOffset / 600)}" fill="none" stroke="#071016" stroke-width="4"/><path d="M${width * 0.12} ${height * (0.28 + baselineOffset / 900)} C ${width * 0.28} ${height * 0.18}, ${width * 0.48} ${height * 0.23}, ${width * 0.62} ${height * 0.36} S ${width * 0.79} ${height * 0.52}, ${width * 0.88} ${height * 0.24}" fill="none" stroke="#6f7f58" stroke-width="5" opacity="0.55"/>${marks.join("")}</svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function stableHash(value: string) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function dataUrlToBlob(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);

  if (!match) {
    return null;
  }

  return new Blob([Buffer.from(match[2], "base64")], { type: match[1] });
}

async function imageUrlToBlob(imageUrl: string) {
  if (imageUrl.startsWith("data:")) {
    return dataUrlToBlob(imageUrl);
  }

  const response = await fetch(imageUrl);

  if (!response.ok) {
    return null;
  }

  return response.blob();
}

function firstOutputImageUrl(result: unknown) {
  const payload = result as { data?: { images?: Array<{ url?: string; file_data?: string }> }; images?: Array<{ url?: string; file_data?: string }> };
  const image = payload.data?.images?.[0] ?? payload.images?.[0];

  return image?.file_data ?? image?.url ?? null;
}

async function runFalImageToImage(args: {
  visualState: VisualState;
  visualDelta: VisualDelta;
  previousImageUrl: string;
  generationKind: CollectiveImageGenerationKind;
}) {
  const started = Date.now();
  const key = getFalKey();
  const model = imageModel();

  if (!key) {
    return {
      imageUrl: placeholderCollectiveImageSvg(args),
      provider: "local-placeholder",
      model: "local-placeholder",
      generationKind: "placeholder",
      latencyMs: Date.now() - started,
    } satisfies CollectiveImageResult;
  }

  const image = await imageUrlToBlob(args.previousImageUrl);

  if (!image) {
    return {
      imageUrl: placeholderCollectiveImageSvg(args),
      provider: "local-placeholder",
      model: "local-placeholder",
      generationKind: "placeholder",
      latencyMs: Date.now() - started,
    } satisfies CollectiveImageResult;
  }

  fal.config({ credentials: key });

  try {
    const result = await fal.subscribe(model, {
      input: {
        image_url: image,
        prompt: buildCollectiveImagePrompt({
          visualState: args.visualState,
          visualDelta: args.visualDelta,
          hasPreviousImage: args.generationKind === "evolve",
        }),
        negative_prompt: "photorealistic, cinematic, polished advertising, readable text, logo, final product render, hyper detailed",
        image_size: {
          width: collectiveImageWidth(),
          height: collectiveImageHeight(),
        },
        num_images: 1,
        num_inference_steps: liveSteps(),
        guidance_scale: DEFAULT_GUIDANCE_SCALE,
        strength: imageStrength(),
        format: "jpeg",
        sync_mode: true,
        expand_prompt: false,
        enable_safety_checker: true,
      },
      logs: false,
    });

    const imageUrl = firstOutputImageUrl(result);

    if (!imageUrl) {
      throw new Error("fal Fast LCM returned no image.");
    }

    return {
      imageUrl,
      provider: "fal-fast-lcm",
      model,
      generationKind: args.generationKind,
      latencyMs: Date.now() - started,
    } satisfies CollectiveImageResult;
  } catch (error) {
    console.warn("Collective Image fal unavailable; using local visual fallback.", error);

    return {
      imageUrl: placeholderCollectiveImageSvg(args),
      provider: "local-placeholder",
      model: "local-placeholder",
      generationKind: "placeholder",
      latencyMs: Date.now() - started,
    } satisfies CollectiveImageResult;
  }
}

export class FalFastLCMProvider implements CollectiveImageProvider {
  async createInitialImage(input: InitialImageInput) {
    return runFalImageToImage({
      ...input,
      previousImageUrl: placeholderCollectiveImageSvg(input),
      generationKind: "initial",
    });
  }

  async evolveImage(input: EvolveImageInput) {
    return runFalImageToImage({
      ...input,
      generationKind: "evolve",
    });
  }
}

export function getCollectiveImageProvider(): CollectiveImageProvider {
  return new FalFastLCMProvider();
}
