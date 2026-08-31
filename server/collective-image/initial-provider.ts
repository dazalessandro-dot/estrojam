import "server-only";

import type { CollectiveImageResult, InitialImageInput } from "@/server/collective-image/provider";
import { FalFastLCMProvider } from "@/server/collective-image/provider";

async function createFalSeededInitialImage(input: InitialImageInput): Promise<CollectiveImageResult> {
  return new FalFastLCMProvider().createInitialImage(input);
}

export async function createInitialCollectiveImage(input: InitialImageInput): Promise<CollectiveImageResult> {
  return createFalSeededInitialImage(input);
}
