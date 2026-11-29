/* The whiteboard. Everything stays on this device: no requests, no storage. */
(function () {
  'use strict';
  var W = 1600, H = 1000;                       /* the board's own units, 16:10 */
  var INK = { black: '#000000', blue: '#1d4ed8', red: '#c4161c', green: '#12753a' };
  var SIZE = { thin: 4, medium: 9, thick: 20 };
  var ERASER = 56;

  var app = document.getElementById('board-app');
  var canvas = document.getElementById('board');
  if (!app || !canvas || !canvas.getContext || !window.PointerEvent) {
    if (app) app.hidden = true;
    var fallback = document.getElementById('board-unsupported');
    if (fallback) fallback.hidden = false;
    return;
  }
  var root = document.documentElement;
  if (!root.hasAttribute('data-theme')) root.setAttribute('data-theme', 'sun');
  var ctx = canvas.getContext('2d');

  var done = [];        /* strokes and clears, oldest first */
  var undone = [];
  var live = null;      /* the stroke under the pointer */
  var pointer = null;
  var color = 'black', size = 'medium', erasing = false;

  /* ---------- drawing ---------- */

  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }

  function widthAt(stroke, point) {
    return stroke.pen ? stroke.size * (0.35 + 1.3 * point.p) : stroke.size;
  }

  function dot(c, stroke) {
    var a = stroke.points[0];
    c.fillStyle = stroke.color;
    c.beginPath();
    c.arc(a.x, a.y, widthAt(stroke, a) / 2, 0, Math.PI * 2);
    c.fill();
  }

  function pen(c, stroke, width) {
    c.strokeStyle = stroke.color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
  }

  /* One smooth piece: a quadratic curve through point i, from midpoint to midpoint. */
  function segment(c, stroke, i) {
    var p = stroke.points;
    var from = i === 1 ? p[0] : mid(p[i - 1], p[i]);
    var to = mid(p[i], p[i + 1]);
    pen(c, stroke, widthAt(stroke, p[i]));
    c.moveTo(from.x, from.y);
    c.quadraticCurveTo(p[i].x, p[i].y, to.x, to.y);
    c.stroke();
  }

  function tail(c, stroke) {
    var p = stroke.points, n = p.length;
    if (n === 1) return;
    var from = n === 2 ? p[0] : mid(p[n - 2], p[n - 1]);
    pen(c, stroke, widthAt(stroke, p[n - 1]));
    c.moveTo(from.x, from.y);
    c.lineTo(p[n - 1].x, p[n - 1].y);
    c.stroke();
  }

  function drawStroke(c, stroke, finished) {
    dot(c, stroke);
    for (var i = 1; i < stroke.points.length - 1; i++) segment(c, stroke, i);
    if (finished) tail(c, stroke);
  }

  function visibleFrom() {
    for (var i = done.length - 1; i >= 0; i--) if (done[i].clear) return i + 1;
    return 0;
  }

  function paint(c) {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, W, H);
    for (var i = visibleFrom(); i < done.length; i++) drawStroke(c, done[i], true);
  }

  function redraw() {
    paint(ctx);
    if (live) drawStroke(ctx, live, false);
  }

  /* Match the canvas to the screen's real pixels. The strokes are data, so nothing is lost. */
  function fit() {
    var box = canvas.getBoundingClientRect();
    if (!box.width) return;
    var ratio = window.devicePixelRatio || 1;
    var w = Math.round(box.width * ratio);
    var h = Math.round(box.width * ratio * H / W);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(w / W, 0, 0, h / H, 0, 0);
    redraw();
  }

  /* ---------- pointer ---------- */

  function at(event) {
    var box = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - box.left - canvas.clientLeft) * W / canvas.clientWidth,
      y: (event.clientY - box.top - canvas.clientTop) * H / canvas.clientHeight,
      p: event.pressure > 0 ? event.pressure : 0.5
    };
  }

  function extend(event) {
    var point = at(event);
    var last = live.points[live.points.length - 1];
    if (Math.abs(point.x - last.x) < 0.6 && Math.abs(point.y - last.y) < 0.6) return;
    live.points.push(point);
    if (live.points.length > 2) segment(ctx, live, live.points.length - 2);
  }

  canvas.addEventListener('pointerdown', function (event) {
    if (pointer !== null || event.button > 0) return;   /* one pointer at a time */
    event.preventDefault();
    disarm();
    pointer = event.pointerId;
    try { canvas.setPointerCapture(pointer); } catch (e) { /* synthetic pointers */ }
    live = {
      color: erasing ? '#ffffff' : INK[color],
      size: erasing ? ERASER : SIZE[size],
      pen: event.pointerType === 'pen' && !erasing,
      points: [at(event)]
    };
    dot(ctx, live);
  });

  canvas.addEventListener('pointermove', function (event) {
    if (event.pointerId !== pointer || !live) return;
    var events = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
    (events.length ? events : [event]).forEach(extend);
  });

  function finish(event) {
    if (event.pointerId !== pointer || !live) return;
    tail(ctx, live);
    done.push(live);
    undone = [];
    live = null;
    pointer = null;
    update();
  }
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('lostpointercapture', finish);
  canvas.addEventListener('contextmenu', function (event) { event.preventDefault(); });

  /* ---------- tools ---------- */

  var status = document.getElementById('board-status');
  var undoButton = document.getElementById('undo');
  var redoButton = document.getElementById('redo');
  var clearButton = document.getElementById('clear');
  var eraserButton = document.getElementById('eraser');
  var armed = 0;

  function say(text) { status.textContent = text; }

  function press(selector, test) {
    Array.prototype.forEach.call(app.querySelectorAll(selector), function (b) {
      b.setAttribute('aria-pressed', String(test(b)));
    });
  }

  function update() {
    press('[data-color]', function (b) { return !erasing && b.getAttribute('data-color') === color; });
    press('[data-size]', function (b) { return b.getAttribute('data-size') === size; });
    eraserButton.setAttribute('aria-pressed', String(erasing));
    undoButton.setAttribute('aria-disabled', String(!done.length));
    redoButton.setAttribute('aria-disabled', String(!undone.length));
    clearButton.setAttribute('aria-disabled', String(visibleFrom() === done.length));
  }

  function disarm() {
    if (!armed) return;
    window.clearTimeout(armed);
    armed = 0;
    clearButton.removeAttribute('data-armed');
    clearButton.textContent = 'Clear';
  }

  function undo() {
    if (live || !done.length) return;
    undone.push(done.pop());
    redraw();
    update();
    say('Undone.');
  }

  function redo() {
    if (live || !undone.length) return;
    done.push(undone.pop());
    redraw();
    update();
    say('Redone.');
  }

  app.addEventListener('click', function (event) {
    var button = event.target.closest('button');
    if (!button) return;
    if (button !== clearButton) disarm();
    if (button.hasAttribute('data-color')) { color = button.getAttribute('data-color'); erasing = false; }
    else if (button.hasAttribute('data-size')) size = button.getAttribute('data-size');
    else if (button === eraserButton) erasing = !erasing;
    else if (button === undoButton) undo();
    else if (button === redoButton) redo();
    else if (button === clearButton) {
      if (live || visibleFrom() === done.length) return;
      if (!armed) {
        /* A second tap on the same button confirms. */
        clearButton.setAttribute('data-armed', '');
        clearButton.textContent = 'Tap to confirm';
        say('Tap Clear again to erase the whole board.');
        armed = window.setTimeout(disarm, 4000);
        return;
      }
      disarm();
      done.push({ clear: true, points: [] });
      undone = [];
      redraw();
      say('Board cleared. Undo brings it back.');
    } else if (button.id === 'save') save();
    update();
  });

  document.addEventListener('keydown', function (event) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'z') return;
    event.preventDefault();
    disarm();
    if (event.shiftKey) redo(); else undo();
  });

  /* ---------- save ---------- */

  function save() {
    var out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    var c = out.getContext('2d');
    paint(c);
    c.font = '600 28px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif';
    c.textAlign = 'right';
    c.textBaseline = 'alphabetic';
    c.lineWidth = 8;
    c.lineJoin = 'round';
    c.strokeStyle = '#ffffff';      /* a white edge keeps the mark readable over ink */
    c.strokeText('rileyrosebee.com', W - 28, H - 26);
    c.fillStyle = '#595959';
    c.fillText('rileyrosebee.com', W - 28, H - 26);
    out.toBlob(function (blob) {
      if (!blob) { say('The picture could not be saved. Try a screenshot instead.'); return; }
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'whiteboard.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      document.getElementById('step-save').classList.remove('next');
      document.getElementById('step-email').classList.add('next');
      say('Picture saved. Next, tap Email Riley.');
    }, 'image/png');
  }

  if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas);
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  fit();
  update();
}());
