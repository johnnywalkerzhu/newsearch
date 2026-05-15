import { z } from "zod";

export const projectSchema = z
  .object({
    theme: z.string().trim().min(1, "Theme is required").max(60, "Theme is too long"),
    year_start: z.coerce.number().int().min(1900).max(2100),
    year_end: z.coerce.number().int().min(1900).max(2100),
    overview_user: z.string().trim().max(400).optional().nullable()
  })
  .refine((data) => data.year_end >= data.year_start, {
    message: "End year must be after start year",
    path: ["year_end"]
  });

export const inputTypeSchema = z.enum(["text", "image"]);
