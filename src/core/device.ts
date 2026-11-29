/** Device helpers: safe-area insets, orientation lock, standalone detection. */

export interface Insets { l: number; r: number; t: number; b: number }

let probe: HTMLDivElement | null = null;

/** Safe-area insets in CSS px (notch / Dynamic Island / home indicator). */
export function cssInsets(): Insets {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right);' +
      'padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);';
    document.body.appendChild(probe);
  }
  const fake = new URLSearchParams(location.search).get('inset');
  if (fake) { const v = Number(fake); return { l: v, r: v, t: 0, b: 21 }; }
  const cs = getComputedStyle(probe);
  return { l: parseFloat(cs.paddingLeft) || 0, r: parseFloat(cs.paddingRight) || 0, t: parseFloat(cs.paddingTop) || 0, b: parseFloat(cs.paddingBottom) || 0 };
}

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.matchMedia?.('(display-mode: fullscreen)').matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

export const isTouch = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0;

/**
 * Lock to landscape where the platform allows it. Installed Android PWAs honor the
 * manifest; browsers need fullscreen first. iOS ignores locking entirely, so the
 * portrait overlay in index.html covers that case.
 */
export async function lockLandscape() {
  try {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    if (!isStandalone() && isTouch() && !document.fullscreenElement) {
      await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
    }
  } catch { /* not allowed */ }
  try {
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('landscape');
  } catch { /* not supported (iOS) */ }
}
