import { z } from "zod";

export const riskLevelSchema = z.enum(["low", "moderate", "high"]);
export const severityLevelSchema = z.enum(["low", "moderate", "high", "critical"]);
export const reportStatusSchema = z.enum(["pending", "verified", "rejected"]);
export const alertStatusSchema = z.enum(["active", "resolved"]);
export const mapLayerSchema = z.enum([
  "markers",
  "heatmap",
  "incidents",
  "drainage",
  "sensors",
  "corridors",
]);

export const localityIdParamSchema = z
  .string()
  .trim()
  .min(1, "localityId is required")
  .max(100, "localityId is too long")
  .regex(/^[a-zA-Z0-9-]+$/, "Invalid localityId format");

export const reportIdParamSchema = z
  .string()
  .trim()
  .min(1, "id is required")
  .max(100, "id is too long")
  .regex(/^[a-zA-Z0-9-]+$/, "Invalid report id format");

export const alertIdParamSchema = z
  .string()
  .trim()
  .min(1, "id is required")
  .max(100, "id is too long")
  .regex(/^[a-zA-Z0-9-]+$/, "Invalid alert id format");

export const localitySearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
});

export const mapLayersQuerySchema = z.object({
  risk: z.string().trim().optional(),
  layers: z.string().trim().optional(),
});

export const reportsQuerySchema = z.object({
  status: reportStatusSchema.optional(),
});

export const createReportBodySchema = z.object({
  localityId: localityIdParamSchema,
  reportType: z.string().trim().min(2).max(50),
  severity: severityLevelSchema,
  description: z.string().trim().min(5).max(1000),
  photoRef: z.string().trim().max(500).nullable().optional(),
  reporterLabel: z.string().trim().max(100).nullable().optional(),
});

export const verifyReportBodySchema = z.object({
  status: z.enum(["verified", "rejected"]),
});

export const alertsQuerySchema = z.object({
  status: alertStatusSchema.optional(),
});

export const createAlertBodySchema = z.object({
  localityId: localityIdParamSchema,
  severity: severityLevelSchema,
  targetWards: z.array(z.string().trim().min(1).max(20)).min(1).max(12),
  title: z.string().trim().min(3).max(160),
  situation: z.string().trim().min(5).max(1000),
  precautions: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
  preview: z.boolean().optional(),
});
