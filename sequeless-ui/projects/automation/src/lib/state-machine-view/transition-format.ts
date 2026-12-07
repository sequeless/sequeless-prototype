import { parseIsoDuration } from '@sequeless/ui-kit';

export function compactDuration(iso: string): string {
  try {
    const { days, hours, minutes, seconds } = parseIsoDuration(iso);
    const parts = [
      days ? `${days}d` : '',
      hours ? `${hours}h` : '',
      minutes ? `${minutes}m` : '',
      seconds ? `${seconds}s` : '',
    ].filter(Boolean);
    return parts.length ? parts.join(' ') : iso;
  } catch {
    return iso;
  }
}
