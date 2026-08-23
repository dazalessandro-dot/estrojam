"use client";

import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseConfigMessage, getSupabasePublicEnv } from "@/lib/supabase/env";

let browserClient: ReturnType<typeof createBrowserClient> | null = null;

export function createClient() {
  const env = getSupabasePublicEnv();

  if (!env.isConfigured) {
    throw new Error(getSupabaseConfigMessage());
  }

  if (!browserClient) {
    browserClient = createBrowserClient(env.url, env.publishableKey);
  }

  return browserClient;
}

export async function ensureAnonymousSession() {
  const supabase = createClient();
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw new Error("We could not check your Jam session. Try again in a moment.");
  }

  if (session?.access_token && session.user) {
    return {
      accessToken: session.access_token,
      userId: session.user.id,
    };
  }

  const { data, error } = await supabase.auth.signInAnonymously();

  if (error || !data.session?.access_token || !data.user) {
    throw new Error("Anonymous joining is not available for this Supabase project yet.");
  }

  return {
    accessToken: data.session.access_token,
    userId: data.user.id,
  };
}
