/**
 * The shell scrolls inside `mat-sidenav-content` and keeps its position across navigation, so a page
 * opened from far down a list would start half way down. Each page component calls this once when
 * it is created.
 */
export function scrollPageToTop(): void {
  const content = document.querySelector<HTMLElement>('mat-sidenav-content');
  if (content && typeof content.scrollTo === 'function') {
    content.scrollTo({ top: 0 });
  }
}
