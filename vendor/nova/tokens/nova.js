/*
 * Nova's behaviours for the web kit: segmented controls slide their pill, tab bars switch pages, icons and faces fill
 * in. Load after icons/icons.js (and face/eyes.js + face/face.js for faces). Call Nova.init() once the page is built.
 *
 *   <div class="seg" style="--n:3"><span class="seg-pill"></span><button>One</button>...</div>
 *   <nav class="tabbar"><button data-page="clocks"><i data-i="clock"></i>Clocks</button>...</nav>
 *   <div class="face" data-expression="happy"></div>
 */
(function (root) {
  function seg(el) {
    const buttons = [...el.querySelectorAll('button')];
    el.style.setProperty('--n', buttons.length);
    const pick = (i) => {
      el.style.setProperty('--at', i);
      buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      el.dispatchEvent(new CustomEvent('pick', { detail: i }));
    };
    let at = Math.max(0, buttons.findIndex((b) => b.getAttribute('aria-pressed') === 'true'));
    el.style.setProperty('--at', at);
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === at)));
    buttons.forEach((b, i) => b.addEventListener('click', () => pick(i)));
  }

  function tabbar(el) {
    const tabs = [...el.querySelectorAll('button')];
    el.setAttribute('role', 'tablist');
    const open = (i, animate) => tabs.forEach((t, k) => {
      const on = k === i, icon = t.querySelector('i[data-i]');
      t.setAttribute('aria-selected', String(on));
      t.setAttribute('role', 'tab');
      if (icon) { on ? icon.setAttribute('data-filled', '') : icon.removeAttribute('data-filled'); root.NovaIcons && NovaIcons.render(t); }
      const page = t.dataset.page && document.getElementById(t.dataset.page);
      if (page) { page.hidden = !on; if (on && animate) { page.classList.remove('page-in'); void page.offsetWidth; page.classList.add('page-in'); } }
    });
    tabs.forEach((t, i) => t.addEventListener('click', () => { open(i, true); document.querySelectorAll('.face').forEach((f) => f.nova && f.nova.flash('wink', 1100)); }));
    open(Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true')), false);
  }

  function init(scope) {
    scope = scope || document;
    if (root.NovaIcons) NovaIcons.render(scope);
    scope.querySelectorAll('.seg').forEach(seg);
    scope.querySelectorAll('.tabbar').forEach(tabbar);
    if (root.NovaFace) scope.querySelectorAll('.face').forEach((f) => {
      if (f.nova) return;
      f.nova = new NovaFace(f, { expression: f.dataset.expression || 'neutral', live: !f.hasAttribute('data-still') });
      if (f.hasAttribute('data-still')) f.nova.snap(f.dataset.expression || 'neutral');
    });
  }

  root.Nova = { init, seg, tabbar };
})(typeof window !== 'undefined' ? window : globalThis);
