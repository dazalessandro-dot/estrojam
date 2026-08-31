import "server-only";

import { fal } from "@fal-ai/client";
import { deflateSync } from "node:zlib";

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
const DEFAULT_STRENGTH = 0.3;
const DEFAULT_STEPS = 2;
const DEFAULT_GUIDANCE_SCALE = 1.5;
const DEFAULT_PROVIDER_TIMEOUT_MS = 22_000;

export function collectiveImageProviderType(): CollectiveImageProviderType {
  const value = process.env.COLLECTIVE_IMAGE_PROVIDER;

  return value === "openai" || value === "streamdiffusion" ? value : "fal-fast-lcm";
}

function realtimeImageModel() {
  return process.env.COLLECTIVE_IMAGE_REALTIME_MODEL ?? "fal-ai/fast-lcm-diffusion";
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

function providerTimeoutMs() {
  const value = Number(process.env.COLLECTIVE_IMAGE_PROVIDER_TIMEOUT_MS ?? DEFAULT_PROVIDER_TIMEOUT_MS);

  return Number.isFinite(value) && value > 0 ? value : DEFAULT_PROVIDER_TIMEOUT_MS;
}

function getFalKey() {
  return process.env.FAL_KEY?.trim() || null;
}

async function createFalRealtimeToken(app: string, key: string) {
  const response = await fetch("https://rest.fal.ai/tokens/", {
    method: "POST",
    headers: {
      authorization: `Key ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      allowed_apps: [app.replace(/\/realtime$/, "")],
      token_expiration: 120,
    }),
  });

  if (!response.ok) {
    throw new Error(`fal realtime token request failed with ${response.status}.`);
  }

  const rawToken = await response.text();

  try {
    const payload = JSON.parse(rawToken) as string | { detail?: string };
    return typeof payload === "string" ? payload : payload.detail ?? rawToken;
  } catch {
    return rawToken;
  }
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

  return `data:image/png;base64,${createPlaceholderPng({
    width,
    height,
    seed,
    baselineOffset,
    marks,
    motifs,
  }).toString("base64")}`;
}

function createPlaceholderPng(args: {
  width: number;
  height: number;
  seed: number;
  baselineOffset: number;
  marks: string[];
  motifs: string[];
}) {
  const pixels = Buffer.alloc(args.width * args.height * 3);
  fill(pixels, args.width, args.height, [244, 240, 232]);
  const palette: Array<[number, number, number]> = [
    [29, 42, 34],
    [182, 91, 56],
    [111, 127, 88],
    [49, 86, 107],
    [141, 107, 63],
  ];

  drawCurve(pixels, args.width, args.height, [
    [args.width * 0.08, args.height * 0.7],
    [args.width * 0.2, args.height * 0.48],
    [args.width * 0.42, args.height * 0.82],
    [args.width * 0.62, args.height * 0.62],
    [args.width * 0.76, args.height * 0.48],
    [args.width * 0.92, args.height * (0.32 + args.baselineOffset / 600)],
  ], [7, 16, 22], 2);
  drawCurve(pixels, args.width, args.height, [
    [args.width * 0.12, args.height * (0.28 + args.baselineOffset / 900)],
    [args.width * 0.28, args.height * 0.18],
    [args.width * 0.48, args.height * 0.23],
    [args.width * 0.62, args.height * 0.36],
    [args.width * 0.79, args.height * 0.52],
    [args.width * 0.88, args.height * 0.24],
  ], [111, 127, 88], 2);

  args.motifs.forEach((motif, index) => {
    const hash = stableHash(`${motif}:${index}:${args.seed}`);
    const x = 42 + (hash % Math.max(80, args.width - 84));
    const y = 52 + ((hash >>> 7) % Math.max(80, args.height - 104));
    const r = 12 + ((hash >>> 13) % 28);
    const color = palette[hash % palette.length];

    if (motif.startsWith("less ")) {
      drawLine(pixels, args.width, args.height, x - r, y - r, x + r, y + r, color, 2);
      drawLine(pixels, args.width, args.height, x + r, y - r, x - r, y + r, color, 2);
      return;
    }

    drawCircle(pixels, args.width, args.height, x, y, r, color, 2);
    drawCurve(pixels, args.width, args.height, [
      [x - r - 8, y + r],
      [x - 4, y - r],
      [x + r, y + r + 12],
      [x + r + 24, y - 6],
    ], color, 2);
  });

  return encodePng(args.width, args.height, pixels);
}

function fill(pixels: Buffer, width: number, height: number, color: [number, number, number]) {
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      setPixel(pixels, width, height, x, y, color);
    }
  }
}

function setPixel(pixels: Buffer, width: number, height: number, x: number, y: number, color: [number, number, number]) {
  const px = Math.round(x);
  const py = Math.round(y);

  if (px < 0 || py < 0 || px >= width || py >= height) {
    return;
  }

  const index = (py * width + px) * 3;
  pixels[index] = color[0];
  pixels[index + 1] = color[1];
  pixels[index + 2] = color[2];
}

function drawLine(
  pixels: Buffer,
  width: number,
  height: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: [number, number, number],
  stroke = 1,
) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);

  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;

    for (let dx = -stroke; dx <= stroke; dx += 1) {
      for (let dy = -stroke; dy <= stroke; dy += 1) {
        if (dx * dx + dy * dy <= stroke * stroke) {
          setPixel(pixels, width, height, x + dx, y + dy, color);
        }
      }
    }
  }
}

function drawCurve(
  pixels: Buffer,
  width: number,
  height: number,
  points: Array<[number, number]>,
  color: [number, number, number],
  stroke = 1,
) {
  for (let index = 0; index < points.length - 1; index += 1) {
    drawLine(pixels, width, height, points[index][0], points[index][1], points[index + 1][0], points[index + 1][1], color, stroke);
  }
}

function drawCircle(
  pixels: Buffer,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  color: [number, number, number],
  stroke = 1,
) {
  for (let angle = 0; angle < Math.PI * 2; angle += 0.01) {
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;

    for (let offset = -stroke; offset <= stroke; offset += 1) {
      setPixel(pixels, width, height, x + offset, y, color);
      setPixel(pixels, width, height, x, y + offset, color);
    }
  }
}

function encodePng(width: number, height: number, pixels: Buffer) {
  const raw = Buffer.alloc((width * 3 + 1) * height);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * width * 3, (y + 1) * width * 3);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer) {
  const typeBuffer = Buffer.from(type);
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  typeBuffer.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), data.length + 8);

  return chunk;
}

const crcTable = new Uint32Array(256).map((_, index) => {
  let value = index;

  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }

  return value >>> 0;
});

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;

  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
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

function imageContentToDataUrl(content: unknown, contentType = "image/jpeg") {
  if (!content) {
    return null;
  }

  const bytes =
    content instanceof Uint8Array
      ? content
      : Array.isArray(content)
        ? Uint8Array.from(content)
        : typeof content === "object"
          ? Uint8Array.from(Object.values(content as Record<string, number>))
          : null;

  return bytes ? `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}` : null;
}

function firstOutputImageUrl(result: unknown) {
  const payload = result as {
    data?: { images?: Array<{ url?: string; file_data?: string; content?: unknown; content_type?: string }> };
    images?: Array<{ url?: string; file_data?: string; content?: unknown; content_type?: string }>;
  };
  const image = payload.data?.images?.[0] ?? payload.images?.[0];

  return image?.file_data ?? image?.url ?? imageContentToDataUrl(image?.content, image?.content_type ?? "image/jpeg") ?? null;
}

function falInput(args: {
  visualState: VisualState;
  visualDelta: VisualDelta;
  imageUrl: Blob | string;
  hasPreviousImage: boolean;
}) {
  return {
    image_url: args.imageUrl,
    prompt: buildCollectiveImagePrompt({
      visualState: args.visualState,
      visualDelta: args.visualDelta,
      hasPreviousImage: args.hasPreviousImage,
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
  };
}

async function runFalRealtime(args: {
  visualState: VisualState;
  visualDelta: VisualDelta;
  previousImageDataUrl: string;
  generationKind: CollectiveImageGenerationKind;
  key: string;
}) {
  const model = realtimeImageModel();
  type FalRealtimeInput = ReturnType<typeof falInput>;

  return new Promise<unknown>((resolve, reject) => {
    let settled = false;
    let connection: { send: (input: FalRealtimeInput) => void; close: () => void } | null = null;
    const done = (callback: () => void) => {
      if (settled) {
        return;
      }

      settled = true;
      if (connection) {
        connection.close();
      }
      callback();
    };
    const timeout = setTimeout(() => {
      done(() => reject(new Error(`fal realtime timed out after ${providerTimeoutMs()}ms.`)));
    }, providerTimeoutMs());

    connection = fal.realtime.connect<FalRealtimeInput, unknown>(model, {
      tokenProvider: (app) => createFalRealtimeToken(app, args.key),
      tokenExpirationSeconds: 120,
      onResult: (payload) => {
        clearTimeout(timeout);
        done(() => resolve(payload));
      },
      onError: (error) => {
        clearTimeout(timeout);
        done(() => reject(error));
      },
    });
    connection?.send(
      falInput({
        visualState: args.visualState,
        visualDelta: args.visualDelta,
        imageUrl: args.previousImageDataUrl,
        hasPreviousImage: args.generationKind === "evolve",
      }),
    );
  });
}

async function runFalImageToImage(args: {
  visualState: VisualState;
  visualDelta: VisualDelta;
  previousImageUrl: string;
  generationKind: CollectiveImageGenerationKind;
}) {
  const started = Date.now();
  const key = getFalKey();
  const model = realtimeImageModel();

  if (!key) {
    return {
      imageUrl: placeholderCollectiveImageSvg(args),
      provider: "local-placeholder",
      model: "local-placeholder",
      generationKind: "placeholder",
      latencyMs: Date.now() - started,
    } satisfies CollectiveImageResult;
  }

  let image = await imageUrlToBlob(args.previousImageUrl);

  if (!image) {
    return {
      imageUrl: placeholderCollectiveImageSvg(args),
      provider: "local-placeholder",
      model: "local-placeholder",
      generationKind: "placeholder",
      latencyMs: Date.now() - started,
    } satisfies CollectiveImageResult;
  }

  if (image.type.includes("svg")) {
    image = dataUrlToBlob(placeholderCollectiveImageSvg(args)) ?? image;
  }

  fal.config({ credentials: key });

  try {
    const previousImageDataUrl =
      image instanceof Blob
        ? `data:${image.type || "image/png"};base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`
        : args.previousImageUrl;
    const result = await runFalRealtime({
      visualState: args.visualState,
      visualDelta: args.visualDelta,
      previousImageDataUrl,
      generationKind: args.generationKind,
      key,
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
