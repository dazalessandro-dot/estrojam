import { ZodError } from "zod";

export class JamApiError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    public readonly code = "jam_error",
  ) {
    super(message);
  }
}

export function toErrorResponse(error: unknown) {
  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];

    return Response.json(
      {
        error: {
          code: "invalid_input",
          message: firstIssue?.message ?? "Check the details and try again.",
        },
      },
      { status: 400 },
    );
  }

  if (error instanceof JamApiError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: error.status },
    );
  }

  console.error(error);

  return Response.json(
    {
      error: {
        code: "unexpected_error",
        message: "The Jam could not complete that action. Try again in a moment.",
      },
    },
    { status: 500 },
  );
}
