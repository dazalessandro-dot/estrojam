import { getRoomSnapshot } from "@/server/jam/repository";
import { JamApiError, toErrorResponse } from "@/server/jam/errors";
import { requireUserId } from "@/server/jam/supabase";
import type { JamView } from "@/types/jam";

export const dynamic = "force-dynamic";

const views = new Set<JamView>(["control", "stage", "play", "results"]);

type RouteContext = {
  params: Promise<{
    roomCode: string;
  }>;
};

export async function GET(request: Request, context: RouteContext) {
  try {
    const { roomCode } = await context.params;
    const url = new URL(request.url);
    const view = (url.searchParams.get("view") ?? "stage") as JamView;

    if (!views.has(view)) {
      throw new JamApiError("That Jam view is not available.", 400, "invalid_view");
    }

    const userId = view === "stage" || view === "results" ? null : await requireUserId(request);
    const snapshot = await getRoomSnapshot(roomCode, view, userId);

    return Response.json({ snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
