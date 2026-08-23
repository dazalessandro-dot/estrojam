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
