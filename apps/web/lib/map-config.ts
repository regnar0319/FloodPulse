export function getMapApiKey(): string | null {
  const key = process.env.NEXT_PUBLIC_CARTO_API_KEY?.trim();
  return key || null;
}

export function isMapApiKeyConfigured(): boolean {
  return getMapApiKey() !== null;
}
