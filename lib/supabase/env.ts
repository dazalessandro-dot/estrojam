export type SupabasePublicEnv = {
  url: string;
  publishableKey: string;
  isConfigured: boolean;
};

export function getSupabasePublicEnv(): SupabasePublicEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

  return {
    url,
    publishableKey,
    isConfigured: Boolean(url && publishableKey),
  };
}

export function getSupabaseConfigMessage() {
  return "Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL, a public key, and a server-only secret key in Netlify environment variables.";
}
