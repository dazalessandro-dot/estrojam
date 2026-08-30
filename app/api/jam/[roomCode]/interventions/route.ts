import { toErrorResponse } from "@/server/jam/errors";
import { createFacilitationInterventionForRoom } from "@/server/jam/repository";
import { createInterventionInputSchema } from "@/server/jam/schemas";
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
    const input = createInterventionInputSchema.parse(await request.json());
    const snapshot = await createFacilitationInterventionForRoom(roomCode, userId, input);

    return Response.json({ snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
