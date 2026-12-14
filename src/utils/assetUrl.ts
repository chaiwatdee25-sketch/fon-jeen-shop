export function resolveAssetUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('./')
  ) {
    return trimmed;
  }

  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;

  if (trimmed.startsWith('/')) {
    return `${normalizedBase}${trimmed.slice(1)}`;
  }
  return trimmed;
}
