/* Layered artwork for the story pages (1080 x 1920, drawn back to front).
   Rendered by render.js; each layer becomes src/assets/b/<name>.webp */
(function () {
  'use strict';
  var W = 1080, H = 1920, TAU = Math.PI * 2;
  var F = window.Flora, lerp = F.lerp, hex = F.hex, rgba = F.rgba, mixc = F.mixc;
  var IMG = window.IMG || {};

  /* ================================================================ helpers */
  function vgrad(g, y0, y1, stops) { var gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function hgrad(g, x0, x1, stops) { var gr = g.createLinearGradient(x0, 0, x1, 0); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function radial(g, x, y, r0, r1, stops) { var gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); }); return gr; }
  function noiseFill(g, x, y, w, h, seed, a) {
    // fine plaster/paper grain
    var rnd = F.RNG(seed), img = g.getImageData(x, y, w, h), d = img.data;
    for (var i = 0; i < d.length; i += 4) { var n = (rnd() - .5) * a; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, x, y);
  }
  // a pointed (two-centred) arch: springline y = ys, apex y = ya, from x0 to x1
  function pointedArch(g, x0, x1, ys, ya, yb) {
    var c = (x0 + x1) / 2, hw = (x1 - x0) / 2, h = ys - ya;
    // circle through (x0, ys) and (c, ya) centred on the springline at x0 + r
    var r = (hw * hw + h * h) / (2 * hw);
    var a1 = Math.atan2(ya - ys, c - (x0 + r));
    var a2 = Math.atan2(ya - ys, c - (x1 - r));
    g.moveTo(x0, yb); g.lineTo(x0, ys);
    g.arc(x0 + r, ys, r, Math.PI, a1, false);
    g.arc(x1 - r, ys, r, a2, 0, false);
    g.lineTo(x1, yb);
  }
  // Moorish ogee-ish arch: round shoulders rising to a soft point
  function ogee(g, x0, x1, ys, ya, yb) {
    var c = (x0 + x1) / 2, hw = (x1 - x0) / 2;
    g.moveTo(x0, yb); g.lineTo(x0, ys);
    g.bezierCurveTo(x0, ys - (ys - ya) * .55, c - hw * .7, ya + (ys - ya) * .3, c - hw * .18, ya + (ys - ya) * .12);
    g.quadraticCurveTo(c - hw * .05, ya + (ys - ya) * .05, c, ya);
    g.quadraticCurveTo(c + hw * .05, ya + (ys - ya) * .05, c + hw * .18, ya + (ys - ya) * .12);
    g.bezierCurveTo(c + hw * .7, ya + (ys - ya) * .3, x1, ys - (ys - ya) * .55, x1, ys);
    g.lineTo(x1, yb);
  }
  // emboss a stroked path: light edge up-left, shadow down-right
  function emboss(g, path, w, light, dark, base) {
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
    g.translate(w * .35, w * .35); g.beginPath(); path(); g.strokeStyle = dark; g.lineWidth = w; g.stroke();
    g.translate(-w * .7, -w * .7); g.beginPath(); path(); g.strokeStyle = light; g.lineWidth = w; g.stroke();
    g.translate(w * .35, w * .35); g.beginPath(); path(); g.strokeStyle = base; g.lineWidth = w * .8; g.stroke();
    g.restore();
  }
  function pearl(g, x, y, r) {
    g.save();
    g.shadowColor = 'rgba(70,45,20,.4)'; g.shadowBlur = r * .9; g.shadowOffsetX = r * .2; g.shadowOffsetY = r * .35;
    g.fillStyle = radial(g, x - r * .35, y - r * .4, 0, r * 1.15, [[0, '#ffffff'], [.35, '#fbf6ee'], [.75, '#e3d6c2'], [1, '#bfa98a']]);
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    g.restore();
  }

  /* ================================================================ velvet curtain */
  function curtain(g, side, o) {
    g.save();
    if (side > 0) { g.translate(W, 0); g.scale(-1, 1); }
    var bottom = o.bottom || H + 20, outer = -30;
    function inner(y) {
      if (y <= o.tieY) { var t = y / o.tieY; return lerp(o.top, o.tieX, Math.pow(t, o.drape || 1.7)); }
      var t2 = (y - o.tieY) / (bottom - o.tieY); return lerp(o.tieX, o.botX, Math.pow(t2, .65));
    }
    var NU = 150, folds = o.folds || 7, rnd = F.RNG(o.seed || 9);
    var ph = []; for (var k = 0; k < 6; k++) ph.push(rnd() * TAU);
    var dk = hex(o.dark || '#2a0309'), md = hex(o.mid || '#6c1020'), lt = hex(o.light || '#a3293d'), sh = hex(o.sheen || '#c95a6c');
    function shade(u, y) {
      var yn = y / bottom;
      var p = u * folds * TAU + Math.sin(yn * 3 + ph[0]) * .9 + Math.sin(u * 7 + ph[1]) * .4 + (y > o.tieY ? (y - o.tieY) / bottom * 4 * u : 0);
      var b = .5 + .5 * Math.sin(p);
      b = Math.pow(b, .75);
      var c = b < .5 ? mixc(dk, md, b * 2) : mixc(md, lt, (b - .5) * 2);
      var crest = Math.pow(Math.max(0, Math.sin(p + .5)), 14);
      c = mixc(c, sh, crest * .45);
      // gathered at the tie: darker, tighter
      var tieD = Math.exp(-Math.pow((y - o.tieY) / 90, 2));
      c = mixc(c, dk, tieD * .3);
      // light falls off toward the outer edge and the top
      c = mixc(c, dk, (1 - u) * .25 + Math.max(0, .12 - yn) * 2);
      return c;
    }
    var ys = []; for (var y = -10; y <= bottom; y += 40) ys.push(y);
    for (var i = 0; i < NU; i++) {
      var u0 = i / NU, u1 = (i + 1.25) / NU;
      g.beginPath();
      ys.forEach(function (y, j) { var x = lerp(outer, inner(y), u0); if (j) g.lineTo(x, y); else g.moveTo(x, y); });
      for (var j = ys.length - 1; j >= 0; j--) g.lineTo(lerp(outer, inner(ys[j]), Math.min(1, u1)), ys[j]);
      g.closePath();
      var gr = g.createLinearGradient(0, 0, 0, bottom);
      for (var s = 0; s <= 8; s++) { var yy = s / 8 * bottom; gr.addColorStop(s / 8, rgba(shade((u0 + u1) / 2, yy))); }
      g.fillStyle = gr; g.fill();
    }
    // a soft sheen line down the inner edge
    g.save();
    g.beginPath(); ys.forEach(function (y, j) { var x = inner(y) - 6; if (j) g.lineTo(x, y); else g.moveTo(x, y); });
    g.strokeStyle = 'rgba(214,110,126,.35)'; g.lineWidth = 6; g.filter = 'blur(3px)'; g.stroke();
    g.restore();
    // shadow the curtain casts on the wall
    // gold rope tie-back with a tassel
    if (o.tie !== false) {
      var ty = o.tieY, tx = o.tieX;
      g.save();
      g.shadowColor = 'rgba(30,10,0,.5)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
      g.strokeStyle = F.goldGrad(g, 0, ty - 18, 0, ty + 18, true); g.lineWidth = 22; g.lineCap = 'round';
      g.beginPath(); g.moveTo(outer, ty - 30); g.quadraticCurveTo(tx * .5, ty + 26, tx + 8, ty + 4); g.stroke();
      g.strokeStyle = 'rgba(255,240,200,.55)'; g.lineWidth = 3; g.setLineDash([10, 9]);
      g.beginPath(); g.moveTo(outer, ty - 34); g.quadraticCurveTo(tx * .5, ty + 20, tx + 8, ty - 2); g.stroke();
      g.setLineDash([]);
      // tassel
      var kx = tx + 4, ky = ty + 16;
      g.fillStyle = F.goldGrad(g, kx - 18, 0, kx + 18, 0);
      g.beginPath(); g.ellipse(kx, ky + 10, 16, 18, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(kx - 12, ky + 24); g.lineTo(kx + 12, ky + 24); g.lineTo(kx + 24, ky + 120); g.lineTo(kx - 24, ky + 120); g.closePath();
      g.fillStyle = F.goldGrad(g, kx - 24, 0, kx + 24, 0, true); g.fill();
      g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(255,236,190,.5)'; g.lineWidth = 1.2;
      for (var f = -10; f <= 10; f++) { g.beginPath(); g.moveTo(kx + f * 1.1, ky + 28); g.lineTo(kx + f * 2.2, ky + 118); g.stroke(); }
      g.restore();
    }
    g.restore();
  }

  /* ================================================================ marble floor */
  function marble(g, y0, vx, vy, seed, tone) {
    var rnd = F.RNG(seed);
    g.save();
    g.beginPath(); g.rect(0, y0, W, H - y0); g.clip();
    g.fillStyle = vgrad(g, y0, H, tone || [[0, '#efe3d1'], [.4, '#f4ebde'], [1, '#e6d6bf']]);
    g.fillRect(0, y0, W, H - y0);
    // veins
    g.lineCap = 'round';
    for (var i = 0; i < 26; i++) {
      var x = rnd() * W, y = y0 + rnd() * (H - y0), len = 200 + rnd() * 500, a = (rnd() - .5) * 1.2;
      g.strokeStyle = 'rgba(150,128,100,' + (.06 + rnd() * .1) + ')'; g.lineWidth = .8 + rnd() * 2.2;
      g.filter = 'blur(' + (rnd() * 1.6).toFixed(1) + 'px)';
      g.beginPath(); g.moveTo(x, y);
      var px = x, py = y;
      for (var k = 0; k < 6; k++) { px += Math.cos(a) * len / 6 + (rnd() - .5) * 60; py += Math.sin(a) * len / 6 * .35 + (rnd() - .5) * 20; g.lineTo(px, py); }
      g.stroke();
    }
    g.filter = 'none';
    // perspective tile seams
    g.strokeStyle = 'rgba(140,116,86,.16)'; g.lineWidth = 1.5;
    for (var j = -12; j <= 12; j++) { g.beginPath(); g.moveTo(vx + j * 18, vy); g.lineTo(vx + j * 260, H + 200); g.stroke(); }
    var rows = [0, .05, .12, .22, .36, .55, .8];
    rows.forEach(function (t) { var yy = y0 + (H - y0) * t; g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); });
    // polished sheen near the back
    g.fillStyle = vgrad(g, y0, y0 + 260, [[0, 'rgba(255,250,240,.6)'], [1, 'rgba(255,250,240,0)']]);
    g.fillRect(0, y0, W, 260);
    g.restore();
  }

  /* ================================================================ classical column (ivory with gilt) */
  function column(g, cx, yTop, yBot, w, lightSide) {
    g.save();
    var capH = w * 1.05, baseH = w * .75, sx = cx - w / 2;
    // shaft with fluting
    var shaftTop = yTop + capH, shaftBot = yBot - baseH;
    g.shadowColor = 'rgba(60,40,20,.35)'; g.shadowBlur = 30; g.shadowOffsetX = -lightSide * 10;
    g.fillStyle = hgrad(g, sx, sx + w, lightSide > 0 ? [[0, '#b9a689'], [.35, '#e6dac6'], [.7, '#f7efe2'], [1, '#d8c8b0']] : [[0, '#d8c8b0'], [.3, '#f7efe2'], [.65, '#e6dac6'], [1, '#b9a689']]);
    g.fillRect(sx, shaftTop, w, shaftBot - shaftTop);
    g.shadowColor = 'transparent';
    for (var f = 1; f < 8; f++) {
      var fx = sx + w * f / 8;
      g.fillStyle = hgrad(g, fx - w * .05, fx + w * .05, [[0, 'rgba(120,96,66,.0)'], [.45, 'rgba(120,96,66,.22)'], [.55, 'rgba(255,250,240,.35)'], [1, 'rgba(255,250,240,0)']]);
      g.fillRect(fx - w * .05, shaftTop + 8, w * .1, shaftBot - shaftTop - 16);
    }
    // gilt necking ring + capital (a bell with scrolled corners)
    g.fillStyle = F.goldGrad(g, sx, 0, sx + w, 0);
    g.fillRect(sx - 4, shaftTop - 12, w + 8, 12);
    g.fillStyle = hgrad(g, sx - w * .3, sx + w * 1.3, [[0, '#c3b096'], [.5, '#f4ebdd'], [1, '#c3b096']]);
    g.beginPath(); g.moveTo(sx, shaftTop - 12); g.lineTo(sx + w, shaftTop - 12); g.lineTo(sx + w * 1.28, yTop + capH * .2); g.lineTo(sx - w * .28, yTop + capH * .2); g.closePath(); g.fill();
    // acanthus suggestion: rows of rounded leaves
    for (var r = 0; r < 2; r++) for (var l = 0; l < 5; l++) {
      var lx = sx + w * (l + .5) / 5 + (r ? w * .1 : 0) - w * .05, ly = shaftTop - 16 - r * capH * .28;
      g.fillStyle = radial(g, lx - 3, ly - 6, 1, w * .16, [[0, '#fbf5ea'], [.7, '#e1d3bd'], [1, 'rgba(160,136,100,.9)']]);
      g.beginPath(); g.moveTo(lx - w * .09, ly + 4); g.quadraticCurveTo(lx - w * .1, ly - capH * .3, lx, ly - capH * .36); g.quadraticCurveTo(lx + w * .1, ly - capH * .3, lx + w * .09, ly + 4); g.closePath(); g.fill();
    }
    // volutes
    [-1, 1].forEach(function (s) {
      var vx = cx + s * w * .62, vy = yTop + capH * .3;
      g.strokeStyle = F.goldGrad(g, vx - 16, vy - 16, vx + 16, vy + 16); g.lineWidth = 5;
      g.beginPath(); for (var t = 0; t < 2.2 * TAU; t += .2) { var rr = 16 * (1 - t / (2.6 * TAU)); g.lineTo(vx + s * Math.cos(t) * rr, vy + Math.sin(t) * rr); } g.stroke();
    });
    // abacus
    g.fillStyle = vgrad(g, yTop, yTop + capH * .2, [[0, '#fbf5ea'], [1, '#cbb99e']]);
    g.fillRect(sx - w * .38, yTop, w * 1.76, capH * .2);
    g.fillStyle = F.goldGrad(g, sx - w * .38, 0, sx + w * 1.38, 0);
    g.fillRect(sx - w * .38, yTop + capH * .2 - 4, w * 1.76, 4);
    // base: torus mouldings + plinth
    var by = shaftBot;
    g.fillStyle = F.goldGrad(g, sx, 0, sx + w, 0); g.fillRect(sx - 4, by, w + 8, 8);
    g.fillStyle = hgrad(g, sx - w * .2, sx + w * 1.2, [[0, '#bda98d'], [.5, '#f6eee1'], [1, '#bda98d']]);
    g.beginPath(); g.ellipse(cx, by + baseH * .3, w * .64, baseH * .2, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(cx, by + baseH * .55, w * .7, baseH * .2, 0, 0, TAU); g.fill();
    g.fillStyle = vgrad(g, by + baseH * .6, yBot, [[0, '#efe5d6'], [1, '#c8b597']]);
    g.fillRect(sx - w * .3, by + baseH * .62, w * 1.6, yBot - by - baseH * .62);
    g.restore();
  }

  /* ================================================================ urn with a flower dome */
  function urn(g, cx, yTop, w, seed, mix) {
    // pedestal
    var pw = w * .62, ph = 300;
    var py = yTop + w * .62;
    g.save();
    g.shadowColor = 'rgba(60,35,20,.35)'; g.shadowBlur = 26; g.shadowOffsetY = 10;
    g.fillStyle = hgrad(g, cx - pw / 2, cx + pw / 2, [[0, '#bfae94'], [.45, '#f6eee1'], [1, '#c6b59b']]);
    g.fillRect(cx - pw / 2, py + 70, pw, ph);
    g.fillStyle = hgrad(g, cx - pw * .62, cx + pw * .62, [[0, '#c8b79d'], [.5, '#fbf5ea'], [1, '#c8b79d']]);
    g.fillRect(cx - pw * .62, py + 56, pw * 1.24, 22); g.fillRect(cx - pw * .62, py + 60 + ph, pw * 1.24, 26);
    g.shadowColor = 'transparent';
    g.fillStyle = F.goldGrad(g, cx - pw / 2, 0, cx + pw / 2, 0);
    g.fillRect(cx - pw / 2, py + 80, pw, 5); g.fillRect(cx - pw / 2, py + ph + 52, pw, 5);
    // urn bowl
    g.fillStyle = hgrad(g, cx - w * .5, cx + w * .5, [[0, '#bba78a'], [.4, '#f8f1e5'], [.6, '#efe4d3'], [1, '#b49f81']]);
    g.beginPath();
    g.moveTo(cx - w * .5, yTop + w * .05);
    g.bezierCurveTo(cx - w * .48, yTop + w * .4, cx - w * .2, yTop + w * .42, cx - w * .12, yTop + w * .5);
    g.lineTo(cx - w * .1, py + 56); g.lineTo(cx + w * .1, py + 56); g.lineTo(cx + w * .12, yTop + w * .5);
    g.bezierCurveTo(cx + w * .2, yTop + w * .42, cx + w * .48, yTop + w * .4, cx + w * .5, yTop + w * .05);
    g.closePath(); g.fill();
    g.fillStyle = F.goldGrad(g, cx - w * .52, 0, cx + w * .52, 0);
    g.fillRect(cx - w * .53, yTop, w * 1.06, w * .06);
    g.fillRect(cx - w * .16, yTop + w * .47, w * .32, w * .05);
    g.restore();
    // the arrangement
    var R = w * .25, rnd = F.RNG(seed);
    var items = [];
    for (var i = 0; i < 7; i++) items.push(['leaf', cx + (rnd() - .5) * w * 1.1, yTop - w * .05 + rnd() * w * .15, w * (.22 + rnd() * .1), (rnd() < .5 ? Math.PI : 0) + (rnd() - .5) * 1.4]);
    items.push(['euc', cx - w * .45, yTop + w * .02, w * .5, 2.6]); items.push(['euc', cx + w * .45, yTop + w * .05, w * .5, .45]);
    items.push(['hyd', cx - w * .38, yTop - w * .2, R * 1.05]); items.push(['hyd', cx + w * .36, yTop - w * .22, R]);
    items.push(['gyp', cx - w * .6, yTop - w * .1, w * .55, -.7]); items.push(['gyp', cx + w * .62, yTop - w * .05, w * .5, .7]);
    var roses = [[-.42, -.02, .85], [.42, 0, .82], [-.16, -.36, .95], [.2, -.4, .9], [0, -.08, 1.05], [-.5, -.32, .7], [.52, -.34, .72], [0, -.62, .8], [-.28, .08, .7], [.3, .1, .72]];
    roses.forEach(function (r, k) {
      var pal = mix[k % mix.length];
      items.push(['rose', cx + r[0] * w, yTop + r[1] * w, R * r[2], pal, { squash: .82 }]);
    });
    items.push(['gyp', cx - w * .2, yTop - w * .55, w * .45, -.3, 10]); items.push(['gyp', cx + w * .25, yTop - w * .58, w * .42, .3, 10]);
    F.cluster(g, items, seed);
  }

  /* ================================================================ PAGE 3 · palace hall */
  var ARCH = { x0: 236, x1: 844, ys: 520, ya: 150, yb: 1400 };
  function hall(g) {
    g.fillStyle = vgrad(g, 0, H, [[0, '#ddcbb2'], [.2, '#eadcc8'], [.55, '#efe4d4'], [.72, '#e2d0b8'], [1, '#d6c1a4']]);
    g.fillRect(0, 0, W, H);
    // carved frieze along the top
    g.save();
    g.fillStyle = vgrad(g, 0, 120, [[0, '#d7c4a8'], [1, '#e9dcc9']]); g.fillRect(0, 0, W, 120);
    for (var x = -40; x < W + 60; x += 64) {
      (function (x) {
        emboss(g, function () {
          g.moveTo(x, 60); g.quadraticCurveTo(x + 16, 30, x + 32, 60); g.quadraticCurveTo(x + 48, 90, x + 64, 60);
          g.moveTo(x, 60); g.quadraticCurveTo(x + 16, 90, x + 32, 60); g.quadraticCurveTo(x + 48, 30, x + 64, 60);
        }, 5, 'rgba(255,250,240,.85)', 'rgba(130,104,72,.45)', '#e8dbc7');
      })(x);
    }
    emboss(g, function () { g.moveTo(0, 118); g.lineTo(W, 118); }, 8, 'rgba(255,250,240,.9)', 'rgba(130,104,72,.5)', '#eadcc8');
    g.restore();
    // spandrel ornament: big carved rosettes either side of the arch
    [[130, 300], [950, 300]].forEach(function (p) {
      for (var k = 0; k < 8; k++) {
        (function (a) {
          emboss(g, function () { g.ellipse(p[0] + Math.cos(a) * 34, p[1] + Math.sin(a) * 34, 30, 13, a, 0, TAU); }, 4, 'rgba(255,250,240,.8)', 'rgba(130,104,72,.35)', '#e6d8c3');
        })(k / 8 * TAU);
      }
      emboss(g, function () { g.arc(p[0], p[1], 16, 0, TAU); }, 5, 'rgba(255,250,240,.9)', 'rgba(130,104,72,.4)', '#ecdfcc');
    });
    // arch mouldings (outermost first)
    var A = ARCH;
    [[-58, '#d9c7ad'], [-44, '#efe3d1'], [-34, '#d2bea2'], [-22, '#f3e9da']].forEach(function (m) {
      g.beginPath(); pointedArch(g, A.x0 + m[0], A.x1 - m[0], A.ys, A.ya + m[0], A.yb); g.closePath();
      g.fillStyle = m[1]; g.fill();
    });
    // gilded fillet in the moulding
    g.save(); g.beginPath(); pointedArch(g, A.x0 - 28, A.x1 + 28, A.ys, A.ya - 28, A.yb);
    g.strokeStyle = F.goldGrad(g, A.x0, 0, A.x1, 0); g.lineWidth = 4; g.stroke(); g.restore();
    // reveal (the thickness of the arch) in shadow
    g.beginPath(); pointedArch(g, A.x0, A.x1, A.ys, A.ya, A.yb); g.closePath();
    g.fillStyle = hgrad(g, A.x0, A.x1, [[0, '#cdb89a'], [.12, '#dccbb2'], [.88, '#d7c4a8'], [1, '#c3ab8b']]); g.fill();
    // the corridor beyond: nested arches receding to a bright end
    var vx = 540, vy = 900;
    for (var k = 1; k <= 6; k++) {
      var s = Math.pow(.8, k), e = function (x) { return vx + (x - vx) * s; }, f = function (y) { return vy + (y - vy) * s; };
      var x0 = e(A.x0 + 40), x1 = e(A.x1 - 40), ys = f(A.ys), ya = f(A.ya + 40), yb = f(A.yb);
      var t = k / 6;
      g.beginPath(); pointedArch(g, x0 - 24 * s, x1 + 24 * s, ys, ya - 24 * s, yb); g.closePath();
      g.fillStyle = rgba(mixc(hex('#d8c6ab'), hex('#f6eee2'), t * .9)); g.fill();
      g.beginPath(); pointedArch(g, x0, x1, ys, ya, yb); g.closePath();
      g.fillStyle = rgba(mixc(hex('#e8dccb'), hex('#fbf6ee'), t)); g.fill();
    }
    // light at the end of the corridor (and to keep the text calm)
    g.save(); g.beginPath(); pointedArch(g, A.x0, A.x1, A.ys, A.ya, A.yb); g.closePath(); g.clip();
    g.fillStyle = radial(g, vx, 860, 40, 520, [[0, 'rgba(255,253,246,.95)'], [.45, 'rgba(255,250,238,.7)'], [1, 'rgba(255,248,232,0)']]);
    g.fillRect(0, 0, W, H);
    // corridor floor
    g.beginPath(); g.moveTo(A.x0, A.yb); g.lineTo(vx - 40, vy + 70); g.lineTo(vx + 40, vy + 70); g.lineTo(A.x1, A.yb); g.closePath();
    g.fillStyle = vgrad(g, vy + 70, A.yb, [[0, 'rgba(250,244,234,.8)'], [1, 'rgba(226,210,186,.9)']]); g.fill();
    g.strokeStyle = 'rgba(150,126,96,.16)'; g.lineWidth = 1.2;
    for (var j = -6; j <= 6; j++) { g.beginPath(); g.moveTo(vx + j * 6, vy + 70); g.lineTo(vx + j * 55, A.yb); g.stroke(); }
    g.restore();
    // steps up to the arch
    var st = [[1400, 1428, '#f6eee2', '#cdb89b'], [1428, 1460, '#f3e9db', '#c6b093']];
    st.forEach(function (s2, i) {
      var ext = 40 + i * 40;
      g.fillStyle = vgrad(g, s2[0], s2[1], [[0, s2[2]], [1, s2[3]]]);
      g.fillRect(A.x0 - ext, s2[0], A.x1 - A.x0 + ext * 2, s2[1] - s2[0]);
      g.fillStyle = 'rgba(255,252,246,.9)'; g.fillRect(A.x0 - ext, s2[0], A.x1 - A.x0 + ext * 2, 3);
    });
    // wall panels left/right of the arch (behind the columns)
    // floor
    marble(g, 1460, 540, 1180, 31);
    // contact shadow where the wall meets the floor
    g.fillStyle = vgrad(g, 1452, 1500, [[0, 'rgba(90,60,30,.28)'], [1, 'rgba(90,60,30,0)']]); g.fillRect(0, 1452, A.x0 - 80, 48); g.fillRect(A.x1 + 80, 1452, W, 48);
    noiseFill(g, 0, 0, W, H, 5, 7);
  }

  function hallColumns(g) {
    column(g, 232, 520, 1470, 84, 1);
    column(g, 848, 520, 1470, 84, -1);
    // reflections in the polished floor
    g.save(); g.globalAlpha = .18; g.translate(0, 1470 * 2); g.scale(1, -1);
    g.beginPath(); g.rect(0, 1470, W, 300); g.clip();
    column(g, 232, 520, 1470, 84, 1); column(g, 848, 520, 1470, 84, -1);
    g.restore();
    g.save(); g.globalCompositeOperation = 'destination-out';
    g.fillStyle = vgrad(g, 1470, 1700, [[0, 'rgba(0,0,0,.2)'], [1, 'rgba(0,0,0,1)']]); g.fillRect(0, 1470, W, 300);
    g.restore();
  }

  function hallChand(g) { F.chandelier(g, 540, 40, 360, 21); }

  function hallCurtains(g) {
    curtain(g, -1, { top: 330, tieY: 1010, tieX: 196, botX: 250, folds: 6, seed: 4, drape: 1.8 });
  }

  function hallFlowers(g) {
    var W1 = F.PAL;
    // top corners over the curtains
    var tl = [];
    tl.push(['euc', 120, 330, 230, 1.1], ['leaf', 300, 180, 110, .5], ['leaf', 150, 380, 100, 1.4]);
    tl.push(['hyd', 120, 90, 110], ['hyd', 290, 50, 90], ['hyd', 70, 250, 90]);
    tl.push(['gyp', 360, 170, 190, .9], ['gyp', 200, 330, 170, 2.2]);
    tl.push(['rose', 200, 170, 86, 'white'], ['rose', 340, 80, 62, 'cream'], ['rose', 110, 300, 62, 'white'], ['rose', 290, 250, 52, 'wine'], ['rose', 60, 130, 74, 'cream'], ['rose', 400, 10, 50, 'white']);
    tl.push(['gyp', 300, 320, 140, 1.6, 12], ['bud', 360, 230, 22, 'wine', .5]);
    g.save(); F.cluster(g, tl, 41); g.restore();
    // urn on its pedestal in front of the column
    urn(g, 222, 1270, 270, 51, ['white', 'wine', 'cream', 'white', 'wine']);
    // lanterns on the floor
    F.lantern(g, 390, 1530, 150, 3);
    F.lantern(g, 215, 1800, 250, 5);
    // petals scattered on the floor
    var pr = F.RNG(77), pet = [];
    for (var i = 0; i < 40; i++) {
      var y = 1500 + Math.pow(pr(), .8) * 400, x = 110 + pr() * 420;
      pet.push(['petal', x, y, 9 + (y - 1500) / 420 * 12 + pr() * 4, pr() * TAU, pr() < .82 ? 'wine' : 'white']);
    }
    F.cluster(g, pet, 78);
  }

  /* ================================================================ PAGE 4 · save the date */
  function dateBack(g) {
    g.fillStyle = vgrad(g, 0, H, [[0, '#e7dac7'], [.4, '#efe5d6'], [1, '#e3d4bf']]);
    g.fillRect(0, 0, W, H);
    // carved lattice in the corners above the arch
    g.save();
    g.beginPath(); g.rect(0, 0, W, 700); g.clip();
    for (var y = 20; y < 700; y += 56) for (var x = (y / 56) % 2 ? 28 : 0; x < W; x += 56) {
      (function (x, y) {
        emboss(g, function () { g.moveTo(x, y - 18); g.lineTo(x + 18, y); g.lineTo(x, y + 18); g.lineTo(x - 18, y); g.closePath(); }, 3, 'rgba(255,250,240,.7)', 'rgba(130,104,72,.25)', '#e8dccb');
      })(x, y);
    }
    g.restore();
    // pilasters at the edges
    [[0, 110], [W - 110, W]].forEach(function (p, i) {
      g.fillStyle = hgrad(g, p[0], p[1], i ? [[0, '#d9c8ae'], [.3, '#f4ebde'], [1, '#e1d1ba']] : [[0, '#e1d1ba'], [.7, '#f4ebde'], [1, '#d9c8ae']]);
      g.fillRect(p[0], 0, p[1] - p[0], H);
      g.fillStyle = F.goldGrad(g, p[0], 0, p[1], 0); g.fillRect(p[0], 600, p[1] - p[0], 6);
    });
    // the big arch panel (raised frame, recessed field)
    var x0 = 140, x1 = 940, ys = 640, ya = 70, yb = H + 40;
    [[-40, '#d8c6ab'], [-28, '#f4ebdf'], [-18, '#cdb89a'], [-8, '#f8f1e6']].forEach(function (m) {
      g.beginPath(); ogee(g, x0 + m[0], x1 - m[0], ys, ya + m[0] * 1.2, yb); g.closePath(); g.fillStyle = m[1]; g.fill();
    });
    g.beginPath(); ogee(g, x0, x1, ys, ya, yb); g.closePath();
    g.fillStyle = vgrad(g, ya, H, [[0, '#f1e8da'], [.4, '#f7f0e5'], [1, '#ede2d1']]); g.fill();
    // inner shadow along the top of the recess
    g.save(); g.beginPath(); ogee(g, x0, x1, ys, ya, yb); g.closePath(); g.clip();
    g.shadowColor = 'rgba(110,80,50,.35)'; g.shadowBlur = 30; g.shadowOffsetY = 14;
    g.beginPath(); g.rect(-100, -100, W + 200, H + 200); ogee(g, x0, x1, ys, ya, yb); g.closePath();
    g.fillStyle = '#e8dccb'; g.fill('evenodd');
    g.restore();
    g.save(); g.beginPath(); ogee(g, x0 - 28, x1 + 28, ys, ya - 34, yb);
    g.strokeStyle = F.goldGrad(g, x0, 0, x1, 0); g.lineWidth = 3.5; g.stroke(); g.restore();
    // soft light in the field
    g.fillStyle = radial(g, 540, 860, 30, 620, [[0, 'rgba(255,253,247,.85)'], [1, 'rgba(255,253,247,0)']]);
    g.fillRect(0, 0, W, H);
    // base moulding + step
    g.fillStyle = vgrad(g, 1800, 1840, [[0, '#f6eee2'], [1, '#cfbb9e']]); g.fillRect(0, 1800, W, 40);
    marble(g, 1840, 540, 1700, 61);
    noiseFill(g, 0, 0, W, H, 9, 6);
  }
  function dateFlowersA(g) {
    var it = [];
    it.push(['euc', 40, 470, 300, 1.2], ['euc', 420, 200, 260, .2], ['leaf', 330, 330, 130, .8], ['leaf', 160, 500, 120, 1.5], ['leaf', 470, 90, 110, -.2]);
    it.push(['hyd', 120, 110, 130], ['hyd', 330, 40, 110], ['hyd', 30, 330, 110]);
    it.push(['gyp', 470, 260, 260, 1.0], ['gyp', 230, 470, 240, 2.5], ['gyp', 520, 120, 200, .5]);
    it.push(['rose', 200, 220, 110, 'white'], ['rose', 400, 110, 84, 'cream'], ['rose', 80, 420, 80, 'white'], ['rose', 340, 330, 70, 'wine'], ['rose', 30, 190, 92, 'cream'], ['rose', 520, 20, 70, 'white'], ['rose', 230, 420, 60, 'wine']);
    it.push(['gyp', 380, 420, 170, 1.8, 12], ['bud', 470, 330, 28, 'wine', .7], ['bud', 300, 520, 26, 'white', 1.2]);
    F.cluster(g, it, 61);
  }
  function dateFlowersB(g) {
    var it = [];
    var ox = W, oy = H;
    function P(x, y) { return [ox - x, oy - y]; }
    var a = [['euc', 60, 520, 320, -2.0], ['euc', 470, 160, 280, 3.4], ['leaf', 360, 360, 140, 3.9], ['leaf', 170, 560, 130, 4.6], ['leaf', 520, 60, 120, 3.0],
      ['hyd', 130, 140, 140], ['hyd', 360, 70, 115], ['hyd', 40, 360, 120],
      ['gyp', 500, 300, 270, -2.2], ['gyp', 250, 520, 250, -.6], ['gyp', 560, 140, 210, -2.6],
      ['rose', 210, 250, 116, 'wine'], ['rose', 420, 130, 88, 'white'], ['rose', 90, 450, 84, 'wine'], ['rose', 360, 360, 74, 'cream'], ['rose', 40, 220, 96, 'white'], ['rose', 560, 40, 72, 'wine'], ['rose', 250, 460, 64, 'white'],
      ['gyp', 400, 460, 180, -1.4, 12], ['bud', 500, 360, 30, 'wine', -2.4], ['bud', 320, 560, 26, 'wine', -1.8]];
    a.forEach(function (x) { var c = x.slice(); var p = P(x[1], x[2]); c[1] = p[0]; c[2] = p[1]; it.push(c); });
    F.cluster(g, it, 62);
  }
  function dateLanterns(g) {
    F.lantern(g, 235, 1830, 430, 7);
    F.lantern(g, 400, 1840, 300, 8);
    var pr = F.RNG(5), pet = [];
    for (var i = 0; i < 26; i++) pet.push(['petal', 140 + pr() * 460, 1800 + pr() * 60, 10 + pr() * 6, pr() * TAU, pr() < .7 ? 'wine' : 'white']);
    F.cluster(g, pet, 6);
  }
  function dateBow(g) {
    F.ribbon(g, -20, W + 20, 330, 58, 10);
    F.bow(g, 540, 330, 190, { tail: 1.25 });
    if (IMG.seal) { var s = 220; g.drawImage(IMG.seal, 540 - s / 2, 330 - s / 2 - 4, s, s); }
  }

  /* ================================================================ PAGE 5 · thank you */
  function framePath(g, inset, topY, shoulder) {
    var x0 = inset, x1 = W - inset, yb = H - inset;
    g.moveTo(x0, yb); g.lineTo(x0, topY + shoulder);
    g.bezierCurveTo(x0, topY + shoulder * .35, 300, topY + shoulder * .25, 430, topY + shoulder * .12);
    g.quadraticCurveTo(500, topY, 540, topY - 20);
    g.quadraticCurveTo(580, topY, 650, topY + shoulder * .12);
    g.bezierCurveTo(780, topY + shoulder * .25, x1, topY + shoulder * .35, x1, topY + shoulder);
    g.lineTo(x1, yb); g.closePath();
  }
  function frameCurve(inset, topY, shoulder) {
    // the same outline as framePath, as points
    var pts = [], x0 = inset, x1 = W - inset, yb = H - inset;
    function bez(p0, p1, p2, p3, n) { for (var i = 1; i <= n; i++) { var t = i / n, u = 1 - t; pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); } }
    function quad(p0, p1, p2, n) { for (var i = 1; i <= n; i++) { var t = i / n, u = 1 - t; pts.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]); } }
    function line(p0, p1, n) { for (var i = 1; i <= n; i++) { var t = i / n; pts.push([lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t)]); } }
    pts.push([x0, yb]);
    line([x0, yb], [x0, topY + shoulder], 80);
    bez([x0, topY + shoulder], [x0, topY + shoulder * .35], [300, topY + shoulder * .25], [430, topY + shoulder * .12], 40);
    quad([430, topY + shoulder * .12], [500, topY], [540, topY - 20], 14);
    quad([540, topY - 20], [580, topY], [650, topY + shoulder * .12], 14);
    bez([650, topY + shoulder * .12], [780, topY + shoulder * .25], [x1, topY + shoulder * .35], [x1, topY + shoulder], 40);
    line([x1, topY + shoulder], [x1, yb], 80);
    line([x1, yb], [x0, yb], 60);
    var L = [0]; for (var i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts: pts, len: L };
  }
  function along(C, s) {
    var L = C.len, P = C.pts, lo = 0, hi = L.length - 1;
    s = ((s % L[hi]) + L[hi]) % L[hi];
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (L[m] < s) lo = m; else hi = m; }
    var t = (s - L[lo]) / (L[hi] - L[lo] || 1), p = P[lo], q = P[hi];
    var dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1;
    return { x: lerp(p[0], q[0], t), y: lerp(p[1], q[1], t), tx: dx / d, ty: dy / d };
  }
  function thxBack(g) {
    // warm glowing cream (the frame + curtains sit on the next layer)
    g.fillStyle = vgrad(g, 0, H, [[0, '#ead9c0'], [.5, '#f3e7d4'], [1, '#e8d6bb']]);
    g.fillRect(0, 0, W, H);
    g.fillStyle = radial(g, 540, 940, 60, 860, [[0, 'rgba(255,253,248,1)'], [.5, 'rgba(255,248,236,.72)'], [1, 'rgba(255,244,226,0)']]);
    g.fillRect(0, 0, W, H);
    noiseFill(g, 0, 0, W, H, 13, 5);
  }
  function lacedFrame(g) {
    var inset = 170, topY = 210, sh = 220;
    var oIn = inset - 46, iIn = inset + 22;
    g.save();
    g.shadowColor = 'rgba(80,50,20,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
    g.beginPath(); framePath(g, oIn, topY - 46, sh + 26); framePath(g, iIn, topY + 26, sh - 18);
    g.fillStyle = vgrad(g, 0, H, [[0, '#e6d4ae'], [.5, '#efe0c1'], [1, '#e0caa2']]);
    g.fill('evenodd');
    g.restore();
    g.save();
    g.beginPath(); framePath(g, oIn, topY - 46, sh + 26); framePath(g, iIn, topY + 26, sh - 18); g.clip('evenodd');
    for (var y = 0; y < H; y += 20) for (var x = (y / 20) % 2 ? 10 : 0; x < W; x += 20) {
      g.fillStyle = 'rgba(255,250,236,.6)'; g.beginPath(); g.arc(x, y, 5.5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(150,118,70,.32)'; g.beginPath(); g.arc(x + 1.1, y + 1.5, 2.2, 0, TAU); g.fill();
    }
    g.restore();
    g.save();
    [[oIn, topY - 46, sh + 26, 6], [iIn, topY + 26, sh - 18, 5]].forEach(function (o) {
      g.beginPath(); framePath(g, o[0], o[1], o[2]);
      g.shadowColor = 'rgba(90,60,20,.45)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
      g.strokeStyle = F.goldGrad(g, 0, 0, W, H); g.lineWidth = o[3]; g.stroke();
    });
    g.restore();
    var C = frameCurve(inset - 12, topY - 10, sh + 4), total = C.len[C.len.length - 1];
    var nS = Math.round(total / 110);
    for (var i = 0; i < nS; i++) {
      var p = along(C, i / nS * total), a = Math.atan2(p.ty, p.tx);
      g.save(); g.translate(p.x, p.y); g.rotate(a);
      g.shadowColor = 'rgba(90,60,20,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 2;
      g.strokeStyle = F.goldGrad(g, -30, -20, 30, 20); g.lineWidth = 4.5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-46, 0); g.bezierCurveTo(-37, -22, -10, -22, -6, -7); g.arc(-13, -7, 7, 0, Math.PI * 1.5); g.stroke();
      g.beginPath(); g.moveTo(46, 0); g.bezierCurveTo(37, 22, 10, 22, 6, 7); g.arc(13, 7, 7, Math.PI, Math.PI * 2.5); g.stroke();
      g.restore();
      pearl(g, p.x, p.y, 8.5);
    }
    [[iIn + 16, topY + 44, sh - 26, 6.5, 18], [oIn - 16, topY - 64, sh + 36, 6.5, 18]].forEach(function (o) {
      var C2 = frameCurve(o[0], o[1], o[2]), T = C2.len[C2.len.length - 1], n = Math.round(T / o[4]);
      for (var k = 0; k < n; k++) { var q = along(C2, k / n * T); if (q.y < H + 20) pearl(g, q.x, q.y, o[3]); }
    });
  }
  function thxCurtains(g) {
    // velvet hanging behind the lace frame, gathered high at the sides
    curtain(g, -1, { top: 400, tieY: 700, tieX: 120, botX: 190, folds: 6, seed: 14, drape: 1.3, tie: false });
    curtain(g, 1, { top: 400, tieY: 700, tieX: 120, botX: 190, folds: 6, seed: 15, drape: 1.3, tie: false });
    lacedFrame(g);
  }
  function thxFlowers(g) {
    var tl = [['euc', 150, 380, 240, 1.15], ['leaf', 330, 250, 110, .7], ['leaf', 180, 440, 100, 1.5],
      ['hyd', 150, 120, 115], ['hyd', 330, 60, 95], ['hyd', 90, 300, 95],
      ['gyp', 430, 200, 210, .9], ['gyp', 230, 400, 190, 2.3],
      ['rose', 230, 210, 96, 'cream'], ['rose', 390, 110, 72, 'white'], ['rose', 140, 360, 70, 'cream'], ['rose', 330, 310, 60, 'wine'], ['rose', 80, 170, 80, 'white'], ['rose', 470, 30, 56, 'wine'], ['rose', 230, 370, 50, 'wine'],
      ['gyp', 360, 380, 150, 1.7, 12], ['bud', 430, 290, 24, 'wine', .6]];
    F.cluster(g, tl, 91);
    var bl = [['leaf', 250, 1790, 120, -.6], ['euc', 140, 1720, 210, -.9], ['hyd', 150, 1850, 100], ['rose', 260, 1850, 80, 'wine'], ['rose', 140, 1770, 64, 'cream'], ['gyp', 340, 1860, 170, -.7]];
    F.cluster(g, bl, 93);
  }
  function thxRibbon(g) {
    F.ribbon(g, -20, W + 20, 330, 60, 8);
    if (IMG.sealgroup) {
      // the cover's seal with its V-cut tails, centred on the band
      var sw = 340, sc = sw / IMG.sealgroup.width, shh = IMG.sealgroup.height * sc;
      g.drawImage(IMG.sealgroup, 540 - sw / 2, 330 - 189.54 * sc, sw, shh);
    }
  }

  function both() { var fs = arguments; return function (g) { for (var i = 0; i < fs.length; i++) { g.save(); fs[i](g); g.restore(); } }; }
  // three layers per page: background (opaque), middle, front
  window.LAYERS = {
    hall: { w: W, h: H, draw: both(hall, hallColumns, hallChand) },
    curtains: { w: W, h: H, draw: hallCurtains },
    flowers: { w: W, h: H, draw: hallFlowers },
    dateback: { w: W, h: H, draw: dateBack },
    dateflowers: { w: W, h: H, draw: both(dateLanterns, dateFlowersA, dateFlowersB) },
    bow: { w: W, h: H, draw: dateBow },
    thxback: { w: W, h: H, draw: both(thxBack, thxCurtains) },
    thxflowers: { w: W, h: H, draw: thxFlowers },
    thxribbon: { w: W, h: H, draw: thxRibbon }
  };
})();
