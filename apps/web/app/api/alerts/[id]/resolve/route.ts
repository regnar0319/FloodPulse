import type { NextRequest } from "next/server";
import { resolveSimulatedAlert } from "@floodshield/db";
import { alertIdParamSchema } from "@/lib/api-schemas";
import { apiError, apiJson, handleRouteError, requireSimulationWrite } from "@/lib/api-response";

export const dynamic = "force-dynamic";

export async function PATCH(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const denied = requireSimulationWrite();
  if (denied) {
    return denied;
  }

  try {
    const { id } = await context.params;
    const parsedId = alertIdParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsedId.error.issues[0]?.message ?? "Invalid alert id",
        400,
      );
    }

    const result = await resolveSimulatedAlert(parsedId.data);
    if (result.outcome === "not_found") {
      return apiError("NOT_FOUND", `Alert '${parsedId.data}' not found.`, 404);
    }
    if (result.outcome === "conflict") {
      return apiError(
        "CONFLICT",
        `Alert '${parsedId.data}' is already '${result.currentStatus}'.`,
        409,
      );
    }
    return apiJson(result.alert);
  } catch (err) {
    return handleRouteError(err);
  }
}
