import type { NextRequest } from "next/server";
import { getMapLayers, type MapLayerName, type RiskLevel } from "@floodshield/db";
import { apiError, apiJson, handleRouteError } from "@/lib/api-response";
import { mapLayerSchema, mapLayersQuerySchema, riskLevelSchema } from "@/lib/api-schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawRisk = request.nextUrl.searchParams.get("risk") ?? undefined;
    const rawLayers = request.nextUrl.searchParams.get("layers") ?? undefined;

    const parsedQuery = mapLayersQuerySchema.safeParse({ risk: rawRisk, layers: rawLayers });
    if (!parsedQuery.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsedQuery.error.issues[0]?.message ?? "Invalid query",
        400,
      );
    }

    let riskLevels: RiskLevel[] | undefined;
    if (parsedQuery.data.risk) {
      const items = parsedQuery.data.risk
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const validated: RiskLevel[] = [];
      for (const item of items) {
        const res = riskLevelSchema.safeParse(item);
        if (!res.success) {
          return apiError("VALIDATION_ERROR", `Invalid risk filter: ${item}`, 400);
        }
        validated.push(res.data);
      }
      if (validated.length > 0) {
        riskLevels = validated;
      }
    }

    let layers: MapLayerName[] | undefined;
    if (parsedQuery.data.layers) {
      const items = parsedQuery.data.layers
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const validated: MapLayerName[] = [];
      for (const item of items) {
        const res = mapLayerSchema.safeParse(item);
        if (!res.success) {
          return apiError("VALIDATION_ERROR", `Invalid layer name: ${item}`, 400);
        }
        validated.push(res.data);
      }
      if (validated.length > 0) {
        layers = validated;
      }
    }

    const data = await getMapLayers({ riskLevels, layers });
    return apiJson(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
