import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabaseConfigMessage } from "@/lib/supabase/env";
import { JamApiError } from "@/server/jam/errors";

function getSupabaseServerEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

  return {
    url,
    publishableKey,
    secretKey,
    hasPublicConfig: Boolean(url && publishableKey),
    hasMutationConfig: Boolean(url && secretKey),
  };
}

export function createSupabaseAuthClient() {
  const env = getSupabaseServerEnv();

  if (!env.hasPublicConfig) {
    throw new JamApiError(getSupabaseConfigMessage(), 503, "supabase_not_configured");
  }

  return createClient(env.url, env.publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function createSupabaseMutationClient() {
  const env = getSupabaseServerEnv();

  if (!env.hasMutationConfig) {
    throw new JamApiError(getSupabaseConfigMessage(), 503, "supabase_secret_missing");
  }

  return createClient(env.url, env.secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function requireUserId(request: Request) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    throw new JamApiError("Join the Jam again so we can verify this device.", 401, "missing_session");
  }

  const supabase = createSupabaseAuthClient();
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    throw new JamApiError("Your Jam session expired. Join again from this device.", 401, "invalid_session");
  }

  return data.user.id;
}
