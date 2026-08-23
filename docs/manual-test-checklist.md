# Estro Jam Manual Test Checklist

Milestone: Foundation + Multiplayer Lobby

## Setup

- Apply `supabase/migrations/20260823000000_estro_jam_foundation.sql`.
- Configure `.env.local` from `.env.example`.
- Confirm Supabase anonymous sign-ins are enabled.
- Run `npm run dev`.

## Host + Stage + 6 Participants

- Open `/jam` in the host browser.
- Enter a challenge and create a `10 min` Jam.
- Open stage from the control surface.
- Open `/join` in six separate browsers, profiles, or mobile devices.
- Join with the room code and six nicknames.
- Confirm the organizer count updates without refresh.
- Confirm the stage count updates without refresh.
- Close one participant tab and confirm online presence drops while joined count remains.
- Refresh the organizer control surface and confirm the lobby state recovers.
- Refresh a participant controller and confirm it returns to the lobby waiting screen.
- Press `START JAM`.
- Confirm organizer, stage, and all participant controllers transition to the SOLO placeholder.
- Refresh one participant during SOLO and confirm it recovers the SOLO placeholder and timer.
- Confirm the stage does not show individual ideas or voting results.
