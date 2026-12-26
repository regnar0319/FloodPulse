import type { NextRequest } from "next/server";
import { searchLocalities } from "@floodshield/db";
import { apiError, apiJson, handleRouteError } from "@/lib/api-response";
import { localitySearchQuerySchema } from "@/lib/api-schemas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const rawQ = request.nextUrl.searchParams.get("q") ?? undefined;
    const parsed = localitySearchQuerySchema.safeParse({ q: rawQ });
    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid query", 400);
    }

    const localities = await searchLocalities(parsed.data.q);
    return apiJson(localities);
  } catch (err) {
    return handleRouteError(err);
  }
}
