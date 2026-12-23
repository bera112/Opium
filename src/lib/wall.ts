/** The browser's own bar takes the wall color, as a plain rgb() every browser reads. */
export function matchBrowserBar() {
  const c = document.createElement('canvas').getContext('2d');
  if (!c) return;
  c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${r}, ${g}, ${b})`);
}
