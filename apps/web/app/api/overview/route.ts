import { getOverviewData } from "@floodshield/db";
import { apiJson, handleRouteError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getOverviewData();
    return apiJson(data);
  } catch (err) {
    return handleRouteError(err);
  }
}
