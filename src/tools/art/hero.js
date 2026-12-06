/* Watercolour artwork for the invitation page, drawn on a 2D canvas.
   Rendered by render.js (node render.js hero.js <png_dir>); pack.py turns the
   PNGs into src/assets/b/*.webp.  The hero is a 1080 x 2160 box; the swans and the
   two rose corners are separate layers so they can float at their own depth.
   All artwork is original and seeded. */
(function () {
  'use strict';
  var W = 1080, H = 2160, TAU = Math.PI * 2;
  var F = window.Flora, lerp = F.lerp, hex = F.hex, rgba = F.rgba, mixc = F.mixc, RNG = F.RNG;

  var PAL = {
    pink: { core: '#6e2a33', dark: '#ae5f69', mid: '#da979d', light: '#f2cbca', rim: '#fff0ee' },
    dusty: { core: '#7a4844', dark: '#bf8b82', mid: '#e5bdb1', light: '#f7e0d7', rim: '#fff6f1' },
    wine: { core: '#2a0710', dark: '#58101f', mid: '#8a2133', light: '#b34556', rim: '#d88893' },
    cream: F.PAL.cream, white: F.PAL.white, blush: F.PAL.blush
  };
  var GREENS = ['#7c8a62', '#8e9a74', '#a2a884', '#6b7a55', '#93a07e'];
  // petal shadows tinted by each rose's own colour (softer than black, more like paint)
  var SHADOW = { pink: '110,40,52', dusty: '110,62,56', wine: '40,4,10', cream: '120,92,60', white: '110,100,84', blush: '120,80,70' };

  /* ================================================================ helpers */
  function vgrad(g, y0, y1, stops) { var gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function hgrad(g, x0, x1, stops) { var gr = g.createLinearGradient(x0, 0, x1, 0); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function radial(g, x, y, r0, r1, stops) { var gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // an irregular soft blob path (watercolour puddle)
  function blob(g, x, y, rx, ry, seed, rough) {
    var rnd = RNG(seed), n = 36, p = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
    rough = rough == null ? .22 : rough;
    g.beginPath();
    for (var i = 0; i <= n; i++) {
      var a = i / n * TAU;
      var r = 1 + rough * (.45 * Math.sin(2 * a + p[0]) + .3 * Math.sin(5 * a + p[1]) + .17 * Math.sin(9 * a + p[2]) + .08 * Math.sin(17 * a + p[3]));
      var px = x + Math.cos(a) * rx * r, py = y + Math.sin(a) * ry * r;
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    }
    g.closePath();
  }
  // a watercolour wash: soft body + darker pooled edge
  function wash(g, path, col, a, soft, edge) {
    g.save();
    g.globalAlpha = a;
    g.filter = 'blur(' + (soft || 1.5) + 'px)';
    g.fillStyle = col; path(); g.fill();
    if (edge) {
      g.save(); path(); g.clip();
      g.filter = 'blur(' + Math.max(1, edge * .45) + 'px)';
      g.globalAlpha = a * .5;
      g.strokeStyle = rgba(mixc(hex(col), [60, 40, 30], .28)); g.lineWidth = edge; path(); g.stroke();
      g.restore();
    }
    g.restore();
  }
  // granulation: tiny pigment specks over what is already painted (source-atop keeps alpha)
  function granulate(g, x, y, w, h, seed, a, col) {
    var rnd = RNG(seed), c = hex(col || '#5a4636');
    g.save(); g.globalCompositeOperation = 'source-atop';
    var n = Math.round(w * h / 90);
    for (var i = 0; i < n; i++) {
      var px = x + rnd() * w, py = y + rnd() * h, r = .4 + rnd() * 1.3;
      g.fillStyle = rgba(c, a * (.3 + rnd() * .7));
      g.fillRect(px, py, r, r);
    }
    g.restore();
  }
  // large soft colour blooms (uneven pigment) over painted areas
  function blooms(g, x, y, w, h, seed, cols, a, size) {
    var rnd = RNG(seed);
    g.save(); g.globalCompositeOperation = 'source-atop';
    var n = Math.round(w * h / (size * size) * 1.4) + 3;
    for (var i = 0; i < n; i++) {
      var px = x + rnd() * w, py = y + rnd() * h, r = size * (.5 + rnd());
      g.fillStyle = radial(g, px, py, 0, r, [[0, rgba(hex(cols[i % cols.length]), a)], [1, rgba(hex(cols[i % cols.length]), 0)]]);
      g.fillRect(px - r, py - r, 2 * r, 2 * r);
    }
    g.restore();
  }
  function curvePts(p, n) {
    // cubic bezier chain: p = [P0, C1, C2, P1, C3, C4, P2, ...]
    var out = [];
    for (var s = 0; s + 3 < p.length; s += 3) {
      for (var i = s ? 1 : 0; i <= n; i++) {
        var t = i / n, u = 1 - t;
        out.push([u * u * u * p[s][0] + 3 * u * u * t * p[s + 1][0] + 3 * u * t * t * p[s + 2][0] + t * t * t * p[s + 3][0],
                  u * u * u * p[s][1] + 3 * u * u * t * p[s + 1][1] + 3 * u * t * t * p[s + 2][1] + t * t * t * p[s + 3][1]]);
      }
    }
    return out;
  }
  function tube(pts, w0, w1) {
    // polygon around a centre line, width tapering from w0 to w1
    var L = [], R = [], n = pts.length;
    for (var i = 0; i < n; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      var w = lerp(w0, w1, i / (n - 1)) / 2;
      L.push([pts[i][0] - dy / d * w, pts[i][1] + dx / d * w]);
      R.push([pts[i][0] + dy / d * w, pts[i][1] - dx / d * w]);
    }
    return L.concat(R.reverse());
  }
  function poly(g, P) { g.beginPath(); P.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); }

  /* ================================================================ foliage */
  // painterly foliage: clusters of small leaf dabs, shadows first and lights last
  function foliage(g, x, y, w, h, seed, tone, o) {
    o = o || {};
    var rnd = RNG(seed), base = hex(tone), dark = mixc(base, [50, 58, 38], .55), lite = mixc(base, [246, 240, 206], .55);
    var c = canvas(Math.ceil(w * 1.5), Math.ceil(h * 1.5)), cg = c.getContext('2d');
    var ox = c.width / 2, oy = c.height / 2, n = o.clusters || 16, clusters = [];
    for (var i = 0; i < n; i++) {
      var a = rnd() * TAU, r = Math.sqrt(rnd());
      clusters.push([ox + Math.cos(a) * r * w * .42, oy + Math.sin(a) * r * h * .42, (w + h) * (.06 + rnd() * .05)]);
    }
    clusters.sort(function (p, q) { return p[1] - q[1]; });
    for (var pass = 0; pass < 3; pass++) {
      clusters.forEach(function (cl) {
        var m = Math.round(cl[2] * cl[2] / (o.density || 22));
        for (var k = 0; k < m; k++) {
          var dx = (rnd() + rnd() - 1) * cl[2], dy = (rnd() + rnd() - 1) * cl[2] * .85;
          var tl = (-dx * .7 - dy) / cl[2];
          var which = tl < -.15 ? 0 : tl < .35 ? 1 : 2;
          if (which !== pass) continue;
          var yk = Math.max(-1, Math.min(1, (cl[1] - oy) / (h * .5)));
          var col = pass === 0 ? mixc(base, dark, .55 + yk * .2) : pass === 1 ? mixc(base, dark, .12 + yk * .18) : mixc(base, lite, .45 - yk * .15);
          var sz = (o.dab || 7) * (.55 + rnd() * .9);
          cg.fillStyle = rgba(col, (o.alpha || .55) * (.45 + rnd() * .55));
          cg.beginPath(); cg.ellipse(cl[0] + dx, cl[1] + dy, sz, sz * (.45 + rnd() * .35), rnd() * TAU, 0, TAU); cg.fill();
        }
      });
    }
    // a few twigs showing through
    cg.strokeStyle = rgba(mixc(base, [70, 58, 40], .6), .35); cg.lineCap = 'round';
    for (var t = 0; t < (o.twigs || 6); t++) {
      var tx = ox + (rnd() - .5) * w * .5, ty = oy + h * .3;
      cg.lineWidth = 2 + rnd() * 3;
      cg.beginPath(); cg.moveTo(tx, ty + h * .3); cg.quadraticCurveTo(tx + (rnd() - .5) * 40, ty, tx + (rnd() - .5) * 80, ty - h * (.15 + rnd() * .2)); cg.stroke();
    }
    g.save(); g.filter = 'blur(' + (o.blur || .9) + 'px)'; g.globalAlpha = o.opacity || 1;
    g.drawImage(c, x - ox, y - oy); g.restore();
  }
  // a weeping willow: a soft crown and curtains of hanging leaf strings
  function willow(g, x, y, w, h, seed, tone, o) {
    o = o || {};
    var rnd = RNG(seed), base = hex(tone), dark = mixc(base, [50, 58, 38], .5), lite = mixc(base, [246, 240, 206], .5);
    foliage(g, x, y - h * .28, w * .9, h * .38, seed + 1, tone, { dab: 7, opacity: o.opacity || .9, blur: o.blur || 1 });
    var c = canvas(Math.ceil(w * 1.4), Math.ceil(h * 1.3)), cg = c.getContext('2d'), ox = c.width / 2, oy = c.height * .2;
    for (var i = 0; i < (o.n || 60); i++) {
      var sx = ox + (rnd() - .5) * w, sy = oy + (rnd() - .3) * h * .22, L = h * (.35 + rnd() * .55), bend = (rnd() - .5) * 50;
      var steps = Math.round(L / 8);
      for (var k = 0; k < steps; k++) {
        var t = k / steps, px = sx + bend * t * t + Math.sin(t * 3 + i) * 5, py = sy + L * t;
        var col = mixc(base, (k + i) % 3 ? dark : lite, .25 + rnd() * .45);
        cg.fillStyle = rgba(col, .42 * (1 - t * .55));
        cg.beginPath(); cg.ellipse(px + (rnd() - .5) * 7, py, 2.2 + rnd() * 2, 6 + rnd() * 5, (rnd() - .5) * .7, 0, TAU); cg.fill();
      }
    }
    g.save(); g.filter = 'blur(' + (o.blur || 1) + 'px)'; g.globalAlpha = o.opacity || .9;
    g.drawImage(c, x - ox, y - h * .3 - oy); g.restore();
  }
  function wcLeaf(g, x, y, L, ang, col, rnd) {
    var c = hex(col), d = mixc(c, [40, 48, 30], .45), l = mixc(c, [230, 232, 210], .4);
    g.save(); g.translate(x, y); g.rotate(ang);
    var w = L * (.24 + rnd() * .08);
    g.filter = 'blur(.7px)';
    g.fillStyle = hgrad(g, 0, L, [[0, rgba(d, .9)], [.4, rgba(c, .9)], [1, rgba(l, .85)]]);
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -w * 1.25, L * .78, -w * .8, L, 0); g.bezierCurveTo(L * .76, w * .9, L * .3, w * 1.15, 0, 0); g.fill();
    g.filter = 'none';
    // pooled edge + midrib
    g.strokeStyle = rgba(d, .35); g.lineWidth = Math.max(1, L * .025);
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -w * 1.25, L * .78, -w * .8, L, 0); g.stroke();
    g.strokeStyle = rgba(l, .5); g.lineWidth = Math.max(.8, L * .02);
    g.beginPath(); g.moveTo(L * .05, 0); g.quadraticCurveTo(L * .5, -w * .1, L * .92, 0); g.stroke();
    g.restore();
  }
  function vine(g, pts, width, col) {
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = col || 'rgba(110,100,72,.7)'; g.lineWidth = width;
    g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke();
    g.restore();
  }
  function smallFlowers(g, x, y, R, n, rnd, col) {
    // five-petal filler blossoms (jasmine-like)
    for (var i = 0; i < n; i++) {
      var px = x + (rnd() - .5) * R * 2, py = y + (rnd() - .5) * R * 2, r = R * (.12 + rnd() * .1), rot = rnd() * TAU;
      g.save(); g.translate(px, py); g.rotate(rot);
      g.shadowColor = 'rgba(80,60,40,.25)'; g.shadowBlur = r * .6; g.shadowOffsetY = r * .2;
      for (var k = 0; k < 5; k++) {
        var a = k * TAU / 5;
        g.fillStyle = radial(g, Math.cos(a) * r * .5, Math.sin(a) * r * .5, 0, r * .7, [[0, col || '#fffaf2'], [1, 'rgba(226,212,192,.9)']]);
        g.beginPath(); g.ellipse(Math.cos(a) * r * .55, Math.sin(a) * r * .55, r * .52, r * .36, a, 0, TAU); g.fill();
      }
      g.shadowColor = 'transparent';
      g.fillStyle = '#d9b46a'; g.beginPath(); g.arc(0, 0, r * .18, 0, TAU); g.fill();
      g.restore();
    }
  }

  /* ================================================================ BACK: sky, trees, lake */
  var SHORE = 1450, WL = 1570;           // far bank line; the swans' waterline
  function heroBack(g) {
    g.fillStyle = vgrad(g, 0, SHORE, [[0, '#ead8c3'], [.35, '#f4e7d7'], [.75, '#f8eee2'], [1, '#f1e4d1']]);
    g.fillRect(0, 0, W, SHORE + 10);
    g.fillStyle = radial(g, 540, 880, 40, 760, [[0, 'rgba(255,252,246,.95)'], [.5, 'rgba(255,249,240,.55)'], [1, 'rgba(255,249,240,0)']]);
    g.fillRect(0, 0, W, H);
    [[300, 520, 260, 60], [760, 430, 300, 70], [560, 640, 200, 40], [880, 700, 220, 50]].forEach(function (c, i) {
      wash(g, function () { blob(g, c[0], c[1], c[2], c[3], 40 + i, .3); }, '#fffaf3', .5, 18, 0);
    });
    // far bank: hazy hills
    for (var k = 0; k < 3; k++) {
      (function (k) {
        var yy = SHORE - 46 + k * 18, tone = ['#ddd3bd', '#cec7ab', '#bfbb9c'][k];
        wash(g, function () {
          g.beginPath(); g.moveTo(0, SHORE + 20);
          for (var x = 0; x <= W; x += 20) g.lineTo(x, yy - 26 - 34 * Math.sin(x / 140 + k * 1.7) - 22 * Math.sin(x / 57 + k));
          g.lineTo(W, SHORE + 20); g.closePath();
        }, tone, .6, 4, 0);
      })(k);
    }
    // a pale domed pavilion on the far bank
    (function () {
      var x = 540, y = SHORE - 64;
      g.save(); g.globalAlpha = .6; g.filter = 'blur(1.2px)';
      g.fillStyle = '#f3ebdf'; g.fillRect(x - 50, y - 16, 100, 46);
      g.beginPath(); g.ellipse(x, y - 18, 42, 38, 0, Math.PI, TAU); g.fill();
      g.fillRect(x - 3, y - 74, 6, 18);
      g.fillStyle = '#cfc2ab';
      for (var i = -1; i <= 1; i++) { g.beginPath(); g.ellipse(x + i * 30, y + 8, 9, 14, 0, Math.PI, TAU); g.rect(x + i * 30 - 9, y + 8, 18, 22); g.fill(); }
      g.restore();
    })();
    // trees: distant (pale, soft) to near (fuller), framing the lake
    foliage(g, 330, SHORE - 90, 260, 170, 9, '#bdbc9c', { dab: 6, alpha: .45, blur: 1.6, opacity: .8 });
    foliage(g, 760, SHORE - 100, 300, 190, 10, '#b9b997', { dab: 6, alpha: .45, blur: 1.6, opacity: .8 });
    // tall soft trees behind the columns (crowns stacked up the trunk)
    [[120, 7, '#a9ab88', -1], [960, 8, '#a6a884', 1]].forEach(function (t) {
      var x = t[0], sd = t[1], tone = t[2];
      g.save(); g.strokeStyle = 'rgba(120,104,80,.35)'; g.lineWidth = 14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, SHORE); g.quadraticCurveTo(x + t[3] * 30, SHORE - 300, x + t[3] * 10, SHORE - 640); g.stroke(); g.restore();
      foliage(g, x + t[3] * 20, SHORE - 700, 360, 300, sd, tone, { dab: 8, clusters: 16, alpha: .5, blur: 1.3, opacity: .85 });
      foliage(g, x - t[3] * 10, SHORE - 480, 420, 320, sd + 20, tone, { dab: 8, clusters: 18, alpha: .5, blur: 1.2, opacity: .9 });
      foliage(g, x + t[3] * 30, SHORE - 250, 460, 300, sd + 40, tone, { dab: 8, clusters: 18, alpha: .52, blur: 1.1 });
    });
    // a touch of drooping willow on the near side of each
    willow(g, 270, SHORE - 420, 220, 380, 17, '#b3b391', { n: 22, opacity: .55, blur: 1.6 });
    willow(g, 820, SHORE - 430, 220, 380, 18, '#b0b08e', { n: 22, opacity: .55, blur: 1.6 });
    foliage(g, 30, SHORE - 160, 300, 380, 11, '#959b77', { dab: 8, clusters: 18 });
    foliage(g, 1060, SHORE - 170, 320, 400, 12, '#92987a', { dab: 8, clusters: 18 });
    // the lake
    g.fillStyle = vgrad(g, SHORE, H, [[0, '#ede3d3'], [.22, '#e7dbc8'], [1, '#dacdb7']]);
    g.fillRect(0, SHORE, W, H - SHORE);
    var c = canvas(W, SHORE); c.getContext('2d').drawImage(g.canvas, 0, 0);
    g.save(); g.globalAlpha = .42; g.filter = 'blur(5px)';
    g.translate(0, SHORE * 2); g.scale(1, -1);
    g.drawImage(c, 0, SHORE - 560, W, 560, 0, SHORE - 560, W, 560);
    g.restore();
    g.fillStyle = radial(g, 540, SHORE + 140, 20, 560, [[0, 'rgba(255,251,244,.8)'], [1, 'rgba(255,251,244,0)']]);
    g.fillRect(0, SHORE, W, H - SHORE);
    var rnd = RNG(77);
    g.save(); g.lineCap = 'round';
    for (var i = 0; i < 80; i++) {
      var yy2 = SHORE + 8 + Math.pow(rnd(), 1.4) * (H - SHORE - 20), L = 40 + rnd() * 220 * (1 + (yy2 - SHORE) / 600), xx = rnd() * W;
      g.strokeStyle = rnd() < .55 ? 'rgba(255,252,246,.6)' : 'rgba(170,150,120,.2)';
      g.lineWidth = 1.2 + rnd() * 2.4 * (yy2 - SHORE) / 600;
      g.filter = 'blur(.8px)';
      g.beginPath(); g.moveTo(xx - L / 2, yy2); g.quadraticCurveTo(xx, yy2 - 2, xx + L / 2, yy2); g.stroke();
    }
    g.filter = 'none';
    for (var j = 0; j < 70; j++) {
      var rx = rnd() * W, rh = 16 + rnd() * 44;
      g.strokeStyle = 'rgba(126,124,88,' + (.14 + rnd() * .2) + ')'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(rx, SHORE + 4); g.quadraticCurveTo(rx + (rnd() - .5) * 10, SHORE - rh * .5, rx + (rnd() - .5) * 16, SHORE - rh); g.stroke();
    }
    g.restore();
    blooms(g, 0, 0, W, H, 5, ['#e4cfb6', '#f8eee2', '#dbd1b6'], .14, 160);
    g.save(); g.globalCompositeOperation = 'soft-light';
    g.fillStyle = radial(g, 540, 700, 60, 1300, [[0, 'rgba(255,214,150,.55)'], [.6, 'rgba(255,214,150,.2)'], [1, 'rgba(255,214,150,0)']]);
    g.fillRect(0, 0, W, H); g.restore();
    granulate(g, 0, 0, W, H, 6, .045);
  }

  /* ================================================================ ARCH */
  var A = { x0: 160, x1: 920, ys: 880, ya: 330, top: 150 };
  function archCurve(x0, x1, ys, ya, n) {
    var c = (x0 + x1) / 2, hw = (x1 - x0) / 2, h = ys - ya;
    var r = (hw * hw + h * h) / (2 * hw);
    var aL0 = Math.PI, aL1 = Math.atan2(ya - ys, c - (x0 + r));
    if (aL1 < aL0) aL1 += TAU;
    var aR0 = Math.atan2(ya - ys, c - (x1 - r)), aR1 = 0;
    if (aR0 > 0) aR0 -= TAU;
    var pts = [], i, a;
    for (i = 0; i <= n; i++) { a = lerp(aL0, aL1, i / n); pts.push([x0 + r + Math.cos(a) * r, ys + Math.sin(a) * r]); }
    for (i = 1; i <= n; i++) { a = lerp(aR0, aR1, i / n); pts.push([x1 - r + Math.cos(a) * r, ys + Math.sin(a) * r]); }
    return pts;
  }
  // multifoil intrados: round lobes recede into the stone between sharp cusps
  function cusped(pts, lobes, depth) {
    var seg = [0], i;
    for (i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    var L = seg[seg.length - 1], out = [];
    for (i = 0; i < pts.length; i++) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      var nx = dy / d, ny = -dx / d;
      var k = Math.abs(Math.sin(Math.PI * lobes * seg[i] / L));
      out.push([pts[i][0] + nx * depth * Math.pow(k, .6), pts[i][1] + ny * depth * Math.pow(k, .6)]);
    }
    return out;
  }
  var OPEN = null;
  function openingPath(g, cont) {
    if (!OPEN) OPEN = cusped(archCurve(A.x0, A.x1, A.ys, A.ya, 120), 9, 24);
    if (!cont) g.beginPath();
    g.moveTo(A.x0, H + 10); OPEN.forEach(function (p) { g.lineTo(p[0], p[1]); }); g.lineTo(A.x1, H + 10); g.closePath();
  }
  function strokeCurve(g, P, dx, dy, cont) { if (!cont) g.beginPath(); P.forEach(function (p, i) { if (i) g.lineTo(p[0] + (dx || 0), p[1] + (dy || 0)); else g.moveTo(p[0] + (dx || 0), p[1] + (dy || 0)); }); }
  function stoneColumn(g, cx, yTop, yBot, w, lightSide) {
    var capH = w * 1.4, baseH = w * 1.1, sx = cx - w / 2;
    var shaftTop = yTop + capH, shaftBot = yBot - baseH;
    g.save();
    g.shadowColor = 'rgba(110,84,56,.3)'; g.shadowBlur = 22; g.shadowOffsetX = -lightSide * 8;
    g.fillStyle = hgrad(g, sx, sx + w, lightSide > 0 ? [[0, '#cdb99c'], [.3, '#ede2cf'], [.62, '#f9f2e6'], [1, '#d6c4a8']] : [[0, '#d6c4a8'], [.38, '#f9f2e6'], [.7, '#ede2cf'], [1, '#cdb99c']]);
    g.fillRect(sx, shaftTop, w, shaftBot - shaftTop);
    g.shadowColor = 'transparent';
    for (var f = 1; f < 6; f++) {
      var fx = sx + w * f / 6;
      g.fillStyle = hgrad(g, fx - w * .06, fx + w * .06, [[0, 'rgba(150,120,86,0)'], [.45, 'rgba(150,120,86,.2)'], [.6, 'rgba(255,252,244,.45)'], [1, 'rgba(255,252,244,0)']]);
      g.fillRect(fx - w * .06, shaftTop + 10, w * .12, shaftBot - shaftTop - 20);
    }
    var y = shaftTop;
    [[.12, 1.08, '#d9c8ad'], [.18, 1.2, '#f4ebdd'], [.42, 1.42, '#ebdfca'], [.22, 1.62, '#f7efe3'], [.2, 1.75, '#dfceb4']].forEach(function (b) {
      var bh = capH * b[0], bw = w * b[1];
      y -= bh;
      g.fillStyle = vgrad(g, y, y + bh, [[0, '#fcf7ee'], [.6, b[2]], [1, '#c2ad90']]);
      g.fillRect(cx - bw / 2, y, bw, bh);
    });
    for (var l = 0; l < 5; l++) {
      var lx = cx - w * .62 + w * 1.24 * (l + .5) / 5, ly = shaftTop - capH * .52;
      g.fillStyle = radial(g, lx - 2, ly - 6, 1, w * .2, [[0, '#fffaf0'], [.7, '#e5d7bf'], [1, 'rgba(170,140,100,.8)']]);
      g.beginPath(); g.moveTo(lx - w * .11, ly + capH * .3); g.quadraticCurveTo(lx - w * .13, ly - capH * .05, lx, ly - capH * .12); g.quadraticCurveTo(lx + w * .13, ly - capH * .05, lx + w * .11, ly + capH * .3); g.closePath(); g.fill();
    }
    y = shaftBot;
    [[.18, 1.2, '#f0e6d6'], [.22, 1.42, '#e5d8c2'], [.6, 1.62, '#ece2d1']].forEach(function (b) {
      var bh = baseH * b[0], bw = w * b[1];
      g.fillStyle = vgrad(g, y, y + bh, [[0, '#fcf7ee'], [.5, b[2]], [1, '#c0aa8e']]);
      g.fillRect(cx - bw / 2, y, bw, bh);
      y += bh;
    });
    g.restore();
  }
  function jali(g, x0, y0, x1, y1, cell) {
    g.fillStyle = 'rgba(214,196,170,.5)'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (var row = 0, y = y0 + cell / 2; y < y1 + cell; y += cell * .87, row++) {
      for (var x = x0 + (row % 2 ? cell / 2 : 0); x < x1 + cell; x += cell) {
        g.save(); g.translate(x, y);
        g.fillStyle = 'rgba(160,132,98,.3)';
        g.beginPath();
        for (var k = 0; k < 16; k++) { var a = k * TAU / 16, r = k % 2 ? cell * .16 : cell * .3; if (k) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,251,242,.65)'; g.lineWidth = 2; g.stroke();
        g.strokeStyle = 'rgba(150,122,88,.3)'; g.lineWidth = 2;
        g.beginPath(); g.arc(0, 0, cell * .46, 0, TAU); g.stroke();
        g.restore();
      }
    }
  }
  function leafyVine(g, P, rnd, density, sizes) {
    vine(g, P, 5, 'rgba(112,100,70,.7)');
    for (var i = 1; i < P.length - 1; i++) {
      if (rnd() > density) continue;
      var p = P[i], q = P[i + 1], ang = Math.atan2(q[1] - p[1], q[0] - p[0]), s = rnd() < .5 ? 1 : -1;
      wcLeaf(g, p[0], p[1], sizes[0] + rnd() * sizes[1], ang + s * (.9 + rnd() * .6), GREENS[Math.floor(rnd() * GREENS.length)], rnd);
    }
  }
  function climbingRoses(g, seed) {
    var rnd = RNG(seed);
    var left = curvePts([[70, 1760], [30, 1450], [130, 1220], [120, 1000], [112, 830], [160, 640], [250, 480], [330, 370], [430, 285], [540, 245]], 40);
    var left2 = curvePts([[40, 1300], [90, 1100], [40, 900], [80, 700], [150, 560], [200, 470], [250, 390], [300, 330]], 30);
    var right = curvePts([[1080, 150], [990, 200], [910, 290], [870, 420], [835, 540], [905, 650], [965, 780]], 34);
    var right2 = curvePts([[1080, 260], [1020, 360], [1000, 480], [1040, 600], [1000, 720], [1030, 860], [1000, 1000]], 30);
    [left2, right2, left, right].forEach(function (P) { leafyVine(g, P, rnd, .95, [26, 24]); leafyVine(g, P, rnd, .7, [20, 18]); });
    // hanging tendrils into the opening on the right
    for (var t = 0; t < 6; t++) {
      var x = 840 + t * 20 + rnd() * 10, y = 300 + t * 38;
      var hang = curvePts([[x, y], [x - 10, y + 60], [x + 12, y + 120], [x - 6 + rnd() * 10, y + 170 + rnd() * 90]], 16);
      vine(g, hang, 2.2, 'rgba(112,100,70,.5)');
      for (var j = 2; j < hang.length; j += 2) wcLeaf(g, hang[j][0], hang[j][1], 14 + rnd() * 12, (j % 4 ? .5 : 2.6) + rnd() * .5, GREENS[j % GREENS.length], rnd);
    }
    var B = [
      [60, 1640, 32, 'cream'], [100, 1460, 36, 'white'], [55, 1330, 26, 'blush'], [125, 1180, 32, 'cream'], [80, 1040, 26, 'white'],
      [140, 900, 34, 'blush'], [110, 760, 24, 'white'], [175, 660, 30, 'cream'], [240, 545, 32, 'white'], [205, 470, 22, 'blush'],
      [300, 445, 26, 'blush'], [350, 362, 30, 'cream'], [420, 300, 24, 'white'], [480, 268, 22, 'blush'],
      [1045, 170, 32, 'cream'], [985, 215, 28, 'white'], [925, 290, 32, 'blush'], [1025, 330, 26, 'cream'], [880, 400, 26, 'cream'],
      [1005, 470, 30, 'white'], [850, 515, 30, 'white'], [905, 630, 24, 'blush'], [1035, 640, 28, 'cream'], [960, 760, 28, 'cream'],
      [1015, 880, 24, 'white']
    ];
    B.forEach(function (b, i) {
      if (rnd() < .6) F.bud(g, b[0] + (rnd() - .5) * 70, b[1] + (rnd() - .5) * 70, b[2] * .42, PAL[b[3]], rnd, (rnd() - .5) * 2);
      F.rose(g, b[0], b[1], b[2], PAL[b[3]], rnd, { squash: .78 + rnd() * .15, light: -2.0, cs: .12, shadowK: .55, shadowCol: SHADOW[b[3]] });
      if (i % 2) smallFlowers(g, b[0] + (rnd() - .5) * 80, b[1] + (rnd() - .5) * 80, 32, 3, rnd);
    });
  }
  function heroArch(g) {
    var ext = archCurve(A.x0 - 96, A.x1 + 96, A.ys, A.ya - 96, 120);
    g.save();
    g.beginPath(); g.rect(0, A.top - 10, W, H - A.top + 10);
    openingPath(g, true); g.clip('evenodd');
    g.fillStyle = vgrad(g, 0, H, [[0, '#f0e5d3'], [.4, '#f4eadb'], [1, '#e8dac5']]);
    g.fillRect(0, 0, W, H);
    blooms(g, 0, 0, W, H, 21, ['#e4d3ba', '#faf3e8', '#dfcdb3'], .45, 90);
    // spandrel lattice (outside the arch, below the cornice)
    g.save();
    g.beginPath(); g.rect(34, A.top + 112, W - 68, A.ys - A.top - 150);
    strokeCurve(g, ext, 0, 0, true); g.lineTo(A.x1 + 96, A.ys - 38); g.lineTo(A.x0 - 96, A.ys - 38); g.closePath();
    g.clip('evenodd');
    jali(g, 34, A.top + 112, W - 34, A.ys - 38, 48);
    g.restore();
    // mouldings following the arch
    [[96, 18, '#ebdfca'], [70, 12, '#f8f1e5'], [44, 10, '#e2d3bb']].forEach(function (m) {
      var P = archCurve(A.x0 - m[0], A.x1 + m[0], A.ys + 6, A.ya - m[0], 120);
      g.save(); g.lineJoin = 'round';
      g.strokeStyle = 'rgba(140,112,80,.4)'; g.lineWidth = m[1] + 5; g.filter = 'blur(2px)';
      strokeCurve(g, P, 2, 4); g.stroke();
      g.filter = 'none'; g.strokeStyle = m[2]; g.lineWidth = m[1];
      strokeCurve(g, P); g.stroke();
      g.strokeStyle = 'rgba(255,252,246,.8)'; g.lineWidth = 2;
      strokeCurve(g, P, -1, -m[1] / 2 + 1); g.stroke();
      g.restore();
    });
    // cornice along the top
    [[A.top, 18, '#dbc9ae'], [A.top + 18, 10, '#fcf6ec'], [A.top + 28, 34, '#ede1ce'], [A.top + 62, 8, '#ccb89b'], [A.top + 70, 14, '#f7efe3']].forEach(function (b) {
      g.fillStyle = vgrad(g, b[0], b[0] + b[1], [[0, '#fffaf2'], [.5, b[2]], [1, '#bca78b']]);
      g.fillRect(0, b[0], W, b[1]);
    });
    for (var x = 12; x < W; x += 30) { g.fillStyle = 'rgba(150,124,92,.32)'; g.fillRect(x, A.top + 34, 14, 20); g.fillStyle = 'rgba(255,250,240,.55)'; g.fillRect(x, A.top + 34, 3, 20); }
    // carved recess panels on the jambs
    [[22, A.x0 - 52], [A.x1 + 52, W - 22]].forEach(function (r) {
      g.fillStyle = 'rgba(165,138,104,.16)'; g.fillRect(r[0], A.ys + 120, r[1] - r[0], 1500);
      g.strokeStyle = 'rgba(255,250,242,.6)'; g.lineWidth = 3; g.strokeRect(r[0] + 6, A.ys + 126, r[1] - r[0] - 12, 1488);
      g.strokeStyle = 'rgba(140,112,80,.32)'; g.lineWidth = 2; g.strokeRect(r[0] + 2, A.ys + 122, r[1] - r[0] - 4, 1496);
    });
    g.restore();
    // the arch's depth (soffit) just inside the opening, and the shade it casts
    g.save();
    g.beginPath(); g.rect(0, 0, W, H); openingPath(g, true); g.clip('evenodd');
    openingPath(g); g.lineJoin = 'round';
    g.strokeStyle = 'rgba(178,152,118,.5)'; g.lineWidth = 34; g.filter = 'blur(6px)'; g.stroke();
    g.strokeStyle = 'rgba(255,251,242,.95)'; g.lineWidth = 5; g.filter = 'blur(1px)'; g.stroke();
    g.restore();
    g.save(); openingPath(g); g.clip();
    openingPath(g); g.strokeStyle = 'rgba(120,96,70,.2)'; g.lineWidth = 44; g.filter = 'blur(16px)'; g.stroke();
    g.restore();
    stoneColumn(g, 126, A.ys - 20, 1800, 76, 1);
    stoneColumn(g, 954, A.ys - 20, 1800, 76, -1);
    climbingRoses(g, 33);
    granulate(g, 0, 0, W, H, 34, .045);
  }

  /* ================================================================ SWANS */
  function swanShape(S) {
    return {
      body: function (g) {
        g.beginPath(); g.moveTo(S * .1, 0);
        g.bezierCurveTo(S * .27, -S * .1, S * .27, -S * .36, S * .05, -S * .47);
        g.bezierCurveTo(-S * .03, -S * .51, -S * .1, -S * .53, -S * .18, -S * .53);
        g.bezierCurveTo(-S * .52, -S * .57, -S * .9, -S * .63, -S * 1.2, -S * .7);
        g.bezierCurveTo(-S * 1.38, -S * .74, -S * 1.52, -S * .76, -S * 1.62, -S * .68);
        g.bezierCurveTo(-S * 1.58, -S * .42, -S * 1.42, -S * .16, -S * 1.22, -S * .04);
        g.quadraticCurveTo(-S * .55, S * .06, S * .1, 0); g.closePath();
      },
      wing: function (g) {
        g.beginPath(); g.moveTo(-S * .12, -S * .45);
        g.bezierCurveTo(-S * .26, -S * .86, -S * .86, -S * 1.1, -S * 1.34, -S * 1.0);
        g.bezierCurveTo(-S * 1.55, -S * .96, -S * 1.72, -S * .84, -S * 1.7, -S * .7);
        g.bezierCurveTo(-S * 1.42, -S * .62, -S * 1.12, -S * .42, -S * .82, -S * .33);
        g.bezierCurveTo(-S * .52, -S * .25, -S * .24, -S * .3, -S * .12, -S * .45); g.closePath();
      },
      neck: curvePts([[S * .0, -S * .42], [-S * .04, -S * .96], [-S * .84, -S * 1.24], [-S * .68, -S * 1.84],
                      [-S * .56, -S * 2.28], [S * .02, -S * 2.36], [S * .14, -S * 2.0]], 30)
    };
  }
  function swan(g, x, y, S, dir) {
    var sh = swanShape(S), white = '#fdfbf6', shade = 'rgba(146,140,132,';
    g.save(); g.translate(x, y); g.scale(dir, 1);
    // body
    g.save(); g.shadowColor = 'rgba(120,104,84,.3)'; g.shadowBlur = S * .12; g.shadowOffsetY = S * .03;
    g.fillStyle = white; sh.body(g); g.fill(); g.restore();
    g.save(); sh.body(g); g.clip();
    g.fillStyle = vgrad(g, -S * .8, S * .05, [[0, 'rgba(255,255,255,0)'], [.5, shade + '0)'], [1, shade + '.5)']]);
    g.fillRect(-S * 2, -S * 1.2, S * 2.5, S * 1.3);
    g.fillStyle = radial(g, S * .05, -S * .3, S * .02, S * .4, [[0, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]);
    g.fillRect(-S * 2, -S * 1.2, S * 2.5, S * 1.3);
    g.restore();
    // raised wing with layered feathers
    g.save(); g.shadowColor = 'rgba(120,104,84,.28)'; g.shadowBlur = S * .1; g.shadowOffsetY = S * .05;
    g.fillStyle = '#fcf9f3'; sh.wing(g); g.fill(); g.restore();
    g.save(); sh.wing(g); g.clip();
    for (var r = 0; r < 5; r++) {
      for (var k = 0; k < 8; k++) {
        var t = k / 7, fx = lerp(-S * .35, -S * 1.55, t) - r * S * .03, fy = lerp(-S * .5, -S * .78, t) - r * S * .1 + Math.sin(t * Math.PI) * S * .06;
        g.strokeStyle = shade + (.16 + r * .04) + ')'; g.lineWidth = S * .016;
        g.beginPath(); g.ellipse(fx, fy, S * .2, S * .07, -.25 - t * .35, .15, Math.PI - .25); g.stroke();
      }
    }
    g.fillStyle = vgrad(g, -S * 1.1, -S * .3, [[0, 'rgba(255,255,255,.6)'], [.5, 'rgba(255,255,255,0)'], [1, shade + '.32)']]);
    g.fillRect(-S * 2, -S * 1.2, S * 2.5, S);
    g.restore();
    // neck
    var np = tube(sh.neck, S * .23, S * .12);
    g.save(); g.shadowColor = 'rgba(120,104,84,.28)'; g.shadowBlur = S * .08; g.shadowOffsetX = S * .02;
    g.fillStyle = white; poly(g, np); g.fill(); g.restore();
    g.save(); poly(g, np); g.clip();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = shade + '.32)'; g.lineWidth = S * .09; g.filter = 'blur(' + (S * .03).toFixed(1) + 'px)';
    strokeCurve(g, sh.neck, S * .07, S * .02); g.stroke();
    g.restore();
    // head and beak
    var hp = sh.neck[sh.neck.length - 1], hq = sh.neck[sh.neck.length - 4], ang = Math.atan2(hp[1] - hq[1], hp[0] - hq[0]);
    g.save(); g.translate(hp[0], hp[1]); g.rotate(ang);
    g.fillStyle = white; g.beginPath(); g.ellipse(-S * .02, 0, S * .13, S * .088, 0, 0, TAU); g.fill();
    g.fillStyle = shade + '.28)'; g.beginPath(); g.ellipse(-S * .02, S * .03, S * .12, S * .05, 0, 0, TAU); g.fill();
    g.fillStyle = '#2b2523'; g.beginPath(); g.moveTo(S * .05, -S * .06); g.quadraticCurveTo(S * .13, -S * .05, S * .14, 0); g.lineTo(S * .06, S * .05); g.closePath(); g.fill();
    g.fillStyle = hgrad(g, S * .1, S * .32, [[0, '#d6612a'], [1, '#ef9a5c']]);
    g.beginPath(); g.moveTo(S * .1, -S * .045); g.quadraticCurveTo(S * .26, -S * .035, S * .33, S * .01); g.quadraticCurveTo(S * .24, S * .05, S * .1, S * .045); g.closePath(); g.fill();
    g.fillStyle = '#1e1816'; g.beginPath(); g.arc(S * .02, -S * .015, S * .018, 0, TAU); g.fill();
    g.restore();
    g.save(); g.strokeStyle = 'rgba(150,132,110,.4)'; g.lineWidth = S * .012;
    sh.body(g); g.stroke(); sh.wing(g); g.stroke(); poly(g, np); g.stroke();
    g.restore();
    g.restore();
  }
  var SW = { S: 128, w: 620, h: 600, wl: 330 };
  function heroSwans(g, w, h) {
    var S = SW.S, cx = w / 2, wl = SW.wl;
    var c = canvas(w, wl + 12), cg = c.getContext('2d');
    swan(cg, cx - S * .3, wl, S, 1);
    swan(cg, cx + S * .3, wl, S, -1);
    for (var y = 0; y < h - wl; y++) {
      var src = wl - y * 1.04;
      if (src < 0) break;
      var dx = Math.sin(y * .22) * 3.5 * Math.min(1, y / 40) + Math.sin(y * .07) * 2;
      g.globalAlpha = .4 * Math.pow(1 - y / (h - wl), 1.5);
      g.drawImage(c, 0, src, w, 1, dx, wl + y, w, 1);
    }
    g.globalAlpha = 1;
    g.save(); g.lineCap = 'round';
    [[cx - S * .85, 1.9], [cx + S * .85, 1.9], [cx, 3.4]].forEach(function (r) {
      for (var k = 0; k < 3; k++) {
        g.strokeStyle = k % 2 ? 'rgba(160,140,112,.2)' : 'rgba(255,252,246,.7)'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(r[0], wl + 6 + k * 9, S * r[1] * (1 + k * .18) / 1.6, S * .05 * (1 + k * .4), 0, .1, Math.PI - .1); g.stroke();
      }
    });
    g.restore();
    g.drawImage(c, 0, 0);
  }

  /* ================================================================ ROSE CORNERS */
  function bouquet(g, items, seed) {
    var rnd = RNG(seed);
    items.forEach(function (it) {
      var k = it[0];
      if (k === 'leaf') wcLeaf(g, it[1], it[2], it[3], it[4], it[5] || GREENS[Math.floor(rnd() * GREENS.length)], rnd);
      else if (k === 'rose') F.rose(g, it[1], it[2], it[3], PAL[it[4]], rnd, { squash: it[5] || (.74 + rnd() * .18), light: -2.1, open: !!it[6], cs: .14, shadowK: it[4] === 'wine' ? .7 : .5, shadowCol: SHADOW[it[4]] });
      else if (k === 'bud') F.bud(g, it[1], it[2], it[3], PAL[it[4]], rnd, it[5] || 0);
      else if (k === 'fl') smallFlowers(g, it[1], it[2], it[3], it[4], rnd);
      else if (k === 'gyp') F.gyp(g, it[1], it[2], it[3], it[4] || 0, rnd, 14);
      else if (k === 'petal') F.loosePetal(g, it[1], it[2], it[3], it[4] || 0, PAL[it[5]], rnd);
      else if (k === 'stem') vine(g, curvePts([[it[1], it[2]], [it[1] + (it[3] - it[1]) * .3, it[2] - 30], [it[3], it[4] + 30], [it[3], it[4]]], 12), 3, 'rgba(100,104,70,.7)');
    });
  }
  function fan(out, x, y, n, L, a0, a1, rnd, dark) {
    for (var i = 0; i < n; i++) out.push(['leaf', x + (rnd() - .5) * 40, y + (rnd() - .5) * 40, L * (.75 + rnd() * .5), lerp(a0, a1, i / Math.max(1, n - 1)) + (rnd() - .5) * .3, dark ? ['#5f6e4a', '#6b7a55', '#74835d'][i % 3] : null]);
  }
  // roses: [x, y, R, palette, squash, open]; drawn top to bottom so the lower (nearer) ones overlap
  function corner(g, w, h, roses, leaves, extras, seed) {
    var rnd = RNG(seed), it = [];
    leaves.forEach(function (f) { fan(it, f[0], f[1], f[2], f[3], f[4], f[5], rnd, f[6]); });
    extras.forEach(function (e) { it.push(e); });
    roses.slice().sort(function (a, b) { return a[1] - b[1]; }).forEach(function (r) {
      // a couple of leaves tucked under each bloom
      fan(it, r[0], r[1] + r[2] * .3, 2, r[2] * 1.05, -2.6 + rnd(), -.6 + rnd(), rnd, true);
      it.push(['rose', r[0], r[1], r[2], r[3], r[4], r[5]]);
    });
    bouquet(g, it, seed + 1);
  }
  function rosesLeft(g, w, h) {
    corner(g, w, h,
      [[60, 400, 52, 'cream'], [175, 455, 44, 'blush'], [40, 530, 62, 'wine'], [250, 560, 50, 'pink'],
       [140, 600, 70, 'dusty'], [20, 700, 80, 'pink'], [330, 690, 58, 'cream'], [205, 735, 84, 'wine', .82],
       [80, 880, 116, 'pink', .84, 1], [330, 870, 82, 'dusty'], [430, 960, 60, 'wine'], [220, 990, 70, 'cream'], [10, 1000, 66, 'cream']],
      [[40, 380, 7, 100, -2.6, -.9], [240, 420, 6, 90, -2.2, -.4], [350, 640, 7, 95, -1.6, .2], [420, 850, 6, 90, -1.2, .1],
       [470, 990, 5, 80, -.9, 0], [130, 520, 6, 100, -2.4, -.2, 1], [300, 780, 6, 100, -1.8, .2, 1]],
      [['gyp', 320, 470, 200, -.4], ['gyp', 60, 330, 170, .3], ['gyp', 400, 720, 150, .4],
       ['stem', 250, 420, 300, 300], ['bud', 300, 300, 24, 'pink', -.3], ['stem', 120, 380, 120, 250], ['bud', 120, 250, 20, 'wine', .1],
       ['fl', 280, 640, 80, 6], ['fl', 430, 900, 60, 5], ['fl', 90, 760, 60, 4], ['fl', 380, 980, 50, 4],
       ['petal', 500, 1040, 16, .5, 'pink'], ['petal', 540, 1000, 12, 1.4, 'wine']],
      51);
  }
  function rosesRight(g, w, h) {
    corner(g, w, h,
      [[560, 380, 56, 'pink'], [440, 450, 46, 'cream'], [590, 500, 66, 'cream'], [350, 540, 50, 'wine'],
       [480, 590, 78, 'wine', .82], [600, 680, 74, 'dusty'], [300, 690, 62, 'pink'], [430, 760, 92, 'pink', .84, 1],
       [570, 870, 104, 'wine', .84, 1], [290, 880, 76, 'cream'], [185, 965, 58, 'wine'], [420, 980, 72, 'dusty'], [620, 1000, 64, 'cream']],
      [[580, 350, 7, 100, -2.2, -.6], [380, 420, 6, 90, -2.8, -1.4], [270, 640, 7, 95, -3.3, -2.0], [200, 850, 6, 90, -3.3, -2.2],
       [150, 990, 5, 80, -3.2, -2.4], [500, 520, 6, 100, -2.9, -.8, 1], [330, 790, 6, 100, -3.3, -1.4, 1]],
      [['gyp', 300, 480, 200, .4], ['gyp', 560, 320, 170, -.3], ['gyp', 220, 720, 150, -.4],
       ['stem', 380, 420, 330, 290], ['bud', 330, 290, 24, 'wine', .3], ['stem', 520, 360, 500, 240], ['bud', 500, 240, 20, 'pink', -.1],
       ['fl', 340, 640, 80, 6], ['fl', 190, 900, 60, 5], ['fl', 540, 760, 60, 4], ['fl', 240, 980, 50, 4],
       ['petal', 120, 1040, 15, -.4, 'wine'], ['petal', 80, 1000, 12, 2.4, 'pink']],
      61);
  }

  /* ================================================================ TIMELINE ROSE */
  function tlRose(g, w, h) {
    var deep = { core: '#170205', dark: '#3a0711', mid: '#661020', light: '#8f2235', rim: '#bf5363' };
    F.rose(g, w / 2, h / 2, w * .36, deep, RNG(91), { squash: .86, light: -2.2, open: true, rot: .4, tilt: .1, cs: .2 });
  }

  /* ================================================================ VENUE: the marquee in watercolour */
  function venue(g, w, h) {
    var rnd = RNG(101), ground = h - 150, cx = w / 2;
    g.fillStyle = vgrad(g, 0, ground, [[0, 'rgba(244,226,212,0)'], [.45, 'rgba(244,228,214,.55)'], [1, 'rgba(240,226,206,.9)']]);
    g.fillRect(0, 0, w, ground);
    foliage(g, 150, ground - 220, 320, 220, 102, '#a7a889', { dab: 7, opacity: .85 });
    foliage(g, 930, ground - 230, 340, 230, 103, '#a3a586', { dab: 7, opacity: .85 });
    var bx0 = 130, bx1 = w - 130, top = ground - 320;
    g.save(); g.shadowColor = 'rgba(120,96,70,.28)'; g.shadowBlur = 20; g.shadowOffsetY = 8;
    g.fillStyle = vgrad(g, top, ground, [[0, '#fbf4e8'], [1, '#e9dbc5']]); g.fillRect(bx0, top, bx1 - bx0, ground - top);
    g.restore();
    var px0 = cx - 150, px1 = cx + 150, ptop = top - 90;
    g.fillStyle = vgrad(g, ptop, ground, [[0, '#fff8ee'], [1, '#ebddc7']]);
    g.fillRect(px0, ptop, px1 - px0, ground - ptop);
    g.fillStyle = radial(g, cx - 40, ptop - 120, 10, 170, [[0, '#fffaf2'], [.7, '#efe2cd'], [1, '#d6c2a4']]);
    g.beginPath(); g.moveTo(cx - 120, ptop); g.bezierCurveTo(cx - 132, ptop - 120, cx - 40, ptop - 176, cx, ptop - 200); g.bezierCurveTo(cx + 40, ptop - 176, cx + 132, ptop - 120, cx + 120, ptop); g.closePath(); g.fill();
    g.fillStyle = '#c9a463'; g.fillRect(cx - 3, ptop - 250, 6, 52); g.beginPath(); g.arc(cx, ptop - 252, 9, 0, TAU); g.fill();
    [bx0 + 40, bx1 - 40, px0 - 10, px1 + 10].forEach(function (x, i) {
      var y = i < 2 ? top : ptop, s = i < 2 ? 34 : 26;
      g.fillStyle = '#f3e8d6'; g.fillRect(x - s, y - s * 1.3, s * 2, s * 1.3);
      g.fillStyle = radial(g, x - s * .3, y - s * 2, 2, s * 1.4, [[0, '#fffaf2'], [1, '#d5c1a2']]);
      g.beginPath(); g.ellipse(x, y - s * 1.3, s * 1.05, s * 1.1, 0, Math.PI, TAU); g.fill();
      g.fillStyle = '#c9a463'; g.fillRect(x - 2, y - s * 2.75, 4, s * .5);
    });
    for (var x = bx0; x < bx1; x += 26) { g.fillStyle = '#efe3cf'; g.fillRect(x + 4, top - 16, 16, 16); }
    function archWin(x, y, ww, hh) {
      g.beginPath(); g.moveTo(x - ww / 2, y + hh); g.lineTo(x - ww / 2, y + ww / 2);
      g.quadraticCurveTo(x - ww / 2, y, x, y - ww * .25); g.quadraticCurveTo(x + ww / 2, y, x + ww / 2, y + ww / 2); g.lineTo(x + ww / 2, y + hh); g.closePath();
      g.fillStyle = radial(g, x, y + hh * .6, 2, hh, [[0, '#fff1c9'], [.6, '#f3c77d'], [1, '#c98f4f']]); g.fill();
      g.strokeStyle = 'rgba(150,120,86,.6)'; g.lineWidth = 3; g.stroke();
    }
    for (var i = 0; i < 3; i++) { archWin(bx0 + 70 + i * 72, top + 80, 44, 160); archWin(bx1 - 70 - i * 72, top + 80, 44, 160); }
    archWin(cx, ptop + 90, 150, ground - ptop - 90);
    g.strokeStyle = 'rgba(201,164,99,.9)'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(cx - 92, ground); g.lineTo(cx - 92, ptop + 160); g.quadraticCurveTo(cx - 92, ptop + 60, cx, ptop + 40); g.quadraticCurveTo(cx + 92, ptop + 60, cx + 92, ptop + 160); g.lineTo(cx + 92, ground); g.stroke();
    for (var s2 = 0; s2 < 2; s2++) {
      var y0 = (s2 ? ptop : top) - 4, xA = s2 ? px0 : bx0, xB = s2 ? px1 : bx1;
      for (var k = 0; k < 4; k++) {
        var x0 = lerp(xA, xB, k / 4), x1 = lerp(xA, xB, (k + 1) / 4);
        for (var t = 0; t <= 1.001; t += .08) {
          var lx = lerp(x0, x1, t), ly = y0 + 24 * Math.sin(Math.PI * t);
          F.glow(g, lx, ly, 14, '#ffd27a', .55);
          g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(lx, ly, 2.6, 0, TAU); g.fill();
        }
      }
    }
    g.save();
    g.shadowColor = 'rgba(120,96,70,.3)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    g.fillStyle = vgrad(g, ptop - 6, ptop + 44, [[0, '#fffaf1'], [1, '#efe2cc']]); g.fillRect(cx - 205, ptop - 4, 410, 44);
    g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(201,164,99,.95)'; g.lineWidth = 3; g.strokeRect(cx - 199, ptop + 2, 398, 32);
    g.fillStyle = '#7b2a33'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '600 25px "Cinzel", serif';
    try { g.letterSpacing = '4px'; } catch (e) { /* older canvas */ }
    g.fillText('SULTANAT MARQUEE', cx, ptop + 18);
    g.restore();
    // Mughal-garden cypresses: tall flame-shaped crowns of leaf dabs
    function cypress(x, y, hgt, wid, seed) {
      var r = RNG(seed), c = canvas(Math.ceil(wid * 2), Math.ceil(hgt + 20)), cg = c.getContext('2d');
      var base = hex('#7f8c63'), dark = mixc(base, [44, 54, 34], .55), lite = mixc(base, [238, 236, 200], .5);
      var ox = c.width / 2;
      for (var pass = 0; pass < 3; pass++) {
        for (var i = 0; i < hgt * 3.2; i++) {
          var t = r(), yy = hgt - t * hgt, half = wid * .5 * Math.pow(Math.sin(Math.min(1, t * 1.15) * Math.PI * .5 + .02), .7) * (1 - Math.pow(t, 2.2));
          var dx = (r() * 2 - 1) * half, side = dx / (half + 1);
          var which = side < -.25 ? 2 : side < .35 ? 1 : 0;
          if (which !== pass) continue;
          var col = pass === 0 ? mixc(base, dark, .5 + r() * .3) : pass === 1 ? mixc(base, dark, r() * .3) : mixc(base, lite, .3 + r() * .3);
          cg.fillStyle = rgba(col, .55 + r() * .3);
          cg.beginPath(); cg.ellipse(ox + dx, yy + 10, 4 + r() * 5, 7 + r() * 6, (r() - .5) * .8, 0, TAU); cg.fill();
        }
      }
      g.save(); g.filter = 'blur(.7px)'; g.drawImage(c, x - ox, y - hgt - 10); g.restore();
    }
    cypress(70, ground + 10, 440, 96, 111); cypress(190, ground + 16, 360, 84, 112);
    cypress(w - 70, ground + 10, 450, 96, 113); cypress(w - 190, ground + 16, 350, 84, 114);
    foliage(g, 300, ground - 30, 200, 90, 115, '#8f9c74', { dab: 7, clusters: 10 });
    foliage(g, w - 300, ground - 30, 200, 90, 116, '#8c9a72', { dab: 7, clusters: 10 });
    g.fillStyle = vgrad(g, ground - 6, h, [[0, '#b9b893'], [.4, '#a5a984'], [1, 'rgba(160,166,128,0)']]);
    g.fillRect(0, ground - 6, w, h - ground + 6);
    for (var b = 0; b < 60; b++) {
      (function (b) {
        var bx = rnd() * w, by = ground + 6 + rnd() * 50, rx = 10 + rnd() * 18, ry = 6 + rnd() * 8;
        wash(g, function () { blob(g, bx, by, rx, ry, 200 + b, .3); }, ['#c9787e', '#e8b7b3', '#f4ece0', '#8e9a74'][b % 4], .6, 1.5, 0);
      })(b);
    }
    g.fillStyle = 'rgba(236,224,204,.9)';
    g.beginPath(); g.moveTo(cx - 80, ground); g.lineTo(cx + 80, ground); g.lineTo(cx + 190, h); g.lineTo(cx - 190, h); g.closePath(); g.fill();
    blooms(g, 0, 0, w, h, 104, ['#e5d2b8', '#f9f1e4', '#d6c9ad'], .25, 80);
    granulate(g, 0, 0, w, h, 105, .05);
    g.save(); g.globalCompositeOperation = 'destination-out';
    g.fillStyle = vgrad(g, h - 90, h, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,1)']]); g.fillRect(0, h - 90, w, 90);
    g.fillStyle = hgrad(g, 0, 70, [[0, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, 70, h);
    g.fillStyle = hgrad(g, w - 70, w, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,1)']]); g.fillRect(w - 70, 0, 70, h);
    g.restore();
  }

  function L(fn) { return function (g, F_, w, h) { fn(g, w, h); }; }
  window.LAYERS = {
    heroback: { w: W, h: H, draw: L(heroBack) },
    heroarch: { w: W, h: H, draw: L(heroArch) },
    swans: { w: SW.w, h: SW.h, draw: L(heroSwans) },
    rosesl: { w: 620, h: 1060, draw: L(rosesLeft) },
    rosesr: { w: 620, h: 1060, draw: L(rosesRight) },
    tlrose: { w: 180, h: 180, draw: L(tlRose) },
    venue: { w: 1080, h: 820, draw: L(venue) }
  };
})();
