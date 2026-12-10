// Pinch-zoom on a phone (browser or the Android app) zooms the whole page, and the page
// stays zoomed when the screen changes. Briefly capping the viewport at scale 1 snaps
// it back; the cap is then lifted so the next screen can be pinched again.
export function resetPageZoom() {
  const vv = window.visualViewport;
  if (!vv || Math.abs(vv.scale - 1) < 0.01) return;
  const m = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!m) return;
  const orig = m.content.replace(/,\s*(maximum|minimum)-scale=[^,]*/g, '');
  m.content = orig + ', minimum-scale=1, maximum-scale=1';
  setTimeout(() => { m.content = orig; window.scrollTo(0, 0); }, 350);
}
