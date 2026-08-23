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

## Routes

- `/`

## Notes

- First milestone implemented: Foundation + Multiplayer Lobby.
- Apply `supabase/migrations/20260823000000_estro_jam_foundation.sql` to a Supabase project and configure `.env.local`.
- `netlify.toml` remains compatible with the current Next.js setup.
