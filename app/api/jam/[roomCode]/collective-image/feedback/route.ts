import { addCollectiveImageFeedback } from "@/server/jam/repository";
import { collectiveImageFeedbackInputSchema } from "@/server/jam/schemas";
import { requireUserId } from "@/server/jam/supabase";
import { toErrorResponse } from "@/server/jam/errors";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    roomCode: string;
  }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const [{ roomCode }, userId] = await Promise.all([context.params, requireUserId(request)]);
    const input = collectiveImageFeedbackInputSchema.parse(await request.json());
    const snapshot = await addCollectiveImageFeedback(roomCode, userId, input);

    return Response.json({ snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
