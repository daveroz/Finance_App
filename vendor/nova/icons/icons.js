/*
 * Nova's icons: Worldly's line icons (Glyph.java), on a 24-unit grid with round ends and joins, one colour each.
 * Every icon comes outlined, or filled (for the open tab, play on a lit button) with its inner lines cut out of the
 * fill so they read as the glass behind.
 *
 *   <i data-i="clock"></i>                 outlined, 1.7 units
 *   <i data-i="clock" data-filled></i>     filled, inner lines cut out
 *   <i data-i="refresh" data-w="2"></i>    another stroke weight
 *   NovaIcons.render();                    replaces every <i data-i> on the page (they take currentColor)
 *   NovaIcons.svg('globe', {filled: true, weight: 1.6})
 *
 * Each icon has: body (outlined, or filled), inner (lines inside the body: drawn, or cut out of the fill), lines
 * (always drawn, never filled), solid (filled only when the icon is outlined: the battery's charge).
 */
(function (root) {
  // the refresh arc: Android's addArc(4.5, 4.5, 19.5, 19.5, -60, 290) on a circle of radius 7.5 round (12, 12)
  const arc = (() => {
    const p = (deg) => [12 + 7.5 * Math.cos((deg * Math.PI) / 180), 12 + 7.5 * Math.sin((deg * Math.PI) / 180)].map((v) => +v.toFixed(3));
    const [x0, y0] = p(-60), [x1, y1] = p(230);
    return `M${x0} ${y0}A7.5 7.5 0 1 1 ${x1} ${y1}`;
  })();
  const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const rrect = (l, t, r, b, k) =>
    `M${l + k} ${t}H${r - k}A${k} ${k} 0 0 1 ${r} ${t + k}V${b - k}A${k} ${k} 0 0 1 ${r - k} ${b}H${l + k}A${k} ${k} 0 0 1 ${l} ${b - k}V${t + k}A${k} ${k} 0 0 1 ${l + k} ${t}Z`;

  const ICONS = {
    globe: { body: [circle(12, 12, 9)], inner: ['M8 12a4 9 0 1 0 8 0a4 9 0 1 0 -8 0Z', 'M3 12H21'] },
    clock: { body: [circle(12, 12, 9)], inner: ['M12 7V12L15.5 14'] },
    rates: { body: [circle(12, 12, 9)], inner: ['M7.5 9.5H16.5M14 7L16.5 9.5L14 12', 'M16.5 14.5H7.5M10 12L7.5 14.5L10 17'] },
    widgets: { body: [rrect(3.5, 3.5, 10.5, 10.5, 2), rrect(13.5, 3.5, 20.5, 10.5, 2), rrect(3.5, 13.5, 10.5, 20.5, 2), rrect(13.5, 13.5, 20.5, 20.5, 2)] },
    status: { body: ['M12 3L19 6V11.5C19 16 16 19.2 12 21C8 19.2 5 16 5 11.5V6Z'], inner: ['M8.8 12L11 14.2L15.4 9.8'] },
    refresh: { lines: [arc, 'M15.2 2.6L16.5 6.1L12.9 7.2'] },
    sparkle: { body: ['M12 3C12.8 8.4 15.6 11.2 21 12C15.6 12.8 12.8 15.6 12 21C11.2 15.6 8.4 12.8 3 12C8.4 11.2 11.2 8.4 12 3Z'] },
    image: { body: [rrect(3.5, 5, 20.5, 19, 2.5)], inner: ['M6.5 16L10 12L13 15L15 13L17.5 16', circle(15.5, 9, 1.3)] },
    wave: { lines: ['M3 12C5.5 5.5 9.5 5.5 12 12C14.5 18.5 18.5 18.5 21 12'] },
    stopwatch: { body: [circle(12, 13.5, 7.5)], lines: ['M10 3H14M12 3V6'], inner: ['M12 13.5V9.5'] },
    chevron: { lines: ['M10 6.5L15.5 12L10 17.5'] },
    plus: { lines: ['M12 5V19M5 12H19'] },
    pin: { body: ['M12 21C12 21 5.5 15 5.5 9.8A6.5 6.5 0 0 1 18.5 9.8C18.5 15 12 21 12 21Z'], inner: [circle(12, 9.8, 2.2)] },
    calendar: { body: [rrect(4, 5.5, 20, 20, 2.5)], lines: ['M8.5 3.5V7M15.5 3.5V7'], inner: ['M4 10H20'] },
    battery: { body: [rrect(3, 8, 18.5, 16, 2.2)], lines: ['M21 10.8V13.2'], solid: [rrect(5.6, 10.6, 12.5, 13.4, 0.8)] },
    note: { lines: ['M9 17.5V6L19 4V15.5M9 9.5L19 7.5'], body: [circle(6.8, 17.6, 2.2), circle(16.8, 15.6, 2.2)] },
    levels: { lines: ['M4.5 10V14M8.25 7V17M12 4V20M15.75 8V16M19.5 10.5V13.5'] },
    check: { lines: ['M6 12.5L10 16.5L18 8'] },
    play: { body: ['M8 5.5L18.5 12L8 18.5Z'] },
    pause: { lines: ['M8.5 6.5V17.5M15.5 6.5V17.5'], boldWhenFilled: 1.9 },
    prev: { body: ['M17 6.5L8.5 12L17 17.5Z'], lines: ['M5.5 6.5V17.5'] },
    next: { body: ['M7 6.5L15.5 12L7 17.5Z'], lines: ['M18.5 6.5V17.5'] },
    swap: { lines: ['M8.5 19V5M5 8.5L8.5 5L12 8.5', 'M15.5 5V19M12 15.5L15.5 19L19 15.5'] },
  };

  let uid = 0;

  /** The icon `name` as an SVG string in currentColor: outlined, or `filled`, its lines `weight` units wide. */
  function svg(name, opts = {}) {
    const ic = ICONS[name];
    if (!ic) return '';
    const filled = !!opts.filled, w = opts.weight || 1.7, size = opts.size ? ` width="${opts.size}" height="${opts.size}"` : '';
    const stroke = (d, sw = w) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const parts = [];
    let mask = '';
    if (filled && ic.inner) {
      const id = opts.id || 'nv-cut-' + (++uid);
      mask = `<mask id="${id}" maskUnits="userSpaceOnUse" x="-2" y="-2" width="28" height="28"><rect x="-2" y="-2" width="28" height="28" fill="#fff"/>` +
        ic.inner.map((d) => `<path d="${d}" fill="none" stroke="#000" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('') + '</mask>';
      parts.push(`<g mask="url(#${id})">`);
    }
    for (const d of ic.body || []) {
      parts.push(filled
        ? `<path d="${d}" fill="currentColor" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round"/>`
        : stroke(d));
    }
    if (filled && ic.inner) parts.push('</g>');
    else for (const d of ic.inner || []) parts.push(stroke(d));
    for (const d of ic.lines || []) parts.push(stroke(d, filled && ic.boldWhenFilled ? w * ic.boldWhenFilled : w));
    if (!filled) for (const d of ic.solid || []) parts.push(`<path d="${d}" fill="currentColor"/>`);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"${size} aria-hidden="true">${mask}${parts.join('')}</svg>`;
  }

  /** Replaces every <i data-i="name"> under `scope` with its icon. */
  function render(scope) {
    (scope || document).querySelectorAll('i[data-i]').forEach((el) => {
      el.innerHTML = svg(el.dataset.i, { filled: el.hasAttribute('data-filled'), weight: +el.dataset.w || undefined });
      el.classList.add('icon');
    });
  }

  root.NovaIcons = { ICONS, NAMES: Object.keys(ICONS), svg, render };
})(typeof window !== 'undefined' ? window : globalThis);
