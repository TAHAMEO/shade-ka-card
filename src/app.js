(function () {
  'use strict';

  /* ==================================================================
     Invitation details (edit here)
     ================================================================== */
  var CONFIG = {
    bride: 'Kainat', groom: 'Areeb',
    eventStart: '2026-12-30T13:00:00+05:00',
    eventEnd: '2026-12-30T17:00:00+05:00',
    title: 'Barat Ceremony — Kainat & Areeb',
    venue: 'Sultanat Marquee, Bahawalpur',
    details: 'Mr. & Mrs. Javed Buttar request the honour of your presence at the Barat ceremony of their beloved daughter Kainat Javed with Areeb Ali.',
    // R.S.V.P names are left off (as asked). Put names here to show them on the Save the Date page.
    rsvp: [],
    musicOnByDefault: true,
    // how long each page stays before turning by itself (after its text has finished)
    hold: [4000, 6000, 6500, 0]
  };

  /* ------------------------------------------------------------------ utils */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;
  var app = $('#app');
  var stage = $('#stage');

  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ------------------------------------------------------------------ guest personalisation */
  var guest = '';
  try {
    var qp = new URLSearchParams(location.search);
    guest = (qp.get('to') || qp.get('guest') || qp.get('name') || '').replace(/[+_]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 42);
  } catch (e) { guest = ''; }

  /* ------------------------------------------------------------------ artwork (inlined at build) */
  // the cover's artwork arrives first (so it can show while the rest downloads),
  // the story pages' artwork in a second call
  var assetsReady = new Promise(function (resolve) {
    var first = true;
    window.__setAssets = function (a) {
      Object.keys(a).forEach(function (k) {
        root.style.setProperty(k === 'bism' ? '--bism' : '--img-' + k, 'url("' + a[k] + '")');
      });
      if (!first) {
        // decode the page art in the background so the first turn is smooth
        Object.keys(a).forEach(function (k) { var img = new Image(); img.decoding = 'async'; img.src = a[k]; if (img.decode) img.decode().catch(function () { }); });
        return;
      }
      first = false;
      var need = ['doors', 'sealgroup', 'satin', 'inner'].filter(function (k) { return a[k]; });
      var left = need.length; if (!left) resolve();
      need.forEach(function (k) {
        var img = new Image(); img.decoding = 'async';
        var done = function () { if (--left <= 0) resolve(); };
        img.onload = img.onerror = done; img.src = a[k];
      });
      setTimeout(resolve, 2500);
    };
  });

  /* ==================================================================
     AUDIO — procedural harp + celesta (Pachelbel's Canon in D, public domain)
     ================================================================== */
  var Sound = (function () {
    var SR = 44100, ctx = null, master, musicBus, sfxBus, timer = null;
    var muted = !CONFIG.musicOnByDefault, musicOn = false, wasRunning = false;
    var bufs = {}, rendered = false, tick = 0, nextT = 0;
    var mtof = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

    var BPM = 64, Q = 60 / BPM, E = Q / 2;
    var CH = [[50, 0], [45, 0], [47, 1], [42, 1], [43, 0], [38, 0], [43, 0], [45, 0]];
    var V1 = [78, 76, 74, 73, 71, 69, 71, 73];
    var V2 = [74, 73, 71, 69, 67, 66, 67, 64];
    var V3 = [74, 78, 81, 79, 78, 74, 78, 76, 74, 71, 74, 81, 79, 83, 81, 79];
    var CHIME = [86, 90, 93, 98, 100, 102, 105];

    function newBuf(n) {
      try { return new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR }); }
      catch (e) { return ctx ? ctx.createBuffer(1, n, SR) : null; }
    }
    function harp(m) {
      var f = mtof(m), dur = m < 52 ? 4.4 : m < 66 ? 3.4 : 2.6, n = Math.floor(SR * dur);
      var b = newBuf(n); if (!b) return null;
      var out = b.getChannelData(0), N = Math.max(2, Math.round(SR / f - .5)), line = new Float32Array(N);
      var lp = 0, bright = m < 52 ? .28 : m < 66 ? .42 : .55, i, mean = 0;
      for (i = 0; i < N; i++) { lp += bright * ((Math.random() * 2 - 1) - lp); line[i] = lp; mean += lp; }
      mean /= N; for (i = 0; i < N; i++) line[i] -= mean;
      var decay = Math.pow(.001, 1 / (f * dur * .8)), idx = 0, peak = 0;
      for (i = 0; i < n; i++) {
        var a = line[idx], nx = idx + 1 === N ? 0 : idx + 1;
        line[idx] = decay * .5 * (a + line[nx]);
        out[i] = a; if (Math.abs(a) > peak) peak = Math.abs(a); idx = nx;
      }
      var fade = Math.floor(SR * .35);
      for (i = 0; i < fade; i++) out[n - 1 - i] *= i / fade;
      var k = .9 / (peak || 1); for (i = 0; i < n; i++) out[i] *= k;
      return b;
    }
    function bell(m) {
      var f = mtof(m), dur = m > 95 ? 1.6 : 2.8, n = Math.floor(SR * dur), b = newBuf(n); if (!b) return null;
      var out = b.getChannelData(0);
      var P = [[1, 1, 1.5], [2, .2, .7], [3, .07, .4], [4.16, .09, .25], [5.43, .04, .16]];
      var peak = 0, i, p;
      for (p = 0; p < P.length; p++) {
        var w = 2 * Math.PI * f * P[p][0] / SR, c = Math.cos(w), s = Math.sin(w), x = 1, y = 0, amp = P[p][1], dk = Math.exp(-1 / (P[p][2] * SR));
        if (f * P[p][0] > SR / 2.2) continue;
        for (i = 0; i < n; i++) { var nx2 = x * c - y * s; y = x * s + y * c; x = nx2; out[i] += amp * y; amp *= dk; }
      }
      var att = Math.floor(SR * .004);
      for (i = 0; i < n; i++) { if (i < att) out[i] *= i / att; if (Math.abs(out[i]) > peak) peak = Math.abs(out[i]); }
      var k = .85 / (peak || 1); for (i = 0; i < n; i++) out[i] *= k;
      return b;
    }
    // pre-render instrument samples in small slices so the page never stutters
    function prerender(done) {
      var jobs = [], seen = {};
      function add(kind, m) { var key = kind + m; if (!seen[key]) { seen[key] = 1; jobs.push([kind, m]); } }
      CH.forEach(function (c) { var t = c[1] ? 3 : 4; [c[0], c[0] + 7, c[0] + 12, c[0] + 12 + t].forEach(function (m) { add('h', m); }); });
      V1.forEach(function (m) { add('b', m); add('h', m - 12); });
      V2.forEach(function (m) { add('b', m); add('h', m - 12); });
      V3.forEach(function (m) { add('b', m); });
      CHIME.forEach(function (m) { add('b', m); });
      var idle = window.requestIdleCallback || function (cb) { return setTimeout(function () { cb({ timeRemaining: function () { return 8; } }); }, 16); };
      (function step(deadline) {
        var t0 = performance.now();
        while (jobs.length && (performance.now() - t0 < 10)) {
          var j = jobs.shift(); bufs[j[0] + j[1]] = j[0] === 'h' ? harp(j[1]) : bell(j[1]);
        }
        if (jobs.length) idle(step); else { rendered = true; if (done) done(); }
      })();
    }

    function makeIR(sec) {
      var n = Math.floor(ctx.sampleRate * sec), ir = ctx.createBuffer(2, n, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = ir.getChannelData(ch), lp = 0;
        for (var i = 0; i < n; i++) {
          var t = i / n; lp += .32 * ((Math.random() * 2 - 1) - lp);
          d[i] = lp * Math.pow(1 - t, 2.4) * (i < 500 ? i / 500 : 1);
        }
      }
      return ir;
    }

    function unlock() {
      if (ctx) return;
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = .01; comp.release.value = .3;
      master.connect(comp); comp.connect(ctx.destination);
      var rev = ctx.createConvolver(); rev.buffer = makeIR(3.6);
      var wet = ctx.createGain(); wet.gain.value = .55; rev.connect(wet); wet.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = .9;
      var dry = ctx.createGain(); dry.gain.value = .78; musicBus.connect(dry); dry.connect(master); musicBus.connect(rev);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master); sfxBus.connect(rev);
      try { var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) { }
      if (ctx.resume) ctx.resume();
      master.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
      if (!rendered) prerender();
    }

    function play(kind, m, t, vel, pan) {
      var b = bufs[kind + m]; if (!b || !ctx) return;
      var s = ctx.createBufferSource(); s.buffer = b;
      var g = ctx.createGain(); g.gain.value = vel * (kind === 'h' ? .3 : .2);
      s.connect(g);
      if (ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = clamp(pan == null ? (m - 64) / 34 : pan, -.8, .8); g.connect(p); p.connect(musicBus); }
      else g.connect(musicBus);
      s.start(Math.max(t, ctx.currentTime) + Math.random() * .01);
    }
    function pad(c, t, dur) {
      var third = c[1] ? 3 : 4, notes = [c[0] + 12, c[0] + 12 + third, c[0] + 19];
      notes.forEach(function (m) {
        [-7, 7].forEach(function (det) {
          var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
          var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 760; f.Q.value = .2;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.011, t + .9);
          g.gain.setValueAtTime(.011, t + dur - .1); g.gain.linearRampToValueAtTime(0, t + dur + 1.2);
          o.connect(f); f.connect(g); g.connect(musicBus);
          o.start(t); o.stop(t + dur + 1.3);
        });
      });
    }
    function schedule() {
      if (!ctx || ctx.state !== 'running') return;
      while (nextT < ctx.currentTime + .3) {
        var k = tick, ci = Math.floor(k / 4) % 8, w = k % 4, cyc = Math.floor(k / 32), c = CH[ci], third = c[1] ? 3 : 4;
        var part = cyc === 0 ? 0 : 1 + ((cyc - 1) % 3);
        var arp = [c[0], c[0] + 7, c[0] + 12, c[0] + 12 + third];
        play('h', arp[w], nextT, w === 0 ? .95 : .62, [-.35, -.1, .15, .35][w]);
        if (w === 0) {
          pad(c, nextT, 4 * E);
          if (part === 1) play('b', V1[ci], nextT, .62);
          if (part === 2) { play('b', V2[ci], nextT, .55); play('h', V1[ci] - 12, nextT + .02, .42, .25); }
          if (part === 3) play('h', V2[ci] - 12, nextT + .02, .36, -.25);
        }
        if (part === 3 && (w === 0 || w === 2)) play('b', V3[ci * 2 + w / 2], nextT, .5);
        nextT += E; tick++;
      }
    }
    function startMusic() {
      if (!ctx || musicOn) return;
      var go = function () {
        musicOn = true; nextT = ctx.currentTime + .15; tick = 0;
        timer = setInterval(schedule, 60); schedule();
      };
      if (rendered) go(); else prerender(go);
    }
    function setMuted(m) {
      muted = m;
      if (!ctx) return;
      var t = ctx.currentTime;
      master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t);
      if (m) { master.gain.linearRampToValueAtTime(0, t + .4); setTimeout(function () { if (muted && ctx.state === 'running') ctx.suspend(); }, 450); }
      else { if (ctx.resume) ctx.resume(); master.gain.linearRampToValueAtTime(1, t + .8); }
    }
    function noise(sec) {
      var n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b;
    }
    function crack() {
      if (!ctx) return; var t = ctx.currentTime + .01;
      var s = ctx.createBufferSource(); s.buffer = noise(.14);
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = .8;
      var g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.42, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .12);
      s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(t);
      var o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + .2);
      var og = ctx.createGain(); og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(.5, t + .012); og.gain.exponentialRampToValueAtTime(.0001, t + .3);
      o.connect(og); og.connect(sfxBus); o.start(t); o.stop(t + .32);
    }
    function whoosh() {
      if (!ctx) return; var t = ctx.currentTime + .03;
      var s = ctx.createBufferSource(); s.buffer = noise(2.4);
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .6;
      lp.frequency.setValueAtTime(220, t); lp.frequency.exponentialRampToValueAtTime(1500, t + 1); lp.frequency.exponentialRampToValueAtTime(260, t + 2.3);
      var g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.13, t + .8); g.gain.exponentialRampToValueAtTime(.0001, t + 2.3);
      s.connect(lp); lp.connect(g); g.connect(sfxBus); s.start(t);
    }
    function chime() {
      if (!ctx) return; var t = ctx.currentTime + .2;
      [86, 90, 93, 98].forEach(function (m, i) { play('b', m, t + i * .09, .55, -.4 + i * .27); });
      for (var i = 0; i < 6; i++) play('b', CHIME[(i * 3) % CHIME.length], t + .55 + i * .14 + Math.random() * .05, .22, rand(-.7, .7));
    }
    function page() {
      if (!ctx) return; var t = ctx.currentTime + .02;
      var s = ctx.createBufferSource(); s.buffer = noise(1.3);
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = .7;
      bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(2800, t + .5); bp.frequency.exponentialRampToValueAtTime(600, t + 1.15);
      var g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.075, t + .4); g.gain.exponentialRampToValueAtTime(.0001, t + 1.2);
      s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(t);
    }
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) { wasRunning = ctx.state === 'running'; if (wasRunning) ctx.suspend(); }
      else if (wasRunning && !muted) { ctx.resume(); }
    });
    return {
      prerender: prerender, unlock: unlock, startMusic: startMusic, crack: crack, whoosh: whoosh, chime: chime, page: page,
      toggle: function () { setMuted(!muted); return muted; }, isMuted: function () { return muted; }
    };
  })();

  /* ==================================================================
     FX — rose petals (tumbling in 3D), gold dust, sparkles (one canvas)
     ================================================================== */
  var FX = (function () {
    var cv = $('#fx'), cx = cv.getContext('2d');
    var W = 0, H = 0, DPR = 1, last = 0, running = false;
    var dust = [], petals = [], sparks = [];
    var target = 0, mode = 'ivory', sprites = { wine: [], ivory: [], glow: null, star: null };

    var ox = 0, oy = 0;
    function resize() {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      var r = app.getBoundingClientRect();
      W = r.width; H = r.height; ox = r.left; oy = r.top;
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    }
    function sprite(w, h, draw) { var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
    function petalSprite(c0, c1, vein) {
      return sprite(48, 56, function (g, w, h) {
        g.translate(w / 2, h / 2);
        var gr = g.createRadialGradient(-w * .1, h * .3, 2, 0, 0, h * .66); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
        g.fillStyle = gr; g.beginPath();
        g.moveTo(0, h * .46);
        g.bezierCurveTo(w * .62, h * .22, w * .5, -h * .47, w * .1, -h * .44);
        g.quadraticCurveTo(0, -h * .36, -w * .12, -h * .45);
        g.bezierCurveTo(-w * .52, -h * .45, -w * .6, h * .2, 0, h * .46);
        g.fill();
        g.strokeStyle = vein; g.lineWidth = 1.1; g.beginPath();
        g.moveTo(0, h * .38); g.quadraticCurveTo(w * .07, 0, -w * .02, -h * .3); g.stroke();
        var sh = g.createLinearGradient(-w / 2, 0, w / 2, 0); sh.addColorStop(0, 'rgba(0,0,0,.18)'); sh.addColorStop(.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(255,255,255,.12)');
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(-w / 2, -h / 2, w, h);
      });
    }
    function makeSprites() {
      [['#a8283d', '#5e0d1a'], ['#8e1d2f', '#4c0913'], ['#b8364b', '#6d1222'], ['#7a1526', '#3e0710']].forEach(function (c) {
        sprites.wine.push(petalSprite(c[0], c[1], 'rgba(255,190,200,.22)'));
      });
      [['#fffdf8', '#eadbc4'], ['#fffaf4', '#f1d9cf'], ['#ffffff', '#e8e0d2']].forEach(function (c) {
        sprites.ivory.push(petalSprite(c[0], c[1], 'rgba(255,255,255,.6)'));
      });
      sprites.glow = sprite(64, 64, function (g, w) {
        var gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        gr.addColorStop(0, 'rgba(255,250,236,1)'); gr.addColorStop(.2, 'rgba(255,226,176,.8)'); gr.addColorStop(.5, 'rgba(226,180,120,.22)'); gr.addColorStop(1, 'rgba(226,180,120,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, w);
      });
      sprites.star = sprite(64, 64, function (g, w) {
        g.translate(w / 2, w / 2);
        var gr = g.createRadialGradient(0, 0, 0, 0, 0, w / 2); gr.addColorStop(0, 'rgba(255,255,252,1)'); gr.addColorStop(.3, 'rgba(255,232,196,.9)'); gr.addColorStop(1, 'rgba(255,214,160,0)');
        g.fillStyle = gr; g.beginPath();
        for (var i = 0; i < 4; i++) {
          var a = i * Math.PI / 2;
          g.lineTo(Math.cos(a) * w * .5, Math.sin(a) * w * .5);
          g.lineTo(Math.cos(a + Math.PI / 4) * w * .085, Math.sin(a + Math.PI / 4) * w * .085);
        }
        g.closePath(); g.fill();
      });
    }
    function pickSprite() {
      var set = mode === 'wine' ? sprites.wine : mode === 'ivory' ? sprites.ivory : (Math.random() < .55 ? sprites.wine : sprites.ivory);
      return set[(Math.random() * set.length) | 0];
    }
    function newPetal(top) {
      var s = rand(12, 22) * (W > 700 ? 1.2 : 1);
      return {
        img: pickSprite(), s: s, z: rand(.6, 1.25),
        x: rand(-20, W + 20), y: top ? rand(-H * .3, -24) : rand(-H * .2, H * .9),
        vy: rand(36, 70), vx: rand(-12, 16), sway: rand(12, 36), sf: rand(.5, 1.3), sp: rand(0, 6.28),
        rot: rand(0, 6.28), vr: rand(-1.3, 1.3), flip: rand(0, 6.28), vf: rand(1.4, 3.4), tilt: rand(0, 6.28), vt: rand(.8, 2.2), a: rand(.85, 1)
      };
    }
    function setPetals(n, m) {
      mode = m || mode;
      target = reduced ? Math.min(n, 5) : Math.round(n * (W < 700 ? 1 : 1.5));
      // refresh colours of the petals still in the air, gradually
      petals.forEach(function (p) { if (Math.random() < .6) p.img = pickSprite(); });
    }
    function shower(n, m) {
      if (m) mode = m;
      n = reduced ? 6 : n;
      for (var i = 0; i < n; i++) petals.push(newPetal(i > n * .35));
    }
    function burst(x, y, n, power) {
      n = reduced ? Math.min(n, 20) : n;
      for (var i = 0; i < n; i++) {
        var a = rand(0, Math.PI * 2), v = rand(.25, 1) * (power || 420);
        sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rand(30, 120), life: rand(.9, 2), t: 0, s: rand(4, 12), star: Math.random() < .5, g: rand(50, 140), drag: rand(1.8, 3) });
      }
    }
    function trail(x, y) {
      if (sparks.length > 160) return;
      sparks.push({ x: x + rand(-5, 5), y: y + rand(-5, 5), vx: rand(-30, 30), vy: rand(-40, 14), life: rand(.45, .8), t: 0, s: rand(4, 9), star: Math.random() < .6, g: 40, drag: 2.6 });
    }
    function frame(now) {
      if (!running) return;
      var dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cx.clearRect(0, 0, W, H);
      var i, p;
      cx.globalCompositeOperation = 'lighter';
      for (i = 0; i < dust.length; i++) {
        p = dust[i]; p.y += p.vy * dt; p.x += p.vx * dt; p.tw += p.ts * dt;
        if (p.y < -10) { p.y = H + 10; p.x = rand(0, W); }
        cx.globalAlpha = p.a * (.35 + .65 * Math.sin(p.tw) * Math.sin(p.tw));
        cx.drawImage(sprites.glow, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
      }
      for (i = sparks.length - 1; i >= 0; i--) {
        p = sparks[i]; p.t += dt;
        if (p.t > p.life) { sparks.splice(i, 1); continue; }
        var k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        var lf = 1 - p.t / p.life;
        cx.globalAlpha = Math.min(1, lf * 1.6) * (.6 + .4 * Math.sin(p.t * 18 + p.x));
        var sz = p.s * (p.star ? 1.4 : 1) * (.5 + .5 * lf);
        cx.drawImage(p.star ? sprites.star : sprites.glow, p.x - sz, p.y - sz, sz * 2, sz * 2);
      }
      cx.globalCompositeOperation = 'source-over';
      for (i = petals.length - 1; i >= 0; i--) {
        p = petals[i];
        p.sp += p.sf * dt; p.rot += p.vr * dt; p.flip += p.vf * dt; p.tilt += p.vt * dt;
        p.y += p.vy * p.z * dt; p.x += (p.vx + Math.sin(p.sp) * p.sway) * p.z * dt;
        if (p.y > H + 40) {
          if (petals.length > target) { petals.splice(i, 1); continue; }
          petals[i] = newPetal(true); continue;
        }
        // tumbling in 3D: squash on two axes, darker when the back faces us
        var fx = Math.cos(p.flip), fy = .55 + .45 * Math.cos(p.tilt);
        cx.globalAlpha = p.a;
        cx.setTransform(DPR, 0, 0, DPR, 0, 0);
        cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale((Math.abs(fx) * .9 + .1) * p.z, fy * p.z);
        cx.drawImage(p.img, -p.s / 2, -p.s * .58, p.s, p.s * 1.16);
        if (fx < 0) { cx.globalAlpha = p.a * .25 * -fx; cx.globalCompositeOperation = 'source-atop'; }
        cx.globalCompositeOperation = 'source-over';
      }
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }
    function start() {
      if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame);
    }
    window.addEventListener('resize', resize);
    resize(); makeSprites();
    for (var i = 0, n = reduced ? 10 : (W < 700 ? 26 : 40); i < n; i++) {
      dust.push({ x: rand(0, W), y: rand(0, H), r: rand(1.4, 3.6), vy: rand(-8, -2), vx: rand(-2.5, 2.5), tw: rand(0, 6.28), ts: rand(.8, 2.2), a: rand(.2, .55) });
    }
    var lastTrail = 0;
    window.addEventListener('pointermove', function (e) {
      var now = performance.now(); if (now - lastTrail < 30 || reduced) return; lastTrail = now;
      if (e.pointerType === 'mouse' && !e.buttons && Math.random() < .6) return;
      trail(e.clientX - ox, e.clientY - oy);
    }, { passive: true });
    return { start: start, burst: function (x, y, n, p) { burst(x - ox, y - oy, n, p); }, setPetals: setPetals, shower: shower, resize: resize };
  })();

  /* ==================================================================
     TILT — the whole scene leans with the phone (gyroscope) or the mouse
     ================================================================== */
  var Tilt = (function () {
    var tx = 0, ty = 0, gx = 0, gy = 0, lastInput = -1e9, base = null, el = $('#tilt');
    function onOrient(e) {
      if (e.gamma == null || e.beta == null) return;
      if (base === null) base = e.beta;
      gx = clamp(e.gamma / 22, -1, 1);
      gy = clamp((e.beta - base) / 18, -1, 1);
      lastInput = performance.now();
    }
    function ask() {
      try {
        var D = window.DeviceOrientationEvent;
        if (D && typeof D.requestPermission === 'function') {
          D.requestPermission().then(function (s) { if (s === 'granted') window.addEventListener('deviceorientation', onOrient); }).catch(function () { });
        }
      } catch (e) { }
    }
    if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission !== 'function') {
      window.addEventListener('deviceorientation', onOrient);
    }
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      gx = clamp((e.clientX / window.innerWidth - .5) * 2, -1, 1);
      gy = clamp((e.clientY / window.innerHeight - .5) * 2, -1, 1);
      lastInput = performance.now();
    }, { passive: true });
    var lastSet = '';
    function loop(now) {
      var idle = now - lastInput > 2500;
      var aX = idle ? Math.sin(now / 2300) * .32 : gx, aY = idle ? Math.sin(now / 3100) * .22 : gy;
      tx += (aX - tx) * .05; ty += (aY - ty) * .05;
      if (reduced) { tx = 0; ty = 0; }
      var key = tx.toFixed(3) + ty.toFixed(3);
      if (key !== lastSet) {
        lastSet = key;
        stage.style.setProperty('--tx', tx.toFixed(3));
        stage.style.setProperty('--ty', ty.toFixed(3));
        el.style.transform = 'rotateX(' + (-ty * 5).toFixed(2) + 'deg) rotateY(' + (tx * 7).toFixed(2) + 'deg)';
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    return { ask: ask };
  })();

  /* ==================================================================
     TYPEWRITER — split text into letters; sequence a page's reveals
     ================================================================== */
  function splitType(el) {
    if (el.dataset.split) return; el.dataset.split = '1';
    var nodes = Array.prototype.slice.call(el.childNodes); el.textContent = '';
    nodes.forEach(function (n) {
      if (n.nodeType !== 3) { el.appendChild(n); return; }
      n.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(' ')); return; }
        var w = document.createElement('span'); w.className = 'w';
        Array.from(part).forEach(function (ch) { var c = document.createElement('span'); c.className = 'c'; c.textContent = ch; w.appendChild(c); });
        el.appendChild(w);
      });
    });
  }
  // speeds (ms per letter) and wipe durations by element type
  function speedOf(el) {
    if (el.classList.contains('t-name')) return 70;
    if (el.classList.contains('t-host')) return 40;
    if (el.closest('.std')) return 110;
    if (el.classList.contains('std-date')) return 60;
    if (el.classList.contains('p-title')) return 50;
    if (el.classList.contains('t-para') || el.classList.contains('thx-text')) return 19;
    return 26;
  }
  function sequence(page, t0) {
    var t = t0 || 0;
    var els = $$('.tw, .wipe, .fade-in, .thx-title, .thx-sig', page);
    els.forEach(function (el) {
      if (el.classList.contains('tw')) {
        splitType(el);
        var cs = $$('.c', el), sp = speedOf(el);
        if (reduced) sp = 6;
        cs.forEach(function (c, i) { c.style.setProperty('--d', (t + i * sp) + 'ms'); });
        t += cs.length * sp + (el.classList.contains('t-name') ? 260 : 140);
      } else if (el.classList.contains('wipe')) {
        var dur = el.classList.contains('bism') ? 1700 : el.classList.contains('t-ar') ? 1500 : el.classList.contains('t-script') || el.classList.contains('p-script') ? 1100 : 700;
        if (reduced) dur = 200;
        el.style.setProperty('--d', t + 'ms'); el.style.setProperty('--dur', dur + 'ms');
        t += dur * (el.classList.contains('p-script') ? .55 : .8);
      } else if (el.classList.contains('thx-title')) {
        t += 900;
      } else {
        el.style.setProperty('--d', t + 'ms');
        t += el.classList.contains('thx-sig') ? 1300 : 400;
      }
    });
    requestAnimationFrame(function () { requestAnimationFrame(function () { els.forEach(function (el) { el.classList.add('go'); }); }); });
    return t;
  }
  function resetPage(page) {
    page.classList.remove('instant');
    $$('.go', page).forEach(function (el) { el.classList.remove('go'); });
  }

  /* ==================================================================
     CARD SCENE — sizes, camera, opening
     ================================================================== */
  var sCard = $('#sCard'), cam = $('#cam'), card = $('#card');
  var doorL = $('.door-l', card), doorR = $('.door-r', card);
  var L = {}, opened = false, camState = 'cover';
  function layoutCard() {
    var vw = sCard.clientWidth, vh = sCard.clientHeight;
    var Wn = Math.min(vh * .9 / 1.4, vw * 1.42, 780, vw * .95 * 1080 / 700);
    var Wc = Math.min(vw * .9, vh * .78 / 1.4, 640);
    var f = Math.min(1, Wc / Wn);
    var P = clamp(Wn * 1.75, 760, 1500);
    L = { vw: vw, vh: vh, Wn: Wn, f: f, P: P, zc: -P * (1 / f - 1), yc: -vh * .012, yr: vh * .006 };
    sCard.style.setProperty('--P', P + 'px');
    sCard.style.setProperty('--cw', Wn + 'px');
    card.style.setProperty('--u', (Wn / 1080) + 'px');
    stage.style.perspective = Math.max(1000, vw * 1.5) + 'px';
    setCam(camState);
  }
  function camT(st) {
    return st === 'cover' ? 'translate3d(0,' + L.yc.toFixed(1) + 'px,' + L.zc.toFixed(1) + 'px)' : 'translate3d(0,' + L.yr.toFixed(1) + 'px,0)';
  }
  var camAnim = null;
  function setCam(st) {
    camState = st;
    if (camAnim) { var an = camAnim; camAnim = null; an.onfinish = null; an.cancel(); }
    cam.style.transform = camT(st);
  }
  function openCard() {
    if (opened) return; opened = true;
    Sound.unlock(); Tilt.ask();
    try { if (navigator.vibrate) navigator.vibrate(18); } catch (e) { }
    sCard.classList.add('pressed');
    var r = card.getBoundingClientRect();
    FX.burst(r.left + r.width / 2, r.top + r.height / 2, 34, 300);
    Sound.crack(); Sound.chime();
    setTimeout(function () {
      sCard.classList.add('open');
      Sound.whoosh();
      var ease = 'cubic-bezier(.45,.02,.22,1)';
      var dur = reduced ? 600 : 2600;
      // the seal rides on the right flap, so that flap lifts first and carries the seal away
      doorR.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(7deg)', offset: .1 }, { transform: 'rotateY(112deg)' }], { duration: dur, easing: ease, fill: 'forwards' });
      doorL.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-7deg)', offset: .1 }, { transform: 'rotateY(-112deg)' }], { duration: dur, delay: reduced ? 0 : 260, easing: ease, fill: 'forwards' });
      $$('.d-shade', card).forEach(function (s) { s.animate([{ opacity: 0 }, { opacity: .75 }], { duration: dur, easing: 'ease-in', fill: 'forwards' }); });
      camState = 'read';
      camAnim = cam.animate([{ transform: camT('cover') }, { transform: camT('read') }], { duration: reduced ? 600 : 2900, delay: reduced ? 0 : 700, easing: 'cubic-bezier(.62,0,.24,1)', fill: 'forwards' });
      camAnim.onfinish = function () { setCam('read'); };
      sCard.style.setProperty('--satS', '1.12');
      setTimeout(function () { Sound.startMusic(); }, 500);
      setTimeout(function () { FX.shower(14, 'ivory'); FX.setPetals(7, 'ivory'); }, 900);
      setTimeout(function () { showMusic(); Story.start(); }, reduced ? 700 : 2700);
    }, reduced ? 100 : 340);
  }
  sCard.addEventListener('click', function () { if (!opened) openCard(); });
  $('#openBtn').addEventListener('click', function (e) { e.stopPropagation(); openCard(); });

  /* ==================================================================
     PAGES — place each text panel over the calm part of its artwork.
     The art is a 1080 x 1920 frame shown with background-size: cover on a
     box 4% larger than the page; data-safe is a rectangle in that frame.
     ================================================================== */
  function layoutPages() {
    $$('.panel[data-safe]').forEach(function (p) {
      var page = p.closest('.scene'), pw = page.clientWidth, ph = page.clientHeight;
      if (!pw || !ph) return;
      var bw = pw * 1.08, bh = ph * 1.08, s = Math.max(bw / 1080, bh / 1920);
      var ox = -pw * .04 + (bw - 1080 * s) / 2, oy = -ph * .04 + (bh - 1920 * s) / 2;
      var r = p.dataset.safe.split(',').map(Number);
      var x0 = ox + r[0] * s, x1 = ox + r[2] * s, y0 = oy + r[1] * s, y1 = oy + r[3] * s;
      var w = Math.min(pw - 24, Math.max(+p.dataset.minw || 260, x1 - x0));
      p.style.setProperty('--pw', w.toFixed(1) + 'px');
      var h = p.offsetHeight;
      var fit = Math.min(1, (y1 - y0) / h, (pw - 16) / w);
      p.style.setProperty('--fit', fit.toFixed(3));
      p.style.setProperty('--py', ((y0 + y1) / 2).toFixed(1) + 'px');
    });
  }

  /* ==================================================================
     STORY — pages turn like a 3D cube; auto-advance with progress bars
     ================================================================== */
  var Story = (function () {
    var pages = [$('#sCard'), $('#sDetails'), $('#sDate'), $('#sThanks')];
    var cur = 0, busy = false, prog = null, started = false, typingUntil = 0;
    var bars = $$('#progress b');
    pages.forEach(function (p) { var d = document.createElement('div'); d.className = 'dim'; d.style.cssText = 'position:absolute;inset:0;background:#120a08;opacity:0;pointer-events:none;z-index:30'; p.appendChild(d); });

    function setBars(i, dur) {
      if (prog) { prog.cancel(); prog = null; }
      bars.forEach(function (b, k) { b.getAnimations().forEach(function (a) { a.cancel(); }); b.style.transform = 'scaleX(' + (k < i ? 1 : 0) + ')'; });
      if (!dur) { bars[i].style.transform = 'scaleX(1)'; return; }
      prog = bars[i].animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: dur, easing: 'linear', fill: 'forwards' });
      prog.onfinish = function () { if (cur === i) go(i + 1, 1); };
    }
    function enter(i) {
      cur = i;
      var p = pages[i];
      document.body.classList.toggle('first', i === 0);
      document.body.classList.toggle('last', i === pages.length - 1);
      var tEnd = sequence(p, i === 0 ? 150 : 450);
      typingUntil = performance.now() + tEnd;
      var hold = CONFIG.hold[i];
      setBars(i, hold ? tEnd + hold : 0);
      if (i === 1) { FX.shower(26, 'wine'); FX.setPetals(16, 'wine'); }
      else if (i === 2) { FX.shower(14, 'ivory'); FX.setPetals(12, 'ivory'); }
      else if (i === 3) { FX.shower(22, 'mix'); FX.setPetals(14, 'mix'); }
      else FX.setPetals(7, 'ivory');
      if (i === 2) Countdown.start();
    }
    function start() {
      if (started) return; started = true;
      document.body.classList.add('story');
      $('#progress').classList.add('show');
      enter(0);
    }
    function cube(from, to, dir, done) {
      var w = stage.clientWidth, half = w / 2, pull = w * .16;
      var T = function (a, extra) { return 'translateZ(' + (-half - (extra || 0)) + 'px) rotateY(' + a + 'deg) translateZ(' + half + 'px)'; };
      from.classList.add('is-moving'); to.classList.add('is-moving');
      var dur = reduced ? 10 : 1150, ease = 'cubic-bezier(.6,.02,.3,1)';
      var a1 = from.animate([{ transform: T(0) }, { transform: T(-45 * dir, pull), offset: .5 }, { transform: T(-90 * dir) }], { duration: dur, easing: ease, fill: 'forwards' });
      to.animate([{ transform: T(90 * dir) }, { transform: T(45 * dir, pull), offset: .5 }, { transform: T(0) }], { duration: dur, easing: ease, fill: 'forwards' });
      $('.dim', from).animate([{ opacity: 0 }, { opacity: .55 }], { duration: dur, easing: 'ease-in', fill: 'forwards' });
      $('.dim', to).animate([{ opacity: .55 }, { opacity: 0 }], { duration: dur, easing: 'ease-out', fill: 'forwards' });
      a1.onfinish = function () {
        from.classList.remove('is-active', 'is-moving'); to.classList.add('is-active'); to.classList.remove('is-moving');
        [from, to].forEach(function (p) { p.getAnimations().forEach(function (a) { a.cancel(); }); $('.dim', p).getAnimations().forEach(function (a) { a.cancel(); }); });
        done();
      };
    }
    function go(i, dir) {
      if (busy || !started || i < 0 || i >= pages.length || i === cur) return;
      busy = true;
      var from = pages[cur], to = pages[i];
      if (prog) { prog.cancel(); prog = null; }
      resetPage(to);
      Sound.page();
      cube(from, to, dir || (i > cur ? 1 : -1), function () {
        busy = false;
        if (from !== to) resetPage(from);
        if (from === pages[0]) { /* keep the opened card ready for a return visit */ }
        enter(i);
      });
    }
    // a tap first completes the typing; a swipe (force) turns the page at once
    function next(force) {
      if (!force && performance.now() < typingUntil - 200) { finishTyping(); return; }
      go(cur + 1, 1);
    }
    function prev() { go(cur - 1, -1); }
    function finishTyping() {
      var p = pages[cur]; p.classList.add('instant'); typingUntil = 0;
      if (prog) { var hold = CONFIG.hold[cur]; prog.cancel(); prog = null; if (hold) setBars(cur, hold); }
    }
    function pause(on) { if (!prog) return; if (on) prog.pause(); else prog.play(); }
    return { start: start, next: next, prev: prev, go: go, pause: pause, cur: function () { return cur; }, started: function () { return started; } };
  })();

  // taps / swipes / keys
  (function nav() {
    var down = null, held = false, holdT = 0;
    stage.addEventListener('pointerdown', function (e) {
      if (!Story.started()) return;
      if (e.target.closest('a, button')) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now() }; held = false;
      clearTimeout(holdT); holdT = setTimeout(function () { held = true; Story.pause(true); }, 380);
    });
    window.addEventListener('pointerup', function (e) {
      clearTimeout(holdT);
      if (!down) return;
      var dx = e.clientX - down.x, dy = e.clientY - down.y, d = down; down = null;
      if (held) { Story.pause(false); held = false; return; }
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) { if (dx < 0) Story.next(true); else Story.prev(); return; }
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && performance.now() - d.t < 600) {
        var ar = app.getBoundingClientRect();
        if (e.clientX - ar.left < ar.width * .3) Story.prev(); else Story.next();
      }
    });
    window.addEventListener('pointercancel', function () { clearTimeout(holdT); if (held) Story.pause(false); down = null; held = false; });
    window.addEventListener('keydown', function (e) {
      if (!opened && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openCard(); return; }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); Story.next(); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); Story.prev(); }
    });
    $('#nextBtn').addEventListener('click', function () { Story.next(); });
    $('#prevBtn').addEventListener('click', function () { Story.prev(); });
  })();

  /* ==================================================================
     PAGE FEATURES — calendar, countdown, R.S.V.P, share, replay, music
     ================================================================== */
  var Countdown = (function () {
    var target = new Date(CONFIG.eventStart).getTime(), timer = null;
    var els = {}; $$('#countdown b').forEach(function (b) { els[b.dataset.k] = b; });
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function tick() {
      var d = Math.max(0, target - Date.now());
      if (d <= 0) { $('#countdown').hidden = true; $('#cdDone').hidden = false; clearInterval(timer); return; }
      var s = Math.floor(d / 1000);
      els.d.textContent = pad(Math.floor(s / 86400)); els.h.textContent = pad(Math.floor(s / 3600) % 24);
      els.m.textContent = pad(Math.floor(s / 60) % 60); els.s.textContent = pad(s % 60);
    }
    return { start: function () { tick(); if (!timer) timer = setInterval(tick, 1000); } };
  })();

  (function rsvp() {
    var ul = $('#rsvpList');
    if (!CONFIG.rsvp.length) { ul.parentNode.remove(); return; }
    CONFIG.rsvp.forEach(function (n) { var li = document.createElement('li'); li.textContent = n; ul.appendChild(li); });
  })();

  if (guest) {
    var gl = $('#guestLine'); gl.textContent = 'We look forward to welcoming you, ' + guest + '.'; gl.hidden = false;
    document.title = guest + ' · ' + document.title;
  }

  function icsDate(iso) { return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  $('#calBtn').addEventListener('click', function () {
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kainat & Areeb//Invitation//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:barat-kainat-areeb-20261230@invite', 'DTSTAMP:' + icsDate(new Date().toISOString()),
      'DTSTART:' + icsDate(CONFIG.eventStart), 'DTEND:' + icsDate(CONFIG.eventEnd),
      'SUMMARY:' + CONFIG.title, 'LOCATION:' + CONFIG.venue, 'DESCRIPTION:' + CONFIG.details,
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:Barat tomorrow — Kainat & Areeb', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    try {
      var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Kainat-Areeb-Barat.ics';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast('Saved to your calendar file');
    } catch (e) {
      window.open('https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(CONFIG.title) + '&dates=' + icsDate(CONFIG.eventStart) + '/' + icsDate(CONFIG.eventEnd) + '&location=' + encodeURIComponent(CONFIG.venue), '_blank');
    }
  });
  $('#shareBtn').addEventListener('click', function () {
    var url = location.href.split('#')[0];
    var data = { title: 'Kainat & Areeb · Barat Invitation', text: 'You are invited to the Barat of Kainat & Areeb — 30 December 2026, Sultanat Marquee, Bahawalpur.', url: url };
    if (navigator.share) { navigator.share(data).catch(function () { }); return; }
    var wa = 'https://wa.me/?text=' + encodeURIComponent(data.text + ' ' + url);
    window.open(wa, '_blank', 'noopener');
  });
  $('#replayBtn').addEventListener('click', function () { location.reload(); });

  function showMusic() {
    var mb = $('#musicBtn'); mb.classList.add('show'); syncMusic();
  }
  function syncMusic() {
    var mb = $('#musicBtn'), m = Sound.isMuted();
    mb.classList.toggle('muted', m); mb.setAttribute('aria-pressed', String(m));
    mb.setAttribute('aria-label', m ? 'Play music' : 'Mute music');
  }
  $('#musicBtn').addEventListener('click', function (e) { e.stopPropagation(); Sound.unlock(); Sound.toggle(); Sound.startMusic(); syncMusic(); });

  /* ==================================================================
     BOOT
     ================================================================== */
  window.addEventListener('resize', function () { layoutCard(); layoutPages(); });
  layoutCard(); layoutPages();
  FX.start();
  var fontsReady = (document.fonts && document.fonts.ready) ? Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 1500); })]) : Promise.resolve();
  Promise.all([assetsReady, fontsReady]).then(function () {
    document.body.classList.add('loaded');
    sCard.classList.add('ready');
    // prepare letter spans early so the first page starts instantly
    $$('.tw').forEach(splitType);
    layoutPages();
    setTimeout(function () { Sound.prerender(); }, 1600);
  });
})();
