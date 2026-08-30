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
-- supabase/migrations/20260828192206_collective_image.sql
-- supabase/migrations/20260830062253_facilitation_interventions.sql
```

Enable anonymous sign-ins in Supabase Auth.

For local development create `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-public-or-anon-key
SUPABASE_SECRET_KEY=your-secret-or-service-role-key
OPENAI_API_KEY=your-openai-api-key
OPENAI_TEXT_MODEL=gpt-4o-mini
OPENAI_IMAGE_MODEL=gpt-image-1
FAL_KEY=your-fal-key
COLLECTIVE_IMAGE_PROVIDER=fal-fast-lcm
COLLECTIVE_IMAGE_MODEL=fal-ai/fast-lcm-diffusion/image-to-image
COLLECTIVE_IMAGE_WIDTH=512
COLLECTIVE_IMAGE_HEIGHT=512
COLLECTIVE_IMAGE_DEFAULT_STRENGTH=0.35
COLLECTIVE_IMAGE_LIVE_STEPS=3
COLLECTIVE_IMAGE_MIN_UPDATE_INTERVAL_MS=500
COLLECTIVE_IMAGE_CHECKPOINT_EVERY_FRAMES=5
```

The app also accepts `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`.

`OPENAI_API_KEY`, `OPENAI_TEXT_MODEL`, `OPENAI_IMAGE_MODEL`, `FAL_KEY`, and all `COLLECTIVE_IMAGE_*` variables are server-side only. Never add `NEXT_PUBLIC_OPENAI_API_KEY` or `NEXT_PUBLIC_FAL_KEY`.

## Netlify

In Netlify, add these environment variables under Site configuration -> Environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- `OPENAI_TEXT_MODEL`
- `OPENAI_IMAGE_MODEL`
- `FAL_KEY`
- `COLLECTIVE_IMAGE_PROVIDER`
- `COLLECTIVE_IMAGE_MODEL`
- `COLLECTIVE_IMAGE_MIN_UPDATE_INTERVAL_MS`

Keep the secret/service-role key server-only. Do not prefix it with `NEXT_PUBLIC_`.

Redeploy after saving environment variables because `NEXT_PUBLIC_*` values are baked into the browser bundle.

Collective Image, Bias Breaker, and Field Inject are optional. Without `FAL_KEY`, Collective Image uses a deterministic local placeholder so workshops still run. Production needs `FAL_KEY` for live evolving images and `OPENAI_API_KEY` for real text facilitation.

## Routes

- `/`

## Notes

- First milestone implemented: Foundation + Multiplayer Lobby.
- Apply `supabase/migrations/20260823000000_estro_jam_foundation.sql` to a Supabase project and configure `.env.local`.
- `netlify.toml` remains compatible with the current Next.js setup.
