import type { NextRequest } from "next/server";
import { createReport, listReports } from "@floodshield/db";
import { apiError, apiJson, handleRouteError, requireSimulationWrite } from "@/lib/api-response";
import { createReportBodySchema, reportsQuerySchema } from "@/lib/api-schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawStatus = request.nextUrl.searchParams.get("status") ?? undefined;
    const parsed = reportsQuerySchema.safeParse({ status: rawStatus });
    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid status filter",
        400,
      );
    }

    const reports = await listReports(parsed.data.status);
    return apiJson(reports);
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

    const parsed = createReportBodySchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid report payload",
        400,
      );
    }

    const created = await createReport(parsed.data);
    if (!created) {
      return apiError("NOT_FOUND", `Locality '${parsed.data.localityId}' not found.`, 404);
    }

    return apiJson(created, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
