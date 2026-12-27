import type { LocalitySummary } from "./api-types";

export function resolveLocality(
  localities: LocalitySummary[],
  requestedId?: string | null,
): LocalitySummary | null {
  if (requestedId) {
    const requested = localities.find(
      (locality) => locality.id === requestedId || locality.slug === requestedId,
    );
    if (requested) {
      return requested;
    }
  }

  return localities[0] ?? null;
}

export function localityHref(pathname: string, currentSearch: string, localityId: string): string {
  const params = new URLSearchParams(currentSearch);
  params.set("locality", localityId);
  return `${pathname}?${params.toString()}`;
}
