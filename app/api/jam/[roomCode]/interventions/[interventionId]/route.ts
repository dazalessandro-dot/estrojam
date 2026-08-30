import { toErrorResponse } from "@/server/jam/errors";
import { actOnFacilitationIntervention } from "@/server/jam/repository";
import { interventionActionInputSchema } from "@/server/jam/schemas";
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
    const input = interventionActionInputSchema.parse(await request.json());
    const snapshot = await actOnFacilitationIntervention(roomCode, userId, interventionId, input);

    return Response.json({ snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
