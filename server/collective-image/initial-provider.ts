import "server-only";

import type { CollectiveImageResult, InitialImageInput } from "@/server/collective-image/provider";
import { buildCollectiveImagePrompt, placeholderCollectiveImageSvg } from "@/server/collective-image/provider";

function getImageModel() {
  return process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1";
}

function getValidOpenAiApiKey() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  return apiKey?.startsWith("sk-") ? apiKey : null;
}

function b64ToDataUrl(b64: string, outputFormat = "png") {
  return `data:image/${outputFormat};base64,${b64}`;
}

export async function createInitialCollectiveImage(input: InitialImageInput): Promise<CollectiveImageResult> {
  const started = Date.now();
  const apiKey = getValidOpenAiApiKey();

  if (!apiKey) {
    return {
      imageUrl: placeholderCollectiveImageSvg(input),
      provider: "local-placeholder",
      model: "local-placeholder",
      generationKind: "placeholder",
      latencyMs: Date.now() - started,
    };
  }

  const model = getImageModel();
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      prompt: buildCollectiveImagePrompt({
        visualState: input.visualState,
        visualDelta: input.visualDelta,
        hasPreviousImage: false,
      }),
      size: "1024x1024",
      quality: "low",
      output_format: "png",
    }),
  });

  if (!response.ok) {
    return {
      imageUrl: placeholderCollectiveImageSvg(input),
      provider: "local-placeholder",
      model: "local-placeholder",
      generationKind: "placeholder",
      latencyMs: Date.now() - started,
    };
  }

  const payload = (await response.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
  const image = payload.data?.[0];

  if (!image?.b64_json && !image?.url) {
    throw new Error("OpenAI initial image generation returned no image.");
  }

  return {
    imageUrl: image.b64_json ? b64ToDataUrl(image.b64_json) : image.url!,
    provider: "openai",
    model,
    generationKind: "initial",
    latencyMs: Date.now() - started,
  };
}
