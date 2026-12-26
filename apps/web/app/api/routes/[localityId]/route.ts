import type { NextRequest } from "next/server";
import { getRoutesForLocality } from "@floodshield/db";
import { apiError, apiJson, handleRouteError } from "@/lib/api-response";
import { localityIdParamSchema } from "@/lib/api-schemas";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ localityId: string }> },
) {
  try {
    const { localityId } = await context.params;
    const parsed = localityIdParamSchema.safeParse(localityId);
    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid localityId",
        400,
      );
    }

    const routes = await getRoutesForLocality(parsed.data);
    if (!routes) {
      return apiError("NOT_FOUND", `Locality '${parsed.data}' not found.`, 404);
    }

    return apiJson(routes);
  } catch (err) {
    return handleRouteError(err);
  }
}
