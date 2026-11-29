/* Colors only. Sun and moon work without this file. It adds "make your own" and remembers the choice
   on this device. Nothing is sent anywhere. */
(function () {
  'use strict';
  var KEY = 'colors';
  var APPLY_AT = 3;    /* below this, text would all but vanish, so the pair is not applied */
  var COMFORT = 4.5;   /* the usual bar for body text */
  var HEX = /^#[0-9a-f]{6}$/i;
  var root = document.documentElement;

  function luminance(hex) {
    var c = [1, 3, 5].map(function (i) {
      var v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  function contrast(a, b) {
    var x = luminance(a), y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (!s || ['sun', 'moon', 'own'].indexOf(s.mode) < 0) return null;
      if (s.fg && !(HEX.test(s.fg) && HEX.test(s.bg) && contrast(s.fg, s.bg) >= APPLY_AT)) return null;
      return s;
    } catch (e) { return null; }
  }

  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* private browsing */ }
  }

  function paint(s) {
    if (s.fg) {
      root.style.setProperty('--own-fg', s.fg);
      root.style.setProperty('--own-bg', s.bg);
      root.style.setProperty('--own-scheme', luminance(s.bg) < 0.18 ? 'dark' : 'light');
    }
    root.setAttribute('data-theme', s.mode);
  }

  var state = load() || { mode: 'sun' };
  paint(state); /* before the page draws, so saved colors never flash */

  document.addEventListener('DOMContentLoaded', function () {
    var palette = document.querySelector('.palette');
    if (!palette) return;
    var text = document.getElementById('own-text');
    var back = document.getElementById('own-background');
    var note = document.getElementById('own-note');

    document.getElementById('own-tile').hidden = false;
    document.getElementById('theme-' + state.mode).checked = true;
    if (state.fg) { text.value = state.fg; back.value = state.bg; }

    palette.addEventListener('change', function (event) {
      var el = event.target;
      if (el.name !== 'theme') return;
      if (el.value === 'own' && !state.fg) {
        /* Start from whatever is on screen. */
        var dark = state.mode === 'moon';
        text.value = dark ? '#ffffff' : '#000000';
        back.value = dark ? '#000000' : '#ffffff';
        state.fg = text.value;
        state.bg = back.value;
      }
      state.mode = el.value;
      note.textContent = '';
      paint(state);
      save(state);
    });

    function pick() {
      var ratio = contrast(text.value, back.value);
      if (ratio < APPLY_AT) {
        note.textContent = 'Too faint to read. Try colors further apart.';
        return;
      }
      note.textContent = ratio < COMFORT ? 'A bit faint for small text.' : '';
      state = { mode: 'own', fg: text.value, bg: back.value };
      paint(state);
      save(state);
    }
    text.addEventListener('input', pick);
    back.addEventListener('input', pick);

    document.addEventListener('click', function (event) {
      if (palette.open && !palette.contains(event.target)) palette.open = false;
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && palette.open) {
        palette.open = false;
        palette.querySelector('summary').focus();
      }
    });
  });
}());
