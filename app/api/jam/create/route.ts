import { createJamInputSchema } from "@/server/jam/schemas";
import { createRoomForHost } from "@/server/jam/repository";
import { requireUserId } from "@/server/jam/supabase";
import { toErrorResponse } from "@/server/jam/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const userId = await requireUserId(request);
    const input = createJamInputSchema.parse(await request.json());
    const snapshot = await createRoomForHost(userId, input);

    return Response.json({ snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
