/*
 * The planner's own icons, drawn to Nova's rules (docs/06-icons.md): the 24-unit grid with a 2-unit margin, round
 * ends and joins, circles and rounded rectangles over freehand, one metaphor each, a filled version with the inner
 * lines cut out. Added to NovaIcons so NovaIcons.svg() draws them like Worldly's own.
 */
(function (root) {
  const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const rrect = (l, t, r, b, k) =>
    `M${l + k} ${t}H${r - k}A${k} ${k} 0 0 1 ${r} ${t + k}V${b - k}A${k} ${k} 0 0 1 ${r - k} ${b}H${l + k}A${k} ${k} 0 0 1 ${l} ${b - k}V${t + k}A${k} ${k} 0 0 1 ${l + k} ${t}Z`;

  Object.assign(root.NovaIcons.ICONS, {
    plane: { body: ['M12 3C12.85 3 13.4 3.9 13.4 5V9.4L20.5 13.5V15.6L13.4 13.5V17.9L15.7 19.6V21L12 20L8.3 21V19.6L10.6 17.9V13.5L3.5 15.6V13.5L10.6 9.4V5C10.6 3.9 11.15 3 12 3Z'] },
    bed: { body: [rrect(3.5, 12, 20.5, 16.5, 1.5), rrect(6, 8.4, 11, 12, 1.4)], lines: ['M3.5 5.5V19', 'M20.5 16.5V19'] },
    dining: { lines: ['M7.8 3.5V20.5', 'M5.3 3.5V8A2.5 2.5 0 0 0 10.3 8V3.5', 'M17.2 13V20.5'], body: ['M17.2 3.5C15.3 4.6 14.2 7.2 14.2 10.5V13H17.2Z'] },
    transit: { body: [rrect(5, 3.5, 19, 17.5, 3)], inner: ['M5 11.2H19', 'M8.6 14.4H8.7', 'M15.3 14.4H15.4'], lines: ['M8 17.5V20M16 17.5V20'] },
    ticket: { body: ['M3.5 8A1.5 1.5 0 0 1 5 6.5H19A1.5 1.5 0 0 1 20.5 8V10A2 2 0 0 0 20.5 14V16A1.5 1.5 0 0 1 19 17.5H5A1.5 1.5 0 0 1 3.5 16V14A2 2 0 0 0 3.5 10Z'], inner: ['M14.5 9.2V10M14.5 11.6V12.4M14.5 14V14.8'] },
    suitcase: { body: [rrect(3.5, 7, 20.5, 19.5, 2.5)], lines: ['M9 7V5.2A1.2 1.2 0 0 1 10.2 4H13.8A1.2 1.2 0 0 1 15 5.2V7'], inner: ['M8 7V19.5M16 7V19.5'] },
    bag: { body: [rrect(6, 7, 18, 18.8, 2.5)], lines: ['M9.5 7V4.5H14.5V7', 'M8.8 18.8V20.5M15.2 18.8V20.5'], inner: ['M10 10.5V15.3M14 10.5V15.3'] },
    backpack: { body: ['M6 10.5A6 6 0 0 1 18 10.5V18.5A2 2 0 0 1 16 20.5H8A2 2 0 0 1 6 18.5Z'], lines: ['M9.6 4.9A2.6 2.6 0 0 1 14.4 4.9'], inner: ['M9 14H15V17'] },
    seat: { body: ['M7 4.9A1.3 1.3 0 0 1 9.5 4.4L11.2 12.4H16.6A1.75 1.75 0 0 1 16.6 15.9H9.7A1.7 1.7 0 0 1 8.1 14.6Z'], lines: ['M10.4 15.9L9.4 20M15.6 15.9L16.6 20'] },
    card: { body: [rrect(3, 5.5, 21, 18.5, 2.5)], inner: ['M3 9.8H21', 'M6.5 14.5H10'] },
    cash: { body: [rrect(2.5, 6.5, 21.5, 17.5, 2)], inner: [circle(12, 12, 2.6), 'M5.9 9.6V9.7', 'M18.1 14.3V14.4'] },
    minus: { lines: ['M5 12H19'] },
    trash: { body: ['M6.5 6.5L7.4 19A1.6 1.6 0 0 0 9 20.5H15A1.6 1.6 0 0 0 16.6 19L17.5 6.5Z'], lines: ['M4.5 6.5H19.5', 'M9.5 6.5V4.5H14.5V6.5'], inner: ['M10.3 10V17M13.7 10V17'] },
    copy: { body: [rrect(8.5, 8.5, 20, 20, 2.5)], lines: ['M15.5 8.5V5.5A1.5 1.5 0 0 0 14 4H5.5A1.5 1.5 0 0 0 4 5.5V14A1.5 1.5 0 0 0 5.5 15.5H8.5'] },
    pencil: { body: ['M14.8 4.6L19.4 9.2L9 19.6L4 20L4.4 15Z'], inner: ['M12.6 6.8L17.2 11.4'] },
    person: { body: [circle(12, 7.8, 3.6), 'M5 20.5C5 16.4 8.1 13.6 12 13.6C15.9 13.6 19 16.4 19 20.5Z'] },
    moon: { body: ['M19.5 14.6A8 8 0 1 1 9.4 4.5A6.3 6.3 0 0 0 19.5 14.6Z'] },
    download: { lines: ['M12 4V15M7.5 10.5L12 15L16.5 10.5', 'M5 19.5H19'] },
    upload: { lines: ['M12 15V4M7.5 8.5L12 4L16.5 8.5', 'M5 19.5H19'] },
    info: { body: [circle(12, 12, 8.5)], inner: ['M12 11V16', 'M12 7.9V8'] },
  });
  root.NovaIcons.NAMES = Object.keys(root.NovaIcons.ICONS);
})(typeof window !== 'undefined' ? window : globalThis);
