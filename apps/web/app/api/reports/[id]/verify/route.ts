import type { NextRequest } from "next/server";
import { verifyReport } from "@floodshield/db";
import { apiError, apiJson, handleRouteError, requireSimulationWrite } from "@/lib/api-response";
import { reportIdParamSchema, verifyReportBodySchema } from "@/lib/api-schemas";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const denied = requireSimulationWrite();
  if (denied) {
    return denied;
  }

  try {
    const { id } = await context.params;
    const parsedId = reportIdParamSchema.safeParse(id);
    if (!parsedId.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsedId.error.issues[0]?.message ?? "Invalid report id",
        400,
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return apiError("VALIDATION_ERROR", "Request body must be valid JSON.", 400);
    }

    const parsedBody = verifyReportBodySchema.safeParse(body);
    if (!parsedBody.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsedBody.error.issues[0]?.message ?? "Status must be 'verified' or 'rejected'.",
        400,
      );
    }

    const result = await verifyReport(parsedId.data, parsedBody.data.status);
    if (result.outcome === "not_found") {
      return apiError("NOT_FOUND", `Report '${parsedId.data}' not found.`, 404);
    }
    if (result.outcome === "conflict") {
      return apiError(
        "CONFLICT",
        `Report '${parsedId.data}' is already '${result.currentStatus}' and cannot be updated.`,
        409,
      );
    }

    return apiJson(result.report);
  } catch (err) {
    return handleRouteError(err);
  }
}
