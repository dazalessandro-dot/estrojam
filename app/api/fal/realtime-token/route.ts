import { parseEndpointId } from "@fal-ai/client";
import { z } from "zod";

import { JamApiError, toErrorResponse } from "@/server/jam/errors";
import { requireUserId } from "@/server/jam/supabase";

export const dynamic = "force-dynamic";

const tokenInputSchema = z.object({
  app: z.string().trim().min(1).max(180),
});

function configuredFalApps() {
  const model = process.env.COLLECTIVE_IMAGE_MODEL ?? "fal-ai/fast-lcm-diffusion/image-to-image";
  const realtimeModel = process.env.COLLECTIVE_IMAGE_REALTIME_MODEL ?? "fal-ai/fast-lcm-diffusion";

  return new Set([model, `${model}/realtime`, realtimeModel, `${realtimeModel}/realtime`]);
}

function falKey() {
  return process.env.FAL_KEY?.trim() || null;
}

export async function POST(request: Request) {
  try {
    await requireUserId(request);

    const input = tokenInputSchema.parse(await request.json());

    if (!configuredFalApps().has(input.app)) {
      throw new JamApiError("This realtime image app is not enabled for Estro Jam.", 403, "fal_app_not_allowed");
    }

    const key = falKey();

    if (!key) {
      throw new JamApiError("Realtime image generation is not configured yet.", 503, "fal_not_configured");
    }

    const appId = parseEndpointId(input.app);
    const tokenResponse = await fetch("https://rest.fal.ai/tokens/", {
      method: "POST",
      headers: {
        authorization: `Key ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        allowed_apps: [appId.alias],
        token_expiration: 120,
      }),
    });

    if (!tokenResponse.ok) {
      throw new JamApiError("Realtime image access is temporarily unavailable.", 502, "fal_token_failed");
    }

    const rawToken = await tokenResponse.text();
    let token = rawToken;

    try {
      const payload = JSON.parse(rawToken) as string | { detail?: string };
      token = typeof payload === "string" ? payload : payload.detail ?? rawToken;
    } catch {
      token = rawToken;
    }

    return new Response(token, {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
