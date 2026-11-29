/* The whiteboard. Everything stays on this device. The only requests are for the sticker files on this site.
   The drawing lives on one fixed-size bitmap, so resizing the window never loses or blurs it. */
(function () {
  'use strict';

  var W = 2400, H = 1500;            /* the drawing, in its own pixels */
  var EVERY = 15, KEEP = 75;         /* a snapshot every 15 steps. At least 60 steps can be undone. */
  var SIZES = {
    pencil: [3, 6, 11, 18], brush: [16, 28, 46, 72], marker: [26, 44, 70, 104],
    spray: [32, 58, 96, 150], eraser: [28, 56, 100, 168], line: [4, 9, 16, 28],
    rect: [4, 9, 16, 28], ellipse: [4, 9, 16, 28], text: [52, 80, 124, 184],
    sticker: [150, 280, 480, 760]
  };
  var SIZE_NAMES = ['Small', 'Medium', 'Large', 'Huge'];
  var NAMES = {
    pencil: 'Pencil', brush: 'Brush', marker: 'Marker', spray: 'Spray can', eraser: 'Eraser', fill: 'Fill bucket',
    line: 'Line', rect: 'Rectangle', ellipse: 'Ellipse', text: 'Text', picker: 'Color picker', sticker: 'Stickers'
  };
  var STICKERS = {
    sky: ['flying-car', 'plane', 'drone', 'helicopter', 'cloud', 'sun', 'moon', 'star', 'rocket', 'balloon', 'kite'],
    land: ['mountain', 'pine-tree', 'aspen-leaf', 'red-rock-arch', 'cactus', 'house', 'bike', 'truck', 'electric-car', 'charging-bolt'],
    sea: ['wave', 'sailboat', 'fish', 'shell', 'lighthouse'],
    fun: ['heart', 'smile', 'thumbs-up', 'flame', 'lightning', 'rainbow', 'sparkle', 'flag', 'trophy', 'coffee-cup', 'book', 'lightbulb', 'chart-up']
  };
  var LABELS = { 'chart-up': 'Chart going up', 'charging-bolt': 'Charging bolt' };

  function $(id) { return document.getElementById(id); }
  function all(selector, from) { return Array.prototype.slice.call((from || document).querySelectorAll(selector)); }

  var app = $('board-app');
  var view = $('board');
  if (!app || !view || !view.getContext || !window.PointerEvent) {
    if (app) app.hidden = true;
    if ($('board-unsupported')) $('board-unsupported').hidden = false;
    return;
  }
  var root = document.documentElement;
  if (!root.hasAttribute('data-theme')) root.setAttribute('data-theme', 'sun');

  function blank() {
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  }

  var doc = blank(), layer = blank(), base = blank();
  var dctx = doc.getContext('2d', { willReadFrequently: true });
  var lctx = layer.getContext('2d', { willReadFrequently: true });
  var vctx = view.getContext('2d');
  [dctx, base.getContext('2d')].forEach(function (c) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H); });

  var state = {
    tool: 'pencil', lastTool: 'pencil', size: 1, stampSize: 1, fg: '#000000', bg: '#ffff00', slot: 'fg',
    filled: false, pour: false, font: 'hand', sticker: 'flying-car', turn: 0, flip: false, tab: 'sky'
  };
  var ops = [], at = 0, snaps = [];
  var live = null, pointer = null, ghost = null, typing = null, sprayTimer = 0, frame = 0;

  /* ---------- stickers ---------- */

  var images = {};
  function sticker(name) {
    if (!images[name]) {
      images[name] = new Image();
      images[name].onload = function () { render(); };
      images[name].src = '/whiteboard/stickers/' + name + '.svg?v=1';
    }
    return images[name];
  }
  function ready(name) { var i = sticker(name); return i.complete && i.naturalWidth > 0; }

  function drawStamp(c, op) {
    c.save();
    c.translate(op.x, op.y);
    c.rotate(op.turn * Math.PI / 180);
    if (op.flip) c.scale(-1, 1);
    c.drawImage(sticker(op.name), -op.size / 2, -op.size / 2, op.size, op.size);
    c.restore();
  }

  /* ---------- drawing one step ---------- */

  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }

  function widthAt(op, point) {
    var w = op.pen ? op.w * (0.35 + 1.3 * point.p) : op.w;
    return op.kind === 'brush' ? w * 0.72 : w;
  }

  function nib(c, op, width) {
    c.strokeStyle = op.color;
    c.fillStyle = op.color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    /* The brush gets a soft edge from its own shadow. */
    c.shadowColor = op.color;
    c.shadowBlur = op.kind === 'brush' ? op.w * 0.45 : 0;
  }

  function square(c, op, point) {
    c.fillStyle = '#ffffff';
    c.fillRect(point.x - op.w / 2, point.y - op.w / 2, op.w, op.w);
  }

  /* The newest piece of a freehand stroke: point i is the one just added. */
  function piece(c, op, i) {
    var p = op.pts;
    c.save();
    if (op.kind === 'eraser') {
      if (i === 0) square(c, op, p[0]);
      else {
        var a = p[i - 1], b = p[i];
        var steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (op.w / 5)));
        for (var s = 1; s <= steps; s++) square(c, op, { x: a.x + (b.x - a.x) * s / steps, y: a.y + (b.y - a.y) * s / steps });
      }
    } else if (i === 0) {
      nib(c, op, 1);
      c.beginPath();
      c.arc(p[0].x, p[0].y, widthAt(op, p[0]) / 2, 0, Math.PI * 2);
      c.fill();
    } else if (i >= 2) {
      var from = i === 2 ? p[0] : mid(p[i - 2], p[i - 1]);
      var to = mid(p[i - 1], p[i]);
      nib(c, op, widthAt(op, p[i - 1]));
      c.beginPath();
      c.moveTo(from.x, from.y);
      c.quadraticCurveTo(p[i - 1].x, p[i - 1].y, to.x, to.y);
      c.stroke();
    }
    c.restore();
  }

  function tail(c, op) {
    var p = op.pts, n = p.length;
    if (n < 2 || op.kind === 'eraser') return;
    var from = n === 2 ? p[0] : mid(p[n - 2], p[n - 1]);
    c.save();
    nib(c, op, widthAt(op, p[n - 1]));
    c.beginPath();
    c.moveTo(from.x, from.y);
    c.lineTo(p[n - 1].x, p[n - 1].y);
    c.stroke();
    c.restore();
  }

  /* A small seeded random source, so a replayed spray lands exactly where it did. */
  function dice(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function puff(c, op, i) {
    var random = dice(op.seed + i * 7919), q = op.puffs[i];
    var count = Math.max(10, Math.round(op.r * 0.28));
    c.fillStyle = op.color;
    for (var n = 0; n < count; n++) {
      var angle = random() * Math.PI * 2, reach = Math.sqrt(random()) * op.r;
      c.fillRect(Math.round(q.x + Math.cos(angle) * reach), Math.round(q.y + Math.sin(angle) * reach), 3, 3);
    }
  }

  function shape(c, op) {
    var x = Math.min(op.a.x, op.b.x), y = Math.min(op.a.y, op.b.y);
    var w = Math.abs(op.b.x - op.a.x), h = Math.abs(op.b.y - op.a.y);
    c.save();
    c.strokeStyle = op.color;
    c.fillStyle = op.fill;
    c.lineWidth = op.w;
    c.lineCap = 'round';
    c.lineJoin = op.kind === 'rect' ? 'miter' : 'round';
    c.beginPath();
    if (op.kind === 'line') { c.moveTo(op.a.x, op.a.y); c.lineTo(op.b.x, op.b.y); }
    else if (op.kind === 'rect') c.rect(x, y, w, h);
    else c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    if (op.filled && op.kind !== 'line') c.fill();
    c.stroke();
    c.restore();
  }

  function fontFor(op) {
    return op.font === 'hand'
      ? '400 ' + op.size + 'px Hand, "Bradley Hand", cursive'
      : '600 ' + op.size + 'px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif';
  }

  function words(c, op) {
    c.save();
    c.font = fontFor(op);
    c.fillStyle = op.color;
    c.textBaseline = 'middle';
    c.fillText(op.text, op.x, op.y);
    c.restore();
  }

  function onLayer(c, op) {
    var i;
    if (op.t === 'path') {
      for (i = 0; i < op.pts.length; i++) piece(c, op, i);
      tail(c, op);
    } else if (op.t === 'spray') {
      for (i = 0; i < op.puffs.length; i++) puff(c, op, i);
    } else if (op.t === 'shape') shape(c, op);
    else if (op.t === 'text') words(c, op);
  }

  /* The marker is see-through. Drawing it on its own layer keeps one stroke an even tone. */
  function blend(c, op) {
    if (op && op.kind === 'marker') {
      c.globalAlpha = 0.6;
      c.globalCompositeOperation = 'multiply';
    }
  }

  function merge(op) {
    dctx.save();
    blend(dctx, op);
    dctx.drawImage(layer, 0, 0);
    dctx.restore();
    lctx.clearRect(0, 0, W, H);
  }

  /* Scanline flood fill. Returns false when there is nothing to change. */
  function flood(op) {
    var x0 = Math.floor(op.x), y0 = Math.floor(op.y);
    if (x0 < 0 || y0 < 0 || x0 >= W || y0 >= H) return false;
    var image = dctx.getImageData(0, 0, W, H), d = image.data;
    var start = (y0 * W + x0) * 4;
    var r = d[start], g = d[start + 1], b = d[start + 2];
    var n = parseInt(op.color.slice(1), 16), nr = n >> 16, ng = (n >> 8) & 255, nb = n & 255;
    if (Math.abs(r - nr) + Math.abs(g - ng) + Math.abs(b - nb) < 6) return false;
    var done = new Uint8Array(W * H), stack = [y0 * W + x0];
    function same(i) {
      var j = i * 4;
      return !done[i] && Math.abs(d[j] - r) <= 48 && Math.abs(d[j + 1] - g) <= 48 && Math.abs(d[j + 2] - b) <= 48;
    }
    while (stack.length) {
      var i = stack.pop();
      if (!same(i)) continue;
      var y = (i / W) | 0, left = i, right = i, first = y * W, last = first + W - 1;
      while (left > first && same(left - 1)) left--;
      while (right < last && same(right + 1)) right++;
      var up = false, down = false;
      for (var k = left; k <= right; k++) {
        done[k] = 1;
        if (y > 0) { if (same(k - W)) { if (!up) { stack.push(k - W); up = true; } } else up = false; }
        if (y < H - 1) { if (same(k + W)) { if (!down) { stack.push(k + W); down = true; } } else down = false; }
      }
    }
    /* Paint the area, then tint the one-pixel soft edge around it so no pale ring is left. */
    for (var p = 0; p < W * H; p++) {
      var q = p * 4;
      if (done[p]) { d[q] = nr; d[q + 1] = ng; d[q + 2] = nb; d[q + 3] = 255; }
      else if ((p % W && done[p - 1] === 1) || (p % W < W - 1 && done[p + 1] === 1) || (p >= W && done[p - W] === 1) || (p < W * (H - 1) && done[p + W] === 1)) {
        d[q] = (d[q] + nr) >> 1; d[q + 1] = (d[q + 1] + ng) >> 1; d[q + 2] = (d[q + 2] + nb) >> 1;
      }
    }
    dctx.putImageData(image, 0, 0);
    return true;
  }

  function apply(op) {
    if (op.t === 'clear') { dctx.fillStyle = '#ffffff'; dctx.fillRect(0, 0, W, H); }
    else if (op.t === 'stamp') drawStamp(dctx, op);
    else if (op.t === 'fill') flood(op);
    else { lctx.clearRect(0, 0, W, H); onLayer(lctx, op); merge(op); }
  }

  /* ---------- history ---------- */

  function copy(source) {
    var c = blank();
    c.getContext('2d').drawImage(source, 0, 0);
    return c;
  }

  /* Call after the step is already on the drawing. */
  function record(op) {
    ops.length = at;
    snaps = snaps.filter(function (s) { return s.at <= at; });
    ops.push(op);
    at++;
    var lastSnap = snaps.length ? snaps[snaps.length - 1].at : 0;
    if (at - lastSnap >= EVERY) snaps.push({ at: at, canvas: copy(doc) });
    if (ops.length > KEEP && snaps.length) {
      var oldest = snaps.shift();
      base = oldest.canvas;
      ops = ops.slice(oldest.at);
      at -= oldest.at;
      snaps.forEach(function (s) { s.at -= oldest.at; });
    }
    update();
    render();
  }

  function rebuild() {
    var from = 0, picture = base;
    snaps.forEach(function (s) { if (s.at <= at) { from = s.at; picture = s.canvas; } });
    dctx.drawImage(picture, 0, 0);
    for (var i = from; i < at; i++) apply(ops[i]);
  }

  function undo() {
    if (live || typing || !at) return;
    at--;
    rebuild();
    update();
    render();
    say('Undone.');
  }

  function redo() {
    if (live || typing || at >= ops.length) return;
    apply(ops[at]);
    at++;
    update();
    render();
    say('Redone.');
  }

  function isCleared() { return at ? ops[at - 1].t === 'clear' : base === firstBase; }
  var firstBase = base;

  /* ---------- screen ---------- */

  function render() {
    if (frame) return;
    frame = window.requestAnimationFrame(function () {
      frame = 0;
      var w = view.width, h = view.height;
      vctx.setTransform(1, 0, 0, 1, 0, 0);
      vctx.imageSmoothingQuality = 'high';
      vctx.drawImage(doc, 0, 0, w, h);
      if (live || typing) {
        vctx.save();
        blend(vctx, live);
        vctx.drawImage(layer, 0, 0, w, h);
        vctx.restore();
      }
      if (state.tool === 'sticker' && ghost && ready(state.sticker)) {
        vctx.save();
        vctx.setTransform(w / W, 0, 0, h / H, 0, 0);
        vctx.globalAlpha = 0.6;
        drawStamp(vctx, stampAt(ghost));
        vctx.restore();
      }
    });
  }

  function fit() {
    var width = view.clientWidth;
    if (!width) return;
    var ratio = window.devicePixelRatio || 1;
    var w = Math.round(width * ratio), h = Math.round(width * ratio * H / W);
    if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
    render();
  }

  function point(event) {
    var box = view.getBoundingClientRect();
    return {
      x: (event.clientX - box.left - view.clientLeft) * W / view.clientWidth,
      y: (event.clientY - box.top - view.clientTop) * H / view.clientHeight,
      p: event.pressure > 0 ? event.pressure : 0.5
    };
  }

  function stampAt(q) {
    return { t: 'stamp', name: state.sticker, x: q.x, y: q.y, size: SIZES.sticker[state.stampSize], turn: state.turn, flip: state.flip };
  }

  /* ---------- typing on the board ---------- */

  var textInput = $('text-input');

  function textOp() {
    return { t: 'text', text: textInput.value, x: typing.x, y: typing.y, size: SIZES.text[state.size], font: state.font, color: state.fg };
  }

  function showTyping() {
    if (!typing) return;
    lctx.clearRect(0, 0, W, H);
    var op = textOp();
    words(lctx, op);
    lctx.save();
    lctx.font = fontFor(op);
    lctx.fillStyle = state.fg;
    lctx.fillRect(op.x + lctx.measureText(op.text).width + 4, op.y - op.size / 2, 4, op.size);   /* the caret */
    lctx.restore();
    render();
  }

  function stopTyping(keep) {
    if (!typing) return;
    var op = textOp();
    typing = null;
    textInput.value = '';
    lctx.clearRect(0, 0, W, H);
    if (keep && op.text.trim()) { apply(op); record(op); }
    render();
  }

  textInput.addEventListener('input', showTyping);
  textInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') { event.preventDefault(); stopTyping(true); }
    if (event.key === 'Escape') { event.stopPropagation(); stopTyping(false); }
  });

  /* ---------- pointer ---------- */

  var status = $('board-status');
  var position = $('pos');
  function say(text) { status.textContent = text; }

  function addPuff(q) {
    live.puffs.push({ x: q.x, y: q.y });
    puff(lctx, live, live.puffs.length - 1);
    render();
  }

  function begin(event) {
    if (pointer !== null || (event.button !== 0 && event.button !== 2 && event.pointerType === 'mouse')) return;
    event.preventDefault();
    disarm();
    var q = point(event);
    var other = event.button === 2;           /* right button uses the fill color, as old paint programs did */
    var color = other ? state.bg : state.fg;
    var tool = state.tool;

    if (tool === 'fill') {
      var op = { t: 'fill', x: q.x, y: q.y, color: other || state.pour ? state.bg : state.fg };
      if (flood(op)) record(op);
      return;
    }
    if (tool === 'picker') {
      var d = dctx.getImageData(Math.max(0, Math.min(W - 1, Math.floor(q.x))), Math.max(0, Math.min(H - 1, Math.floor(q.y))), 1, 1).data;
      var hex = '#' + [0, 1, 2].map(function (i) { return ('0' + d[i].toString(16)).slice(-2); }).join('');
      setColor(hex, other ? 'bg' : state.slot);
      say('Picked ' + hex + '.');
      choose(state.lastTool);
      return;
    }
    if (tool === 'text') {
      stopTyping(true);
      typing = { x: q.x, y: q.y };
      pointer = event.pointerId;
      showTyping();
      return;
    }

    pointer = event.pointerId;
    try { view.setPointerCapture(pointer); } catch (e) { /* synthetic pointers */ }
    if (tool === 'sticker') { ghost = q; ghost.down = true; render(); return; }
    lctx.clearRect(0, 0, W, H);
    if (tool === 'spray') {
      live = { t: 'spray', color: color, r: SIZES.spray[state.size], seed: (Math.random() * 1e9) | 0, puffs: [], here: q };
      addPuff(q);
      /* Holding still keeps spraying, like a real can. */
      sprayTimer = window.setInterval(function () { if (live && live.t === 'spray' && live.puffs.length < 1500) addPuff(live.here); }, 28);
    } else if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
      live = { t: 'shape', kind: tool, color: color, fill: other ? state.fg : state.bg, filled: state.filled, w: SIZES[tool][state.size], a: q, b: q };
    } else {
      live = { t: 'path', kind: tool, color: color, w: SIZES[tool][state.size], pen: event.pointerType === 'pen' && tool !== 'eraser' && tool !== 'marker', pts: [q] };
      piece(lctx, live, 0);
    }
    render();
  }

  function constrain(a, b, kind) {
    var dx = b.x - a.x, dy = b.y - a.y;
    if (kind === 'line') {
      var step = Math.PI / 4, angle = Math.round(Math.atan2(dy, dx) / step) * step, long = Math.hypot(dx, dy);
      return { x: a.x + Math.cos(angle) * long, y: a.y + Math.sin(angle) * long };
    }
    var side = Math.max(Math.abs(dx), Math.abs(dy));
    return { x: a.x + side * (dx < 0 ? -1 : 1), y: a.y + side * (dy < 0 ? -1 : 1) };
  }

  function move(event) {
    var q = point(event);
    var inside = q.x >= 0 && q.y >= 0 && q.x <= W && q.y <= H;
    position.textContent = inside ? Math.round(q.x) + ', ' + Math.round(q.y) + ' px' : 'Off the board';
    if (state.tool === 'sticker') {
      if (pointer !== null && event.pointerId !== pointer) return;
      var down = pointer !== null;
      if (down || event.pointerType !== 'touch') { ghost = q; ghost.down = down; render(); }
      return;
    }
    if (event.pointerId !== pointer || !live) return;
    if (live.t === 'shape') {
      live.b = event.shiftKey ? constrain(live.a, q, live.kind) : q;
      lctx.clearRect(0, 0, W, H);
      shape(lctx, live);
    } else {
      var events = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
      (events.length ? events : [event]).forEach(function (e) {
        var n = point(e);
        if (live.t === 'spray') { live.here = n; if (live.puffs.length < 1500) addPuff(n); return; }
        var last = live.pts[live.pts.length - 1];
        if (Math.hypot(n.x - last.x, n.y - last.y) < 1.2) return;
        live.pts.push(n);
        piece(lctx, live, live.pts.length - 1);
      });
    }
    render();
  }

  function end(event) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (state.tool === 'text') { textInput.focus({ preventScroll: true }); return; }
    if (state.tool === 'sticker') {
      if (ghost && ghost.down && event.type === 'pointerup') {
        var q = point(event);
        if (q.x >= 0 && q.y >= 0 && q.x <= W && q.y <= H) {
          if (ready(state.sticker)) { var stamp = stampAt(q); drawStamp(dctx, stamp); record(stamp); }
          else say('That sticker is still loading. Try again.');
        }
      }
      if (ghost) ghost.down = false;
      if (event.pointerType === 'touch') ghost = null;
      render();
      return;
    }
    if (!live) return;
    window.clearInterval(sprayTimer);
    var op = live;
    live = null;
    delete op.here;
    if (op.t === 'path') tail(lctx, op);
    if (op.t === 'shape' && Math.hypot(op.b.x - op.a.x, op.b.y - op.a.y) < 3) { lctx.clearRect(0, 0, W, H); render(); return; }
    merge(op);
    record(op);
  }

  view.addEventListener('pointerdown', begin);
  view.addEventListener('pointermove', move);
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);
  view.addEventListener('lostpointercapture', end);
  view.addEventListener('pointerleave', function () {
    position.textContent = 'Off the board';
    if (pointer === null && ghost) { ghost = null; render(); }
  });
  view.addEventListener('contextmenu', function (event) { event.preventDefault(); });

  var wheel = 0;
  view.addEventListener('wheel', function (event) {
    if (state.tool !== 'sticker') return;     /* otherwise the page scrolls as usual */
    event.preventDefault();
    wheel += event.deltaY;
    if (Math.abs(wheel) < 40) return;
    setStampSize(state.stampSize + (wheel < 0 ? 1 : -1));
    wheel = 0;
  }, { passive: false });

  /* ---------- sticker tray ---------- */

  var tray = $('tray');
  var grid = $('sticker-grid');
  var wide = window.matchMedia('(min-width: 1200px)');
  var small = window.matchMedia('(max-width: 899px)');
  var preloaded = false;

  function title(name) {
    return LABELS[name] || name.charAt(0).toUpperCase() + name.slice(1).replace(/-/g, ' ');
  }

  function fillTray() {
    grid.textContent = '';
    STICKERS[state.tab].forEach(function (name) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-sticker', name);
      b.setAttribute('aria-label', title(name) + ' sticker');
      b.setAttribute('aria-pressed', String(state.tool === 'sticker' && state.sticker === name));
      var img = document.createElement('img');
      img.src = '/whiteboard/stickers/' + name + '.svg?v=1';
      img.alt = '';
      img.width = 44;
      img.height = 44;
      img.draggable = false;
      b.appendChild(img);
      grid.appendChild(b);
    });
  }

  /* The first time the tray is shown, fetch the whole set so stamping never waits. */
  function loadStickers() {
    if (preloaded) return;
    preloaded = true;
    Object.keys(STICKERS).forEach(function (k) { STICKERS[k].forEach(sticker); });
    fillTray();
  }

  function openTray(open) {
    tray.classList.toggle('open', open);
    if (open) loadStickers();
  }

  function setTab(tab, focus) {
    state.tab = tab;
    all('[role="tab"]', tray).forEach(function (t) {
      var on = t.getAttribute('data-tab') === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on) { grid.setAttribute('aria-labelledby', t.id); if (focus) t.focus(); }
    });
    if (preloaded) fillTray();
  }

  tray.addEventListener('keydown', function (event) {
    var tab = event.target.closest('[role="tab"]');
    var step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!tab || !step) return;
    event.preventDefault();
    var keys = Object.keys(STICKERS);
    setTab(keys[(keys.indexOf(state.tab) + step + keys.length) % keys.length], true);
  });

  /* ---------- tools and colors ---------- */

  var clearButton = $('clear');
  var armed = 0;

  function disarm() {
    if (!armed) return;
    window.clearTimeout(armed);
    armed = 0;
    clearButton.removeAttribute('data-armed');
    $('clear-label').textContent = 'Clear';
    clearButton.setAttribute('aria-label', 'Clear');
  }

  function setStampSize(n) {
    state.stampSize = Math.max(0, Math.min(3, n));
    update();
    render();
  }

  function choose(tool) {
    stopTyping(true);
    if (tool !== 'picker' && tool !== 'sticker') state.lastTool = tool;
    state.tool = tool;
    ghost = null;
    if (tool === 'sticker') { loadStickers(); openTray(true); sticker(state.sticker); }
    else openTray(false);
    if (tool === 'text' && document.fonts) document.fonts.load('80px Hand');
    update();
    render();
  }

  function setColor(hex, slot) {
    state[slot] = hex;
    update();
    showTyping();
  }

  function update() {
    all('[data-tool]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tool') === state.tool)); });
    var size = state.tool === 'sticker' ? state.stampSize : state.size;
    all('[data-size]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-size') === size)); });
    all('[data-for]').forEach(function (el) { el.hidden = el.getAttribute('data-for').split(' ').indexOf(state.tool) < 0; });
    $('sizes').hidden = state.tool === 'fill' || state.tool === 'picker' || state.tool === 'sticker';   /* stickers use the slider */
    all('[data-filled]').forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-filled') === 'yes') === state.filled)); });
    all('[data-font]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-font') === state.font)); });
    $('pour').setAttribute('aria-pressed', String(state.pour));
    $('flip').setAttribute('aria-pressed', String(state.flip));
    $('stamp-size').value = String(state.stampSize);
    $('stamp-size').setAttribute('aria-valuetext', SIZE_NAMES[state.stampSize]);
    $('stamp-size-name').textContent = SIZE_NAMES[state.stampSize];
    $('turn-value').textContent = state.turn + '°';
    all('[data-sticker]', grid).forEach(function (b) { b.setAttribute('aria-pressed', String(state.tool === 'sticker' && b.getAttribute('data-sticker') === state.sticker)); });
    ['fg', 'bg'].forEach(function (slot) {
      var b = $(slot + '-slot');
      b.style.backgroundColor = state[slot];
      b.setAttribute('aria-pressed', String(state.slot === slot));
      b.setAttribute('aria-label', (slot === 'fg' ? 'Line color ' : 'Fill color ') + state[slot]);
    });
    $('slot-name').textContent = state.slot === 'fg' ? 'Line color' : 'Fill color';
    $('undo').setAttribute('aria-disabled', String(!at));
    $('redo').setAttribute('aria-disabled', String(at >= ops.length));
    clearButton.setAttribute('aria-disabled', String(isCleared()));
    $('toolname').textContent = NAMES[state.tool] + (state.tool === 'sticker' ? ': ' + title(state.sticker) : '');
    view.setAttribute('data-tool', state.tool);
  }

  all('.swatches button').forEach(function (b) {
    var hex = b.getAttribute('data-color');
    b.style.backgroundColor = hex;
    b.addEventListener('contextmenu', function (event) { event.preventDefault(); setColor(hex, 'bg'); });
  });
  $('custom-color').addEventListener('input', function (event) { setColor(event.target.value, state.slot); });
  $('stamp-size').addEventListener('input', function (event) { setStampSize(+event.target.value); });

  app.addEventListener('click', function (event) {
    var b = event.target.closest('button');
    if (!b) return;
    if (b !== clearButton) disarm();
    function has(name) { return b.hasAttribute(name); }
    if (has('data-tool')) {
      var tool = b.getAttribute('data-tool');
      choose(tool);
      return;
    }
    if (has('data-sticker')) {
      state.sticker = b.getAttribute('data-sticker');
      choose('sticker');
      if (small.matches) openTray(false);       /* get the sheet out of the way so the board shows */
      say(title(state.sticker) + ' ready to stamp.');
      return;
    }
    if (has('data-tab')) { setTab(b.getAttribute('data-tab')); return; }
    if (has('data-size')) {
      if (state.tool === 'sticker') state.stampSize = +b.getAttribute('data-size');
      else state.size = +b.getAttribute('data-size');
      showTyping();
    } else if (has('data-color')) setColor(b.getAttribute('data-color'), state.slot);
    else if (has('data-slot')) state.slot = b.getAttribute('data-slot');
    else if (has('data-filled')) state.filled = b.getAttribute('data-filled') === 'yes';
    else if (has('data-font')) { state.font = b.getAttribute('data-font'); showTyping(); }
    else if (b.id === 'pour') state.pour = !state.pour;
    else if (b.id === 'turn-left') state.turn = (state.turn + 345) % 360;
    else if (b.id === 'turn-right') state.turn = (state.turn + 15) % 360;
    else if (b.id === 'flip') state.flip = !state.flip;
    else if (b.id === 'stamp-done') choose(state.lastTool);
    else if (b.id === 'tray-open') openTray(true);
    else if (b.id === 'tray-close') openTray(false);
    else if (b.id === 'text-add') stopTyping(true);
    else if (b.id === 'undo') { stopTyping(true); undo(); }
    else if (b.id === 'redo') redo();
    else if (b.id === 'save') save();
    else if (b === clearButton) {
      stopTyping(true);
      if (live || isCleared()) return;
      if (!armed) {
        /* A second tap on the same button confirms. */
        clearButton.setAttribute('data-armed', '');
        $('clear-label').textContent = 'Confirm';
        clearButton.setAttribute('aria-label', 'Confirm clearing the board');
        say('Tap Confirm to erase the whole board.');
        armed = window.setTimeout(disarm, 4000);
        return;
      }
      disarm();
      var op = { t: 'clear' };
      apply(op);
      record(op);
      say('Board cleared. Undo brings it back.');
    }
    update();
    render();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      if (state.tool === 'sticker') { choose(state.lastTool); say('Left sticker mode.'); }
      return;
    }
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    if (event.target === textInput) return;    /* let the text box undo its own typing */
    var key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    disarm();
    if (key === 'y' || event.shiftKey) redo(); else undo();
  });

  /* ---------- save ---------- */

  function save() {
    stopTyping(true);
    var out = copy(doc);
    var c = out.getContext('2d');
    c.font = '600 40px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif';
    c.textAlign = 'right';
    c.lineWidth = 12;
    c.lineJoin = 'round';
    c.strokeStyle = '#ffffff';       /* a white edge keeps the mark readable over ink */
    c.strokeText('rileyrosebee.com', W - 40, H - 38);
    c.fillStyle = '#595959';
    c.fillText('rileyrosebee.com', W - 40, H - 38);
    function failed() { say('The picture could not be saved. Try a screenshot instead.'); }
    try {
      out.toBlob(function (blob) {
        if (!blob) { failed(); return; }
        var url = URL.createObjectURL(blob);
        var link = document.createElement('a');
        link.href = url;
        link.download = 'whiteboard.png';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
        $('step-save').classList.remove('next');
        $('step-email').classList.add('next');
        say('Picture saved. Next, tap Email Riley.');
      }, 'image/png');
    } catch (e) { failed(); }
  }

  if (window.ResizeObserver) new ResizeObserver(fit).observe(view);
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  function whenWide() {
    if (!wide.matches) return;
    (window.requestIdleCallback || function (f) { window.setTimeout(f, 400); })(loadStickers);
  }
  if (wide.addEventListener) wide.addEventListener('change', whenWide);
  whenWide();     /* on wide screens the tray is always in view */
  fit();
  update();
}());
