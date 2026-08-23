import { joinRoomAsParticipant } from "@/server/jam/repository";
import { joinJamInputSchema } from "@/server/jam/schemas";
import { requireUserId } from "@/server/jam/supabase";
import { toErrorResponse } from "@/server/jam/errors";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const userId = await requireUserId(request);
    const input = joinJamInputSchema.parse(await request.json());
    const snapshot = await joinRoomAsParticipant(userId, input);

    return Response.json({ snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
