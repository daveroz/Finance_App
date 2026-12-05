/*
 * Nova's light: the one colour everything is lit in (Worldly's Scene.java, ported as it is).
 *
 * The light is the playing song's colour (its album cover's primary colour, or the playing app's own), or Worldly's
 * own ice while nothing plays. Every shade comes from its key by one rule, fitted to a picture of glowing filaments:
 *   hot   the key overexposed, as a camera sees a lamp (each channel x1.6, clipped), a third of the way to white
 *   deep  the key with more contrast and a little darker: the light in the haze round a lamp
 *   line  the key paled towards a warm white, lifted until it reads on black: structure in the light
 *   quiet soft text tinted by the key: labels that say what a value is
 *
 *   const light = NovaLight.of('#8B5CF6');   // a song's colour
 *   const idle  = NovaLight.idle();          // nothing playing
 *   NovaLight.apply(document.documentElement, light);  // sets --light-* custom properties
 */
(function (root) {
  const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  const rgb = (h) => { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16)); };
  const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  const WHITE = [255, 255, 255];
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const luminance = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  /** Lifted towards white just enough to read on the night (relative luminance at least `least`). */
  const readable = (c, least) => { const l = luminance(c); return l >= least ? c : mix(c, WHITE, (least - l) / (1 - l)); };
  const gain = (c, g) => c.map((v) => Math.min(255, Math.round(v * g)));
  const deepOf = (c) => c.map((v) => Math.round(0.93 * 255 * Math.pow(v / 255, 1.25)));
  const hotOf = (c) => mix(gain(c, 1.6), WHITE, 0.33);

  const TEXT_SOFT = rgb('#C9D4DD');
  const ICE = rgb('#E2EEFF');

  function make(key, deep, hot) {
    key = key.map(Math.round);
    const line = readable(mix(key, rgb('#F4EFE6'), 0.3), 0.42);
    const litRim = mix(key, rgb('#FFF8EE'), 0.6);
    return {
      key: hex(key),
      hot: hex(hot),
      deep: hex(deep),
      led: hex(mix(key, WHITE, 0.88)),
      line: hex(line),
      quiet: hex(readable(mix(key, TEXT_SOFT, 0.62), 0.5)),
      /** A lit button: solid in the key, its rim paler, its text near black on a bright key and white on a deep one. */
      litFill: hex(key),
      litRim: hex(litRim),
      onLit: luminance(key) > 0.3 ? '#0B0A12' : '#FFFFFF',
      /** A dark button: the crystal's navy glass with a breath of the key, its rim icy with a touch of the line. */
      darkFill: hex(mix(rgb('#141823'), key, 0.04)),
      darkRim: hex(mix(ICE, line, 0.1)),
      /** An icon button's dark fill and its glyph (the Music widget's previous and next). */
      iconFill: hex(mix(key, rgb('#0B0A12'), 0.8)),
      iconGlyph: hex(mix(key, WHITE, 0.72)),
    };
  }

  /** Worldly's own light while nothing plays: the crystal logo's frosted ice. */
  function idle() { return make(rgb('#8FCBFF'), rgb('#2F7FE8'), rgb('#E9F6FF')); }

  /** A light of colour `key` (already lifted to read as light). */
  function light(key) { const k = rgb(key); return make(k, deepOf(k), hotOf(k)); }

  /** A cool white, for covers and apps with no colour of their own. */
  function neutral() { return light('#D2DEEA'); }

  /** The light for a cover's primary colour: lifted so it reads as light; grey, black or white give the neutral one. */
  function of(primary) {
    const [r, g, b] = rgb(primary).map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    let s = max ? d / max : 0, v = max;
    if (s < 0.2 || v < 0.12) return neutral();
    s = Math.max(0.55, Math.min(0.85, s));
    v = Math.max(0.92, v);
    const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
    const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return light(hex([(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255]));
  }

  /** Sets the light as custom properties on `el`: --light-key, --light-hot, --light-deep, ... (and their r g b). */
  function apply(el, l) {
    for (const [k, v] of Object.entries(l)) {
      if (typeof v !== 'string' || v[0] !== '#') continue;
      const name = '--light-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
      el.style.setProperty(name, v);
      el.style.setProperty(name + '-rgb', rgb(v).join(' '));
    }
  }

  root.NovaLight = { idle, light, neutral, of, apply, mix: (a, b, f) => hex(mix(rgb(a), rgb(b), f)), luminance: (c) => luminance(rgb(c)) };
})(typeof window !== 'undefined' ? window : globalThis);
