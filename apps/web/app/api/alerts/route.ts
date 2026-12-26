import type { NextRequest } from "next/server";
import {
  createSimulatedAlert,
  findLocalityByIdOrSlug,
  listAlerts,
  type AlertCreateResponse,
  type AlertPreviewResponse,
} from "@floodshield/db";
import { apiError, apiJson, handleRouteError, requireSimulationWrite } from "@/lib/api-response";
import { alertsQuerySchema, createAlertBodySchema } from "@/lib/api-schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawStatus = request.nextUrl.searchParams.get("status") ?? undefined;
    const parsed = alertsQuerySchema.safeParse({ status: rawStatus });
    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid status filter",
        400,
      );
    }

    const alerts = await listAlerts(parsed.data.status);
    return apiJson(alerts);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireSimulationWrite();
  if (denied) {
    return denied;
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("VALIDATION_ERROR", "Request body must be valid JSON.", 400);
    }

    const parsed = createAlertBodySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid alert payload",
        400,
      );
    }

    if (parsed.data.preview) {
      const locality = await findLocalityByIdOrSlug(parsed.data.localityId);
      if (!locality) {
        return apiError("NOT_FOUND", `Locality '${parsed.data.localityId}' not found.`, 404);
      }

      const previewPayload: AlertPreviewResponse = {
        persisted: false,
        preview: true,
        dispatchStatus: "simulated",
        alert: {
          localityId: locality.id,
          localityName: locality.name,
          severity: parsed.data.severity,
          targetWards: parsed.data.targetWards,
          title: parsed.data.title,
          situation: parsed.data.situation,
          precautions: parsed.data.precautions ?? [],
          status: "active",
          dispatchStatus: "simulated",
        },
      };
      return apiJson(previewPayload);
    }

    const created = await createSimulatedAlert(parsed.data);
    if (!created) {
      return apiError("NOT_FOUND", `Locality '${parsed.data.localityId}' not found.`, 404);
    }

    const responsePayload: AlertCreateResponse = {
      persisted: true,
      preview: false,
      dispatchStatus: "simulated",
      alert: created,
    };
    return apiJson(responsePayload, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
