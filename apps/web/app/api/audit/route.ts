import { listOperationalAuditEvents } from "@floodshield/db";
import { apiJson, handleRouteError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return apiJson(await listOperationalAuditEvents());
  } catch (err) {
    return handleRouteError(err);
  }
}
