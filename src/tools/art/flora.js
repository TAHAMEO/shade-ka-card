/* Procedural flowers, chandelier, lanterns and ribbons drawn on a 2D canvas.
   Runs in the browser (see render.js). All artwork is original and seeded. */
(function (G) {
  'use strict';
  var TAU = Math.PI * 2;

  function RNG(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hex(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : a) + ')'; }
  function mixc(a, b, t) { return [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))]; }

  /* ------------------------------------------------------------------ palettes */
  var PAL = {
    white: { core: '#8f7a5e', dark: '#c9b79c', mid: '#ece2d2', light: '#fbf7f0', rim: '#ffffff' },
    cream: { core: '#93714f', dark: '#cfb08c', mid: '#efdcc2', light: '#fbf1e2', rim: '#fffaf2' },
    blush: { core: '#8d5f55', dark: '#d3a79a', mid: '#f1d9cf', light: '#fcefe9', rim: '#fff8f5' },
    wine: { core: '#1c0206', dark: '#3c0610', mid: '#741224', light: '#a12a3e', rim: '#d0697a' },
    wineL: { core: '#24030a', dark: '#4f0a17', mid: '#8a1c30', light: '#b63c51', rim: '#e08292' }
  };

  /* ------------------------------------------------------------------ rose (3/4 view) */
  function petalPath(g, a, rb, rt, hw, wob, notch) {
    // a petal from the centre out to radius rt, half-angular width hw
    var n = 18, i, t, ang, r;
    g.beginPath();
    g.moveTo(Math.cos(a) * rb, Math.sin(a) * rb);
    g.quadraticCurveTo(Math.cos(a - hw * 1.05) * rt * .55, Math.sin(a - hw * 1.05) * rt * .55, Math.cos(a - hw) * rt * .86, Math.sin(a - hw) * rt * .86);
    for (i = 0; i <= n; i++) {
      t = i / n; ang = a - hw + 2 * hw * t;
      r = rt * (.86 + .14 * Math.sin(t * Math.PI)) * (1 + wob * Math.sin(t * 9.4 + a * 3)) * (1 - notch * Math.exp(-Math.pow((t - .5) / .06, 2)));
      g.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    g.quadraticCurveTo(Math.cos(a + hw * 1.05) * rt * .55, Math.sin(a + hw * 1.05) * rt * .55, Math.cos(a) * rb, Math.sin(a) * rb);
    g.closePath();
  }
  function rimPath(g, a, rt, hw, wob, notch) {
    var n = 18, i, t, ang, r;
    g.beginPath();
    for (i = 0; i <= n; i++) {
      t = i / n; ang = a - hw * .92 + 2 * hw * .92 * t;
      r = rt * (.86 + .14 * Math.sin(t * Math.PI)) * (1 + wob * Math.sin(t * 9.4 + a * 3)) * (1 - notch * Math.exp(-Math.pow((t - .5) / .06, 2)));
      if (i) g.lineTo(Math.cos(ang) * r, Math.sin(ang) * r); else g.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
  }
  function rose(G0, x, y, R, pal, rnd, o) {
    o = o || {};
    var P = {}; Object.keys(pal).forEach(function (k) { P[k] = hex(pal[k]); });
    var rot = o.rot != null ? o.rot : rnd() * TAU;
    var squash = o.squash != null ? o.squash : .8, tilt = o.tilt != null ? o.tilt : (rnd() - .5) * .8;
    var lightA = o.light != null ? o.light : -2.3;            // light from the upper left
    // draw on its own canvas so the whole bloom can be shaded as one volume
    var N = Math.ceil(R * 2.8), c = document.createElement('canvas'); c.width = c.height = N;
    var g = c.getContext('2d');
    g.translate(N / 2, N / 2);
    g.save();
    g.rotate(tilt); g.scale(1, squash); g.rotate(-tilt);
    var rings = o.open ? [
      { n: 5, r: 1.0, w: 1.08, off: 0 }, { n: 5, r: .86, w: 1.0, off: .5 }, { n: 5, r: .72, w: .92, off: .15 },
      { n: 4, r: .58, w: .9, off: .65 }, { n: 4, r: .45, w: .86, off: .2 }, { n: 3, r: .33, w: .9, off: .5 }
    ] : [
      { n: 5, r: 1.0, w: 1.05, off: 0 }, { n: 5, r: .83, w: .98, off: .5 }, { n: 4, r: .66, w: .95, off: .2 },
      { n: 4, r: .5, w: .9, off: .7 }, { n: 3, r: .37, w: .95, off: .3 }
    ];
    rings.forEach(function (ring, ri) {
      var depth = ri / (rings.length - 1);
      for (var i = 0; i < ring.n; i++) {
        var a = rot + (i + ring.off + (rnd() - .5) * .3) * TAU / ring.n;
        var rt = ring.r * R * (.93 + rnd() * .12), hw = ring.w * Math.PI / ring.n * 1.2;
        var wob = .012 + rnd() * .012, notch = rnd() < .5 ? .04 + rnd() * .05 : 0;
        var lit = .5 + .5 * Math.cos(a - lightA);
        // body + soft cast shadow onto the petals below
        g.save();
        g.shadowColor = 'rgba(' + (o.shadowCol || '30,4,6') + ',' + ((.36 - depth * .08) * (o.shadowK != null ? o.shadowK : 1)) + ')';
        g.shadowBlur = R * (.18 - depth * .08);
        g.shadowOffsetX = R * .02; g.shadowOffsetY = R * .055;
        var gr = g.createRadialGradient(0, 0, R * .03, 0, 0, rt * 1.02);
        gr.addColorStop(0, rgba(P.core));
        gr.addColorStop(.3, rgba(mixc(P.dark, P.mid, .2 + depth * .35)));
        gr.addColorStop(.72, rgba(mixc(P.mid, P.light, .25 + lit * .6)));
        gr.addColorStop(1, rgba(mixc(P.light, P.rim, lit * .8)));
        g.fillStyle = gr;
        petalPath(g, a, R * .05, rt, hw, wob, notch);
        g.fill();
        g.restore();
        g.save();
        petalPath(g, a, R * .05, rt, hw, wob, notch); g.clip();
        // cupping: the sides of each petal turn away from the light
        var ax = Math.cos(a + Math.PI / 2), ay = Math.sin(a + Math.PI / 2), m = rt * Math.sin(hw) * .95;
        var cg = g.createLinearGradient(-ax * m, -ay * m, ax * m, ay * m);
        var sideL = Math.cos(a + Math.PI / 2 - lightA) > 0;
        cg.addColorStop(0, rgba(P.dark, sideL ? .05 : .32)); cg.addColorStop(.35, rgba(P.dark, 0)); cg.addColorStop(.65, rgba(P.dark, 0)); cg.addColorStop(1, rgba(P.dark, sideL ? .32 : .05));
        g.fillStyle = cg; g.fillRect(-R * 1.4, -R * 1.4, R * 2.8, R * 2.8);
        // rolled-back rim catching the light
        g.filter = 'blur(' + Math.max(.6, R * .018).toFixed(2) + 'px)';
        g.lineCap = 'round';
        rimPath(g, a, rt * .9, hw, wob, notch);
        g.strokeStyle = rgba(P.dark, .14); g.lineWidth = R * .06; g.stroke();
        rimPath(g, a, rt, hw, wob, notch);
        g.strokeStyle = rgba(P.rim, .25 + lit * .45); g.lineWidth = R * .075; g.stroke();
        g.filter = 'none';
        g.restore();
      }
    });
    // the tight bud in the centre: overlapping crescents spiralling in
    var cR = R * (o.open ? .26 : .3);
    for (var s = 0; s < 8; s++) {
      var t = s / 8, ang = rot + s * 2.05, rr = cR * (1 - t * .78);
      g.save();
      g.shadowColor = 'rgba(25,3,5,.45)'; g.shadowBlur = R * .06; g.shadowOffsetY = R * .02;
      var gg = g.createLinearGradient(Math.cos(ang) * -rr, Math.sin(ang) * -rr, Math.cos(ang) * rr, Math.sin(ang) * rr);
      gg.addColorStop(0, rgba(P.core)); gg.addColorStop(.45, rgba(P.dark)); gg.addColorStop(.8, rgba(P.mid)); gg.addColorStop(1, rgba(mixc(P.light, P.rim, .5)));
      g.fillStyle = gg;
      g.beginPath();
      g.arc(Math.cos(ang) * rr * .22, Math.sin(ang) * rr * .22, rr, ang - 1.8, ang + 1.5);
      g.quadraticCurveTo(Math.cos(ang) * rr * -.2, Math.sin(ang) * rr * -.2, Math.cos(ang - 1.8) * rr * .5, Math.sin(ang - 1.8) * rr * .5);
      g.fill();
      g.restore();
    }
    var cg2 = g.createRadialGradient(0, 0, 0, 0, 0, cR * .4);
    cg2.addColorStop(0, rgba(P.core, .9)); cg2.addColorStop(1, rgba(P.core, 0));
    g.fillStyle = cg2; g.beginPath(); g.arc(0, 0, cR * .4, 0, TAU); g.fill();
    g.restore();
    // whole-bloom volume: light upper left, shade lower right
    g.save();
    g.globalCompositeOperation = 'source-atop';
    var lx = Math.cos(lightA) * R * .7, ly = Math.sin(lightA) * R * .7;
    var vg = g.createRadialGradient(lx, ly, R * .1, 0, 0, R * 1.25);
    vg.addColorStop(0, 'rgba(255,255,255,.16)'); vg.addColorStop(.55, 'rgba(255,255,255,0)'); vg.addColorStop(1, rgba(P.core, .4));
    g.fillStyle = vg; g.fillRect(-N / 2, -N / 2, N, N);
    g.restore();
    // place it, with a soft contact shadow underneath
    G0.save();
    var csA = o.cs != null ? o.cs : .32;
    var sh = G0.createRadialGradient(x + R * .08, y + R * .14, R * .3, x + R * .08, y + R * .14, R * 1.08);
    sh.addColorStop(0, 'rgba(40,10,8,' + csA + ')'); sh.addColorStop(1, 'rgba(40,10,8,0)');
    G0.fillStyle = sh; G0.beginPath(); G0.ellipse(x + R * .08, y + R * .14, R * 1.08, R * .95, 0, 0, TAU); G0.fill();
    G0.drawImage(c, x - N / 2, y - N / 2);
    G0.restore();
  }

  /* ------------------------------------------------------------------ rosebud (side view) */
  function bud(g, x, y, R, pal, rnd, ang) {
    var P = {}; Object.keys(pal).forEach(function (k) { P[k] = hex(pal[k]); });
    g.save(); g.translate(x, y); g.rotate(ang || 0);
    g.shadowColor = 'rgba(30,5,5,.35)'; g.shadowBlur = R * .3; g.shadowOffsetY = R * .1;
    var gr = g.createLinearGradient(-R, 0, R, 0);
    gr.addColorStop(0, rgba(P.dark)); gr.addColorStop(.45, rgba(P.mid)); gr.addColorStop(.8, rgba(P.light)); gr.addColorStop(1, rgba(P.dark));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, R * .9);
    g.bezierCurveTo(-R * .95, R * .5, -R * .8, -R * .8, 0, -R);
    g.bezierCurveTo(R * .8, -R * .8, R * .95, R * .5, 0, R * .9); g.fill();
    g.shadowColor = 'transparent';
    g.strokeStyle = rgba(P.dark, .55); g.lineWidth = R * .06;
    g.beginPath(); g.moveTo(-R * .5, -R * .55); g.quadraticCurveTo(0, -R * .2, R * .45, -R * .7); g.stroke();
    g.strokeStyle = rgba(P.rim, .6); g.lineWidth = R * .05;
    g.beginPath(); g.moveTo(-R * .55, -R * .62); g.quadraticCurveTo(0, -R * .3, R * .42, -R * .78); g.stroke();
    // sepals
    g.fillStyle = '#4d5a3a';
    for (var i = -1; i <= 1; i++) {
      g.beginPath(); g.moveTo(0, R * .95); g.quadraticCurveTo(i * R * .6, R * .6, i * R * .55 + R * .05, R * .2); g.quadraticCurveTo(i * R * .25, R * .7, 0, R * .95); g.fill();
    }
    g.restore();
  }

  /* ------------------------------------------------------------------ hydrangea dome */
  function hydrangea(g, x, y, R, rnd, tint) {
    var base = hex(tint || '#f3ece0'), shade = hex('#b6a68e'), hi = hex('#ffffff');
    g.save(); g.translate(x, y);
    var sh = g.createRadialGradient(R * .1, R * .2, R * .3, R * .1, R * .2, R * 1.3);
    sh.addColorStop(0, 'rgba(40,20,10,.3)'); sh.addColorStop(1, 'rgba(40,20,10,0)');
    g.fillStyle = sh; g.beginPath(); g.arc(R * .1, R * .2, R * 1.3, 0, TAU); g.fill();
    var n = Math.round(R * R / 90) + 30, pts = [];
    for (var i = 0; i < n; i++) {
      var r = Math.sqrt(rnd()) * R, a = rnd() * TAU;
      pts.push([Math.cos(a) * r, Math.sin(a) * r * .9]);
    }
    pts.sort(function (p, q) { return p[1] - q[1]; });
    pts.forEach(function (p) {
      var d = Math.hypot(p[0], p[1]) / R;
      var lit = Math.max(0, Math.min(1, .62 - p[0] / R * .3 - p[1] / R * .45)) * (1 - d * d * .45);
      var c = mixc(shade, base, Math.min(1, lit * 1.3)); c = mixc(c, hi, Math.max(0, lit - .6) * 1.2);
      var s = R * (.13 + rnd() * .05) * (1 - d * .25), rot = rnd() * TAU;
      g.save(); g.translate(p[0], p[1]); g.rotate(rot);
      g.shadowColor = 'rgba(60,40,20,.35)'; g.shadowBlur = s * .5; g.shadowOffsetY = s * .2;
      g.fillStyle = rgba(c);
      for (var k = 0; k < 4; k++) {
        g.beginPath(); g.ellipse(Math.cos(k * TAU / 4) * s * .42, Math.sin(k * TAU / 4) * s * .42, s * .42, s * .3, k * TAU / 4, 0, TAU); g.fill();
      }
      g.shadowColor = 'transparent';
      g.fillStyle = rgba(mixc(c, shade, .5)); g.beginPath(); g.arc(0, 0, s * .1, 0, TAU); g.fill();
      g.restore();
    });
    g.restore();
  }

  /* ------------------------------------------------------------------ baby's breath spray */
  function gyp(g, x, y, len, ang, rnd, n) {
    g.save(); g.translate(x, y); g.rotate(ang);
    n = n || 16;
    g.strokeStyle = 'rgba(122,130,100,.75)'; g.lineWidth = Math.max(1, len * .012); g.lineCap = 'round';
    var tips = [];
    (function branch(x0, y0, a, L, depth) {
      var x1 = x0 + Math.cos(a) * L, y1 = y0 + Math.sin(a) * L;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (rnd() - .5) * L * .3, (y0 + y1) / 2, x1, y1); g.stroke();
      if (depth <= 0 || L < 6) { tips.push([x1, y1]); return; }
      var k = 2 + (rnd() < .4 ? 1 : 0);
      for (var i = 0; i < k; i++) branch(x1, y1, a + (rnd() - .5) * 1.3, L * (.55 + rnd() * .2), depth - 1);
    })(0, 0, -Math.PI / 2, len * .45, 4);
    tips.forEach(function (t) {
      var r = len * (.02 + rnd() * .018);
      g.shadowColor = 'rgba(80,60,40,.35)'; g.shadowBlur = r; g.shadowOffsetY = r * .3;
      var gr = g.createRadialGradient(t[0] - r * .3, t[1] - r * .3, 0, t[0], t[1], r);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(.7, '#f4eee4'); gr.addColorStop(1, '#d9cdbb');
      g.fillStyle = gr; g.beginPath(); g.arc(t[0], t[1], r, 0, TAU); g.fill();
    });
    g.restore();
  }

  /* ------------------------------------------------------------------ leaves */
  function leaf(g, x, y, L, ang, rnd, col) {
    var c = hex(col || '#5d6b4a'), d = mixc(c, [20, 28, 16], .55), l = mixc(c, [210, 220, 190], .35);
    g.save(); g.translate(x, y); g.rotate(ang);
    g.shadowColor = 'rgba(20,20,10,.35)'; g.shadowBlur = L * .12; g.shadowOffsetY = L * .05;
    var w = L * (.22 + rnd() * .08);
    var gr = g.createLinearGradient(0, -w, 0, w);
    gr.addColorStop(0, rgba(l)); gr.addColorStop(.5, rgba(c)); gr.addColorStop(1, rgba(d));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * .3, -w * 1.3, L * .75, -w * .9, L, 0); g.bezierCurveTo(L * .75, w * .9, L * .3, w * 1.2, 0, 0); g.fill();
    g.shadowColor = 'transparent';
    g.strokeStyle = rgba(l, .55); g.lineWidth = Math.max(1, L * .018);
    g.beginPath(); g.moveTo(L * .04, 0); g.quadraticCurveTo(L * .5, -w * .12, L * .95, 0); g.stroke();
    g.restore();
  }
  function eucalyptus(g, x, y, L, ang, rnd) {
    g.save(); g.translate(x, y); g.rotate(ang);
    var bend = (rnd() - .5) * .3;
    function stem(t) { return [L * t, L * bend * Math.sin(t * Math.PI) + L * .05 * t * t]; }
    g.strokeStyle = '#7d6f58'; g.lineWidth = Math.max(1, L * .008); g.lineCap = 'round';
    g.beginPath(); for (var i = 0; i <= 20; i++) { var p = stem(i / 20); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke();
    var n = 9;
    for (var k = 0; k < n; k++) {
      var t = .08 + k / n * .9, p2 = stem(t), s = k % 2 ? 1 : -1;
      var r = L * (.075 - t * .04) * (.85 + rnd() * .3), off = r * (.75 + rnd() * .3);
      g.save(); g.translate(p2[0] + (rnd() - .5) * r * .4, p2[1] + s * off);
      g.rotate((rnd() - .5) * 1.2);
      g.scale(1, .55 + rnd() * .4);
      g.shadowColor = 'rgba(20,20,10,.28)'; g.shadowBlur = r * .5; g.shadowOffsetY = r * .25;
      var gr = g.createRadialGradient(-r * .35, -r * .35, 0, 0, 0, r * 1.05);
      gr.addColorStop(0, '#d6dccb'); gr.addColorStop(.55, '#a1ae98'); gr.addColorStop(1, '#6c7a66');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.restore();
    }
    g.restore();
  }

  /* ------------------------------------------------------------------ a composed cluster */
  // items: [kind, x, y, size, extra...]; drawn in the order given (back to front)
  function cluster(g, items, seed) {
    var rnd = RNG(seed || 7);
    items.forEach(function (it) {
      var k = it[0];
      if (k === 'rose') rose(g, it[1], it[2], it[3], PAL[it[4] || 'white'], rnd, it[5]);
      else if (k === 'bud') bud(g, it[1], it[2], it[3], PAL[it[4] || 'white'], rnd, it[5]);
      else if (k === 'hyd') hydrangea(g, it[1], it[2], it[3], rnd, it[4]);
      else if (k === 'gyp') gyp(g, it[1], it[2], it[3], it[4] || 0, rnd, it[5]);
      else if (k === 'leaf') leaf(g, it[1], it[2], it[3], it[4] || 0, rnd, it[5]);
      else if (k === 'euc') eucalyptus(g, it[1], it[2], it[3], it[4] || 0, rnd);
      else if (k === 'petal') loosePetal(g, it[1], it[2], it[3], it[4] || 0, PAL[it[5] || 'wine'], rnd);
    });
  }
  function loosePetal(g, x, y, s, ang, pal, rnd) {
    var P = {}; Object.keys(pal).forEach(function (k) { P[k] = hex(pal[k]); });
    g.save(); g.translate(x, y); g.rotate(ang); g.scale(1, .55 + rnd() * .3);
    g.shadowColor = 'rgba(30,5,5,.35)'; g.shadowBlur = s * .3; g.shadowOffsetY = s * .12;
    var gr = g.createRadialGradient(-s * .2, -s * .2, 0, 0, 0, s);
    gr.addColorStop(0, rgba(P.light)); gr.addColorStop(.7, rgba(P.mid)); gr.addColorStop(1, rgba(P.dark));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, s * .8);
    g.bezierCurveTo(s, s * .4, s * .8, -s * .8, 0, -s * .7);
    g.bezierCurveTo(-s * .8, -s * .8, -s, s * .4, 0, s * .8); g.fill();
    g.restore();
  }

  /* ------------------------------------------------------------------ glow helper */
  function glow(g, x, y, r, col, a) {
    var c = hex(col);
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba(c, a)); gr.addColorStop(.35, rgba(c, a * .45)); gr.addColorStop(1, rgba(c, 0));
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore();
  }
  function sparkle(g, x, y, r, a) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(.25, 'rgba(255,240,220,' + a * .5 + ')'); gr.addColorStop(1, 'rgba(255,230,200,0)');
    g.fillStyle = gr;
    g.beginPath();
    for (var i = 0; i < 4; i++) {
      var an = i * Math.PI / 2;
      g.lineTo(Math.cos(an) * r, Math.sin(an) * r);
      g.lineTo(Math.cos(an + Math.PI / 4) * r * .12, Math.sin(an + Math.PI / 4) * r * .12);
    }
    g.closePath(); g.fill();
    g.restore();
  }

  /* ------------------------------------------------------------------ gold metal gradient */
  function goldGrad(g, x0, y0, x1, y1, dark) {
    var gr = g.createLinearGradient(x0, y0, x1, y1);
    if (dark) {
      gr.addColorStop(0, '#5e4320'); gr.addColorStop(.4, '#a9843f'); gr.addColorStop(.55, '#e6cd8c'); gr.addColorStop(.7, '#9d783a'); gr.addColorStop(1, '#4f3818');
    } else {
      gr.addColorStop(0, '#7c5d2c'); gr.addColorStop(.35, '#c9a560'); gr.addColorStop(.5, '#f6e3a8'); gr.addColorStop(.65, '#c19a52'); gr.addColorStop(1, '#6e5126');
    }
    return gr;
  }

  /* ------------------------------------------------------------------ crystal chandelier */
  function chandelier(g, cx, top, S, seed) {
    var rnd = RNG(seed || 11);
    glow(g, cx, top + S * .55, S * 1.25, '#ffe2b0', .2);
    glow(g, cx, top + S * .5, S * .55, '#fff3da', .22);
    function bead(x, y, r, a) {
      g.save(); g.globalAlpha = a;
      var gr = g.createRadialGradient(x - r * .35, y - r * .4, 0, x, y, r);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(.4, 'rgba(240,244,250,.96)'); gr.addColorStop(.78, 'rgba(178,186,204,.92)'); gr.addColorStop(1, 'rgba(118,118,140,.85)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.restore();
    }
    function prism(x, y, L, a) {
      g.save(); g.globalAlpha = a;
      var w = L * .28;
      var gr = g.createLinearGradient(x - w, y, x + w, y + L);
      gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.35, 'rgba(206,218,234,.92)'); gr.addColorStop(.55, 'rgba(255,250,240,.98)'); gr.addColorStop(.8, 'rgba(150,160,184,.9)'); gr.addColorStop(1, 'rgba(255,255,255,.95)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + L * .6); g.lineTo(x, y + L); g.lineTo(x - w, y + L * .6); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(.8, L * .03); g.beginPath(); g.moveTo(x, y + L * .05); g.lineTo(x, y + L * .95); g.stroke();
      g.restore();
    }
    function strand(pts, r, a, step) {
      // beads along a polyline
      var acc = 0;
      for (var i = 1; i < pts.length; i++) {
        var p = pts[i - 1], q = pts[i], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        while (acc <= d) { var t = acc / d; bead(lerp(p[0], q[0], t), lerp(p[1], q[1], t), r, a); acc += step; }
        acc -= d;
      }
    }
    function curve(p0, p1, p2, n) { var out = []; for (var i = 0; i <= n; i++) { var t = i / n, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]); } return out; }
    var crownY = top + S * .14, crownR = S * .1;
    var ringY = top + S * .46, rx = S * .6, ry = S * .1;
    var botY = top + S * .9;
    var NS = 30;
    // chain + canopy
    g.save();
    g.fillStyle = goldGrad(g, cx - S * .12, 0, cx + S * .12, 0);
    g.beginPath(); g.ellipse(cx, top + S * .015, S * .12, S * .03, 0, 0, TAU); g.fill();
    g.strokeStyle = goldGrad(g, cx - 4, 0, cx + 4, 0); g.lineWidth = S * .012;
    for (var yy = top + S * .035; yy < crownY - S * .01; yy += S * .026) { g.beginPath(); g.ellipse(cx, yy, S * .01, S * .014, 0, 0, TAU); g.stroke(); }
    g.restore();
    function side(front) {
      var a0 = front ? .05 : .35;
      for (var i = 0; i < NS; i++) {
        var th = (i + .5) / NS * TAU, sn = Math.sin(th), cs = Math.cos(th);
        if ((sn > 0) !== front) continue;
        var a = front ? .78 + .22 * sn : .35 + .2 * (1 + sn);
        // tent: crown ring -> main ring
        var p0 = [cx + cs * crownR, crownY + sn * crownR * .2], p2 = [cx + cs * rx, ringY + sn * ry];
        strand(curve(p0, [lerp(p0[0], p2[0], .45), lerp(p0[1], p2[1], .62)], p2, 14), S * .0075, a, S * .019);
        // basket: main ring -> bottom
        var q2 = [cx + cs * S * .05, botY - S * .04];
        strand(curve(p2, [cx + cs * rx * .78, ringY + S * .32 + sn * ry * .6], q2, 18), S * .0082, a, S * .02);
      }
      // swags between candles, two rows
      var NC = 10;
      for (var k = 0; k < NC; k++) {
        var t0 = (k + .25) / NC * TAU, t1 = (k + 1.25) / NC * TAU, mid = (t0 + t1) / 2;
        if ((Math.sin(mid) > 0) !== front) continue;
        var e0 = [cx + Math.cos(t0) * rx, ringY + Math.sin(t0) * ry], e1 = [cx + Math.cos(t1) * rx, ringY + Math.sin(t1) * ry];
        [S * .07, S * .13].forEach(function (sag, row) {
          var m = [(e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2 + sag * 2];
          strand(curve(e0, m, e1, 12), S * .0085, front ? 1 : .45, S * .02);
        });
        // a prism under each swag
        var mm = [(e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2 + S * .13 + S * .01];
        prism(mm[0], mm[1], S * .07, front ? 1 : .5);
      }
    }
    side(false);
    // central gilded column + crystal ball
    var col = [[crownY, S * .02], [top + S * .22, S * .045], [top + S * .3, S * .022], [top + S * .38, S * .06], [ringY, S * .03], [top + S * .56, S * .05], [top + S * .66, S * .02]];
    g.save();
    g.fillStyle = goldGrad(g, cx - S * .06, 0, cx + S * .06, 0);
    g.beginPath(); g.moveTo(cx, crownY - S * .01);
    col.forEach(function (c) { g.lineTo(cx + c[1], c[0]); });
    col.slice().reverse().forEach(function (c) { g.lineTo(cx - c[1], c[0]); });
    g.closePath(); g.fill();
    g.restore();
    bead(cx, top + S * .6, S * .055, 1);
    // gilded ring + candles
    g.save();
    g.strokeStyle = goldGrad(g, cx - rx, 0, cx + rx, 0); g.lineWidth = S * .018;
    g.beginPath(); g.ellipse(cx, ringY, rx, ry, 0, 0, TAU); g.stroke();
    g.restore();
    var cands = [];
    for (var c = 0; c < 10; c++) {
      var th2 = (c + .25) / 10 * TAU;
      cands.push({ x: cx + Math.cos(th2) * rx, y: ringY + Math.sin(th2) * ry, f: Math.sin(th2) });
    }
    cands.sort(function (p, q) { return p.f - q.f; });
    function candle(cd) {
      var ch = S * .08, cw = S * .02, a = cd.f > 0 ? 1 : .8;
      g.save(); g.globalAlpha = a;
      g.fillStyle = goldGrad(g, cd.x - S * .03, 0, cd.x + S * .03, 0);
      g.beginPath(); g.ellipse(cd.x, cd.y, S * .032, S * .01, 0, 0, TAU); g.fill();
      var cg = g.createLinearGradient(cd.x - cw, 0, cd.x + cw, 0);
      cg.addColorStop(0, '#d8cbb4'); cg.addColorStop(.45, '#fffaf0'); cg.addColorStop(1, '#cfc0a6');
      g.fillStyle = cg; g.fillRect(cd.x - cw / 2, cd.y - ch, cw, ch);
      var fy = cd.y - ch - S * .02;
      var fg = g.createRadialGradient(cd.x, fy + S * .006, 0, cd.x, fy, S * .022);
      fg.addColorStop(0, '#ffffff'); fg.addColorStop(.5, '#fff1c8'); fg.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = fg; g.beginPath(); g.ellipse(cd.x, fy, S * .013, S * .022, 0, 0, TAU); g.fill();
      g.restore();
      glow(g, cd.x, fy, S * .11, '#ffd9a0', cd.f > 0 ? .34 : .2);
      glow(g, cd.x, fy, S * .035, '#fffaf0', .7);
    }
    cands.filter(function (cd) { return cd.f <= 0; }).forEach(candle);
    side(true);
    cands.filter(function (cd) { return cd.f > 0; }).forEach(candle);
    // bottom finial: a cluster of drops
    for (var d = -3; d <= 3; d++) prism(cx + d * S * .028, botY - S * .03 + Math.abs(d) * -S * .012, S * (.11 - Math.abs(d) * .015), 1);
    prism(cx, botY + S * .02, S * .15, 1);
    // glints
    for (var q = 0; q < 34; q++) sparkle(g, cx + (rnd() - .5) * S * 1.15, top + S * (.18 + rnd() * .72), S * (.018 + rnd() * .045), .75);
  }

  /* ------------------------------------------------------------------ Moroccan lantern */
  function lantern(g, x, yb, h, seed, lit) {
    var rnd = RNG(seed || 3);
    var w = h * .42;
    if (lit !== false) glow(g, x, yb - h * .42, h * .95, '#ffc878', .26);
    g.save();
    // base
    g.fillStyle = goldGrad(g, x - w * .55, 0, x + w * .55, 0, true);
    g.beginPath(); g.moveTo(x - w * .5, yb); g.lineTo(x + w * .5, yb); g.lineTo(x + w * .42, yb - h * .05); g.lineTo(x - w * .42, yb - h * .05); g.closePath(); g.fill();
    g.fillRect(x - w * .46, yb - h * .08, w * .92, h * .035);
    // glass body (three visible faces of a hexagonal prism)
    var y0 = yb - h * .6, y1 = yb - h * .08;
    var faces = [[-.5, -.27, .55], [-.27, .27, 1], [.27, .5, .65]];
    faces.forEach(function (f) {
      var xa = x + f[0] * w * 1.0, xb = x + f[1] * w * 1.0;
      var gg = g.createLinearGradient(0, y0, 0, y1);
      gg.addColorStop(0, 'rgba(196,140,80,' + .5 * f[2] + ')'); gg.addColorStop(.6, 'rgba(255,214,150,' + .62 * f[2] + ')'); gg.addColorStop(1, 'rgba(200,130,60,' + .55 * f[2] + ')');
      g.fillStyle = gg; g.fillRect(xa, y0, xb - xa, y1 - y0);
    });
    // candle inside
    var cw = w * .22, ch = h * .2, cy = y1 - ch;
    var cg = g.createLinearGradient(x - cw / 2, 0, x + cw / 2, 0);
    cg.addColorStop(0, '#e7d7b8'); cg.addColorStop(.5, '#fffaf0'); cg.addColorStop(1, '#dccaa6');
    g.fillStyle = cg; g.fillRect(x - cw / 2, cy, cw, ch);
    var fy = cy - h * .045;
    var fg = g.createRadialGradient(x, fy + h * .01, 0, x, fy, h * .05);
    fg.addColorStop(0, '#ffffff'); fg.addColorStop(.4, '#ffe9a8'); fg.addColorStop(1, 'rgba(255,170,60,0)');
    g.fillStyle = fg; g.beginPath(); g.ellipse(x, fy, h * .018, h * .045, 0, 0, TAU); g.fill();
    // metal fretwork over the glass: pointed-arch windows
    g.strokeStyle = goldGrad(g, x - w * .5, 0, x + w * .5, 0, true); g.lineWidth = h * .012;
    faces.forEach(function (f) {
      var xa = x + f[0] * w, xb = x + f[1] * w, xm = (xa + xb) / 2, hw = (xb - xa) * .36;
      g.strokeRect(xa, y0, xb - xa, y1 - y0);
      g.beginPath();
      g.moveTo(xm - hw, y1 - h * .02); g.lineTo(xm - hw, y0 + h * .2);
      g.quadraticCurveTo(xm - hw, y0 + h * .08, xm, y0 + h * .04);
      g.quadraticCurveTo(xm + hw, y0 + h * .08, xm + hw, y0 + h * .2);
      g.lineTo(xm + hw, y1 - h * .02); g.stroke();
      g.lineWidth = h * .006;
      for (var k = 1; k < 4; k++) { var yy = y0 + (y1 - y0) * k / 4; g.beginPath(); g.moveTo(xa, yy); g.lineTo(xa + (xb - xa) * .1, yy); g.moveTo(xb, yy); g.lineTo(xb - (xb - xa) * .1, yy); g.stroke(); }
      g.lineWidth = h * .012;
    });
    // top band + dome + finial + ring
    g.fillStyle = goldGrad(g, x - w * .55, 0, x + w * .55, 0, true);
    g.fillRect(x - w * .54, y0 - h * .04, w * 1.08, h * .045);
    g.beginPath(); g.moveTo(x - w * .5, y0 - h * .04);
    g.bezierCurveTo(x - w * .5, y0 - h * .2, x - w * .1, y0 - h * .24, x, y0 - h * .3);
    g.bezierCurveTo(x + w * .1, y0 - h * .24, x + w * .5, y0 - h * .2, x + w * .5, y0 - h * .04);
    g.closePath(); g.fill();
    // dome perforations
    g.fillStyle = 'rgba(255,210,140,.75)';
    for (var i = -2; i <= 2; i++) for (var j = 0; j < 2; j++) {
      g.beginPath(); g.arc(x + i * w * .17 * (1 - j * .35), y0 - h * (.08 + j * .07), h * .009, 0, TAU); g.fill();
    }
    g.fillStyle = goldGrad(g, x - w * .1, 0, x + w * .1, 0);
    g.beginPath(); g.ellipse(x, y0 - h * .31, w * .06, h * .025, 0, 0, TAU); g.fill();
    g.fillRect(x - w * .025, y0 - h * .37, w * .05, h * .06);
    g.strokeStyle = goldGrad(g, x - w * .15, 0, x + w * .15, 0); g.lineWidth = h * .014;
    g.beginPath(); g.ellipse(x, y0 - h * .42, w * .12, h * .05, 0, 0, TAU); g.stroke();
    g.restore();
    if (lit !== false) { glow(g, x, fy, h * .38, '#ffc878', .4); glow(g, x, fy, h * .09, '#fff6dc', .7); }
  }

  /* ------------------------------------------------------------------ satin bow */
  function bow(g, cx, cy, S, opts) {
    opts = opts || {};
    var dark = '#3a0610', mid = '#7a1526', hi = '#b8384c', spec = '#e8909e';
    function loop(sgn) {
      g.save(); g.translate(cx, cy); g.scale(sgn, 1);
      g.shadowColor = 'rgba(40,5,10,.45)'; g.shadowBlur = S * .1; g.shadowOffsetY = S * .05;
      var gr = g.createLinearGradient(0, -S * .5, S * .2, S * .45);
      gr.addColorStop(0, hi); gr.addColorStop(.3, mid); gr.addColorStop(.7, dark); gr.addColorStop(1, mid);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(S * .08, -S * .1);
      g.bezierCurveTo(S * .45, -S * .62, S * 1.05, -S * .62, S * 1.0, -S * .12);
      g.bezierCurveTo(S * .98, S * .3, S * .55, S * .34, S * .08, S * .1);
      g.closePath(); g.fill();
      g.shadowColor = 'transparent';
      // inside of the loop (darker hollow near the knot)
      var ig = g.createRadialGradient(S * .3, S * .02, 0, S * .3, S * .02, S * .45);
      ig.addColorStop(0, 'rgba(25,2,6,.85)'); ig.addColorStop(1, 'rgba(25,2,6,0)');
      g.fillStyle = ig;
      g.beginPath(); g.ellipse(S * .32, S * .03, S * .32, S * .14, -.15, 0, TAU); g.fill();
      // satin highlight sweeping along the top of the loop
      g.strokeStyle = spec; g.globalAlpha = .55; g.lineWidth = S * .06; g.lineCap = 'round';
      g.filter = 'blur(' + (S * .02) + 'px)';
      g.beginPath(); g.moveTo(S * .2, -S * .22); g.bezierCurveTo(S * .45, -S * .52, S * .85, -S * .52, S * .92, -S * .2); g.stroke();
      g.globalAlpha = .3; g.lineWidth = S * .03;
      g.beginPath(); g.moveTo(S * .3, S * .14); g.bezierCurveTo(S * .55, S * .25, S * .8, S * .2, S * .9, S * .02); g.stroke();
      g.filter = 'none';
      // a fold crease
      g.globalAlpha = .35; g.strokeStyle = dark; g.lineWidth = S * .02;
      g.beginPath(); g.moveTo(S * .14, -S * .02); g.bezierCurveTo(S * .4, -S * .12, S * .7, -S * .14, S * .95, -S * .06); g.stroke();
      g.restore();
    }
    function tailP(sgn) {
      g.save(); g.translate(cx, cy); g.scale(sgn, 1);
      g.shadowColor = 'rgba(40,5,10,.4)'; g.shadowBlur = S * .08; g.shadowOffsetY = S * .04;
      var gr = g.createLinearGradient(S * .05, 0, S * .6, S * 1.1);
      gr.addColorStop(0, dark); gr.addColorStop(.25, hi); gr.addColorStop(.45, mid); gr.addColorStop(.7, hi); gr.addColorStop(1, mid);
      g.fillStyle = gr;
      var L = S * (opts.tail || 1.15);
      g.beginPath();
      g.moveTo(-S * .02, S * .05); g.lineTo(S * .14, S * .02);
      g.bezierCurveTo(S * .3, L * .35, S * .4, L * .7, S * .58, L);
      g.lineTo(S * .42, L * .9); g.lineTo(S * .3, L * 1.02);
      g.bezierCurveTo(S * .2, L * .7, S * .1, L * .4, -S * .02, S * .05);
      g.closePath(); g.fill();
      g.restore();
    }
    tailP(-1); tailP(1); loop(-1); loop(1);
    // knot
    g.save();
    g.shadowColor = 'rgba(40,5,10,.5)'; g.shadowBlur = S * .08; g.shadowOffsetY = S * .03;
    var kg = g.createLinearGradient(cx - S * .16, cy - S * .2, cx + S * .16, cy + S * .2);
    kg.addColorStop(0, hi); kg.addColorStop(.45, mid); kg.addColorStop(1, dark);
    g.fillStyle = kg;
    g.beginPath(); g.ellipse(cx, cy, S * .17, S * .2, 0, 0, TAU); g.fill();
    g.restore();
  }

  /* ------------------------------------------------------------------ straight satin ribbon */
  function ribbon(g, x0, x1, y, h, sag) {
    sag = sag || 0;
    var gr = g.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    gr.addColorStop(0, '#4a0a14'); gr.addColorStop(.18, '#8a1c2e'); gr.addColorStop(.38, '#b8384c'); gr.addColorStop(.55, '#86192b'); gr.addColorStop(.85, '#5a0d19'); gr.addColorStop(1, '#3a0610');
    g.save();
    g.shadowColor = 'rgba(40,10,10,.4)'; g.shadowBlur = h * .5; g.shadowOffsetY = h * .25;
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x0, y - h / 2); g.quadraticCurveTo((x0 + x1) / 2, y - h / 2 + sag, x1, y - h / 2);
    g.lineTo(x1, y + h / 2); g.quadraticCurveTo((x0 + x1) / 2, y + h / 2 + sag, x0, y + h / 2);
    g.closePath(); g.fill();
    g.restore();
  }

  G.Flora = { RNG: RNG, PAL: PAL, rose: rose, bud: bud, hydrangea: hydrangea, gyp: gyp, leaf: leaf, eucalyptus: eucalyptus, cluster: cluster, loosePetal: loosePetal, glow: glow, sparkle: sparkle, goldGrad: goldGrad, chandelier: chandelier, lantern: lantern, bow: bow, ribbon: ribbon, hex: hex, rgba: rgba, mixc: mixc, lerp: lerp };
})(window);
