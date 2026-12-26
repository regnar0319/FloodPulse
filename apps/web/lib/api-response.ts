import { NextResponse } from "next/server";
import { isSimulationMode, isSimulationWriteAllowed } from "./simulation";

export interface ApiResponseMeta {
  simulated: boolean;
  generatedAt: string;
}

export interface ApiResponseEnvelope<T> {
  data: T;
  meta: ApiResponseMeta;
}

export interface ApiErrorBody {
  code: string;
  message: string;
}

export interface ApiErrorEnvelope {
  error: ApiErrorBody;
  meta: ApiResponseMeta;
}

function buildMeta(): ApiResponseMeta {
  return {
    simulated: isSimulationMode(),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Wraps an API payload with standard simulation and timestamp metadata.
 */
export function createApiResponse<T>(data: T): ApiResponseEnvelope<T> {
  return {
    data,
    meta: buildMeta(),
  };
}

/**
 * Returns a NextResponse JSON payload using the standard API envelope.
 */
export function apiJson<T>(data: T, init?: ResponseInit): NextResponse<ApiResponseEnvelope<T>> {
  return NextResponse.json(createApiResponse(data), init);
}

/**
 * Returns a NextResponse JSON error using the standard error envelope.
 */
export function apiError(
  code: string,
  message: string,
  status: number,
): NextResponse<ApiErrorEnvelope> {
  return NextResponse.json(
    {
      error: { code, message },
      meta: buildMeta(),
    },
    { status },
  );
}

/**
 * Guards write routes while authentication is not yet implemented.
 */
export function requireSimulationWrite(): NextResponse<ApiErrorEnvelope> | null {
  if (!isSimulationWriteAllowed()) {
    return apiError(
      "FORBIDDEN",
      "Write operations are disabled unless SIMULATION_MODE is set to true.",
      403,
    );
  }
  return null;
}

/**
 * Safely logs unexpected errors server-side and returns a generic 500 error
 * without leaking database details.
 */
export function handleRouteError(err: unknown): NextResponse<ApiErrorEnvelope> {
  console.error("[api] unexpected error:", err instanceof Error ? err.message : "unknown error");
  return apiError("INTERNAL_ERROR", "An unexpected error occurred.", 500);
}
