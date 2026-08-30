import { toErrorResponse } from "@/server/jam/errors";
import { submitFieldInjectForRoom } from "@/server/jam/repository";
import { requireUserId } from "@/server/jam/supabase";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    roomCode: string;
    interventionId: string;
  }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const [{ roomCode, interventionId }, userId] = await Promise.all([context.params, requireUserId(request)]);
    const snapshot = await submitFieldInjectForRoom(roomCode, userId, interventionId, await request.formData());

    return Response.json({ snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
