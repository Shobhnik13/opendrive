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

export function timeAgo(iso: string): string {
  let seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  let steps: [number, string][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
  ];
  let value = seconds;

  for (let [size, unit] of steps) {
    if (value < size) {
      let rounded = Math.floor(value);

      return unit === 'second' ? 'just now' : `${rounded} ${unit}${rounded === 1 ? '' : 's'} ago`;
    }

    value /= size;
  }

  return `${Math.floor(value)} years ago`;
}
