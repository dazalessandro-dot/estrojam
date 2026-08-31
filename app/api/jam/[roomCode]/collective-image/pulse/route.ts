import { toErrorResponse } from "@/server/jam/errors";
import { pulseCollectiveImageForRoom } from "@/server/jam/repository";
import { requireUserId } from "@/server/jam/supabase";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    roomCode: string;
  }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const [{ roomCode }, userId] = await Promise.all([context.params, requireUserId(request)]);
    const payload = await pulseCollectiveImageForRoom(roomCode, userId);

    return Response.json(payload);
  } catch (error) {
    return toErrorResponse(error);
  }
}
