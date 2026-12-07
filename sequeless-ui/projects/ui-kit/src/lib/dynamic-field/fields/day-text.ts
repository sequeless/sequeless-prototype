/**
 * Day helpers for the native date box: the text a date box shows and the Date it means. Not part of the public
 * package surface; the date and date-time fields share them.
 */

/** A Date as local yyyy-mm-dd, the value of a native date box; '' for none or an invalid date. */
export function dayText(date: Date | null): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return '';
  }
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The value of a native date box as a local Date at midnight; null when it is empty or half typed. */
export function parseDay(text: string): Date | null {
  const m = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(text);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
