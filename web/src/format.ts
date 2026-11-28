export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  let units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = -1;

  do {
    value /= 1024;
    unit++;
  } while (value >= 1024 && unit < units.length - 1);

  return `${value.toFixed(value < 10 ? 2 : 1)} ${units[unit]}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en', {notation: value >= 100000 ? 'compact' : 'standard', maximumFractionDigits: 1}).format(value);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'});
}

export type Kind = 'pdf' | 'video' | 'image' | 'audio' | 'other';

export function kindOf(mimeType: string): Kind {
  if (mimeType === 'application/pdf') {
    return 'pdf';
  }

  let prefix = mimeType.split('/')[0];

  return prefix === 'video' || prefix === 'image' || prefix === 'audio' ? prefix : 'other';
}
