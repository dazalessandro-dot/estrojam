import { z } from "zod";

import { DURATION_MODES } from "@/types/jam";

export const createJamInputSchema = z.object({
  challenge: z
    .string()
    .trim()
    .min(4, "Write a short challenge for the room.")
    .max(500, "Keep the challenge under 500 characters."),
  durationMode: z.enum(DURATION_MODES).default("10_min"),
});

export const joinJamInputSchema = z.object({
  roomCode: z
    .string()
    .trim()
    .min(4, "Enter the four-character room code.")
    .max(12, "That room code is too long."),
  nickname: z
    .string()
    .trim()
    .min(1, "Choose a nickname.")
    .max(40, "Keep the nickname under 40 characters."),
});

export const soloContributionInputSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Write an idea before dropping it.")
    .max(1200, "Keep this idea shorter so it can move through the room."),
});

export type CreateJamInput = z.infer<typeof createJamInputSchema>;
export type JoinJamInput = z.infer<typeof joinJamInputSchema>;
export type SoloContributionInput = z.infer<typeof soloContributionInputSchema>;
