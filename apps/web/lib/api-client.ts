import type { ApiErrorEnvelope, ApiResponseEnvelope } from "./api-response";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export type ApiDataShape =
  | {
      kind: "object";
      requiredKeys: readonly string[];
      nestedRequiredKeys?: Readonly<Record<string, readonly string[]>>;
      nestedArrayKeys?: Readonly<Record<string, readonly string[]>>;
      arrayKeys?: readonly string[];
      objectKeys?: readonly string[];
      nullableObjectKeys?: readonly string[];
    }
  | {
      kind: "array";
      itemRequiredKeys: readonly string[];
      itemArrayKeys?: readonly string[];
    };

export const API_DATA_SHAPES = {
  localities: {
    kind: "array",
    itemRequiredKeys: ["id", "slug", "name", "wardCode"],
  },
  reports: {
    kind: "array",
    itemRequiredKeys: ["id", "code", "status", "localityId"],
  },
  report: {
    kind: "object",
    requiredKeys: ["id", "code", "status", "localityId"],
  },
  alerts: {
    kind: "array",
    itemRequiredKeys: ["id", "code", "status", "localityId"],
    itemArrayKeys: ["targetWards", "precautions"],
  },
  alert: {
    kind: "object",
    requiredKeys: ["id", "code", "status", "localityId", "resolvedAt"],
    arrayKeys: ["targetWards", "precautions"],
  },
  auditEvents: {
    kind: "array",
    itemRequiredKeys: ["id", "entityType", "entityCode", "eventType", "newStatus", "changedAt"],
  },
  alertPreview: {
    kind: "object",
    requiredKeys: ["persisted", "preview", "dispatchStatus", "alert"],
    nestedRequiredKeys: {
      alert: ["localityId", "localityName", "severity", "targetWards", "title", "situation"],
    },
    nestedArrayKeys: {
      alert: ["targetWards", "precautions"],
    },
  },
  alertCreate: {
    kind: "object",
    requiredKeys: ["persisted", "preview", "dispatchStatus", "alert"],
    nestedRequiredKeys: {
      alert: ["id", "code", "localityId", "localityName", "severity", "status"],
    },
    nestedArrayKeys: {
      alert: ["targetWards", "precautions"],
    },
  },
  weather: {
    kind: "object",
    requiredKeys: ["current", "calculated24hRainMm", "observed", "forecast"],
    arrayKeys: ["observed", "forecast"],
    nullableObjectKeys: ["current"],
  },
  overview: {
    kind: "object",
    requiredKeys: [
      "totalZones",
      "highRiskCount",
      "wardCount",
      "totalReports",
      "pendingReports",
      "rainfallTrend",
      "activeAlerts",
      "watchlist",
    ],
    arrayKeys: ["rainfallTrend", "activeAlerts", "watchlist"],
  },
  mapLayers: {
    kind: "object",
    requiredKeys: ["markers", "heatmap", "incidents", "drainage", "sensors", "corridors"],
    arrayKeys: ["markers", "heatmap", "incidents", "drainage", "sensors", "corridors"],
  },
  prediction: {
    kind: "object",
    requiredKeys: ["locality", "probability", "severity", "factors", "historicalComparison"],
    nestedRequiredKeys: {
      locality: ["id", "slug", "name", "wardCode"],
    },
    arrayKeys: ["historicalComparison"],
    objectKeys: ["factors"],
  },
  routes: {
    kind: "object",
    requiredKeys: ["locality", "corridors", "resources", "corridorResources", "activeAlert"],
    nestedRequiredKeys: {
      locality: ["id", "slug", "name", "wardCode"],
    },
    arrayKeys: ["corridors", "resources", "corridorResources"],
  },
} as const satisfies Record<string, ApiDataShape>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function hasKeys(
  value: unknown,
  requiredKeys: readonly string[],
): value is Record<string, unknown> {
  return isRecord(value) && requiredKeys.every((key) => key in value);
}

function matchesDataShape(value: unknown, shape: ApiDataShape): boolean {
  if (shape.kind === "object") {
    if (!hasKeys(value, shape.requiredKeys)) {
      return false;
    }
    const hasExpectedProperties =
      (shape.arrayKeys ?? []).every((key) => Array.isArray(value[key])) &&
      (shape.objectKeys ?? []).every((key) => isRecord(value[key])) &&
      (shape.nullableObjectKeys ?? []).every((key) => value[key] === null || isRecord(value[key]));
    if (!hasExpectedProperties) {
      return false;
    }
    return (
      Object.entries(shape.nestedRequiredKeys ?? {}).every(([key, requiredKeys]) =>
        hasKeys(value[key], requiredKeys),
      ) &&
      Object.entries(shape.nestedArrayKeys ?? {}).every(([key, arrayKeys]) => {
        const nestedValue = value[key];
        return (
          isRecord(nestedValue) &&
          arrayKeys.every((arrayKey) => Array.isArray(nestedValue[arrayKey]))
        );
      })
    );
  }
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        hasKeys(item, shape.itemRequiredKeys) &&
        (shape.itemArrayKeys ?? []).every((key) => Array.isArray(item[key])),
    )
  );
}

function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (!isRecord(value) || !isRecord(value.error)) {
    return false;
  }
  return typeof value.error.code === "string" && typeof value.error.message === "string";
}

function isApiResponseEnvelope<T>(value: unknown): value is ApiResponseEnvelope<T> {
  if (!isRecord(value) || !("data" in value) || !isRecord(value.meta)) {
    return false;
  }
  return typeof value.meta.simulated === "boolean" && typeof value.meta.generatedAt === "string";
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (isRecord(error) && error.name === "AbortError") {
      throw error;
    }
    throw new ApiRequestError(
      `The server returned an invalid JSON response (HTTP ${response.status}).`,
      response.status,
    );
  }
}

export async function fetchApiEnvelope<T>(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  dataShape: ApiDataShape,
): Promise<ApiResponseEnvelope<T>> {
  const response = await fetch(input, init);
  const body = await readJson(response);

  if (!response.ok) {
    const error = isApiErrorEnvelope(body) ? body.error : null;
    throw new ApiRequestError(
      error?.message ?? `Request failed with status ${response.status}.`,
      response.status,
      error?.code,
    );
  }

  if (!isApiResponseEnvelope<T>(body) || !matchesDataShape(body.data, dataShape)) {
    throw new ApiRequestError("The server returned an invalid API response.", response.status);
  }

  return body;
}

export async function fetchApiData<T>(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  dataShape: ApiDataShape,
): Promise<T> {
  const response = await fetchApiEnvelope<T>(input, init, dataShape);
  return response.data;
}
