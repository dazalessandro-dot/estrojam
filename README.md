# Estro Jam

Production-quality MVP foundation for Estro Jam, a real-time multiplayer creative jam experience.

## Stack

- Next.js App Router
- React 19
- TypeScript
- Tailwind CSS
- next/font

## Install

```bash
npm install
```

## Run locally

```bash
npm run dev
```

## Checks

```bash
npm run lint
npm run typecheck
npm run build
```

## Supabase Setup

Create or wake an active Supabase project, then run:

```sql
-- Supabase SQL editor
-- Paste the contents of:
-- supabase/migrations/20260823000000_estro_jam_foundation.sql
```

Enable anonymous sign-ins in Supabase Auth.

For local development create `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-public-or-anon-key
SUPABASE_SECRET_KEY=your-secret-or-service-role-key
```

The app also accepts `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.

## Netlify

In Netlify, add these environment variables under Site configuration -> Environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY`

Keep the secret/service-role key server-only. Do not prefix it with `NEXT_PUBLIC_`.

Redeploy after saving environment variables because `NEXT_PUBLIC_*` values are baked into the browser bundle.

## Routes

- `/`

## Notes

- First milestone implemented: Foundation + Multiplayer Lobby.
- Apply `supabase/migrations/20260823000000_estro_jam_foundation.sql` to a Supabase project and configure `.env.local`.
- `netlify.toml` remains compatible with the current Next.js setup.
