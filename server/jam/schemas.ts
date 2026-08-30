import { z } from "zod";

import { DURATION_MODES } from "@/types/jam";
import type { CollectiveImageFeedbackAction, FacilitationInterventionType } from "@/types/jam";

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

export const remixContributionInputSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Write a remix before dropping it.")
    .max(1200, "Keep this remix shorter so it can move through the room."),
  parentId: z.string().uuid("That remix source is not available anymore."),
  moveId: z.string().min(1).max(80),
});

export const interventionContributionInputSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Write one idea before sending it.")
    .max(1200, "Keep this idea shorter so it can move through the room."),
});

export const facilitationTypeSchema = z.enum([
  "bias_breaker",
  "field_inject",
] satisfies [FacilitationInterventionType, ...FacilitationInterventionType[]]);

export const createInterventionInputSchema = z.object({
  type: facilitationTypeSchema,
  mode: z.enum(["new", "regenerate"]).default("new"),
  interventionId: z.string().uuid().optional(),
});

export const interventionActionInputSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("select"),
    optionId: z.string().min(1).max(80),
  }),
  z.object({
    action: z.literal("launch"),
  }),
  z.object({
    action: z.literal("complete"),
  }),
  z.object({
    action: z.literal("cancel"),
  }),
]);

export const collectiveImageSettingsInputSchema = z.object({
  enabled: z.boolean().optional(),
  paused: z.boolean().optional(),
  visibleOnStage: z.boolean().optional(),
});

export const collectiveImageFeedbackActionSchema = z.enum([
  "ADD",
  "REMOVE",
  "MORE",
  "LESS",
  "WRONG_DIRECTION",
] satisfies [CollectiveImageFeedbackAction, ...CollectiveImageFeedbackAction[]]);

export const collectiveImageFeedbackInputSchema = z.object({
  action: collectiveImageFeedbackActionSchema,
  text: z.string().trim().min(1, "Tell us what feels wrong or missing.").max(280, "Keep image feedback short."),
  region: z
    .object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
      width: z.number().min(0).max(1).optional(),
      height: z.number().min(0).max(1).optional(),
    })
    .optional(),
});

export type CreateJamInput = z.infer<typeof createJamInputSchema>;
export type JoinJamInput = z.infer<typeof joinJamInputSchema>;
export type SoloContributionInput = z.infer<typeof soloContributionInputSchema>;
export type RemixContributionInput = z.infer<typeof remixContributionInputSchema>;
export type InterventionContributionInput = z.infer<typeof interventionContributionInputSchema>;
export type CreateInterventionInput = z.infer<typeof createInterventionInputSchema>;
export type InterventionActionInput = z.infer<typeof interventionActionInputSchema>;
export type CollectiveImageSettingsInput = z.infer<typeof collectiveImageSettingsInputSchema>;
export type CollectiveImageFeedbackInput = z.infer<typeof collectiveImageFeedbackInputSchema>;
