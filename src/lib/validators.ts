import { z } from "zod";

export const dataUrlSchema = z.string().min(50).regex(/^data:image\/(png|jpeg|jpg|webp);base64,/i);

export const tryOnOptionsSchema = z.object({
  styleStrength: z.number().min(0).max(1),
  fitStrength: z.number().min(0).max(1),
  keepPose: z.boolean(),
  outputRatio: z.enum(["1:1", "3:4", "4:3"]),
  runtimeMode: z.literal("cloud"),
  provider: z.enum(["replicate", "custom_api"]),
  cloudModel: z.string().min(1),
  arMode: z.enum(["off", "camera"]),
});

export const tryOnRequestSchema = z.object({
  sessionId: z.string().uuid(),
  person_image: dataUrlSchema,
  cloth_image: dataUrlSchema,
  cloth_mask: dataUrlSchema.optional(),
  user_api_key: z.string().min(10).optional(),
  user_prompt: z.string().max(500).optional(),
  options: tryOnOptionsSchema,
});

export const extractMaskSchema = z.object({
  cloth_reference_image: z.string().min(10),
  user_selection: z.object({
    width: z.coerce.number().int().positive(),
    height: z.coerce.number().int().positive(),
    strokes: z
      .array(
        z.object({
          points: z.array(z.object({ x: z.coerce.number(), y: z.coerce.number() })).min(1),
          brushSize: z.coerce.number().int().min(2).max(240),
          mode: z.enum(["draw", "erase"]),
        })
      )
      .min(1),
  }),
});

export const cleanupSchema = z.object({ sessionId: z.string().uuid() });
