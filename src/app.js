/* Kainat & Areeb — Barat invitation engine (no external libraries). */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     Invitation details (edit here)
     ------------------------------------------------------------------ */
  var CONFIG = {
    bride: 'Kainat', groom: 'Areeb',
    // 1:00 PM Pakistan time. NOTE: the printed card says "Tuesday, 30 December 2026",
    // but 30 Dec 2026 is a Wednesday — confirm which is correct.
    eventStart: '2026-12-30T13:00:00+05:00',
    eventEnd: '2026-12-30T17:00:00+05:00',
    title: 'Barat Ceremony — Kainat & Areeb',
    venue: 'Sultanat Marquee, Bahawalpur',
    details: 'Mr. & Mrs. Javed Buttar request the honour of your presence at the Barat ceremony of their beloved daughter Kainat Javed with Areeb Ali.',
    rsvp: [
      'Haji Muhammad Ashraf Buttar', 'Gulam Mustafa Gill', 'Zahid Parvaiz Buttar',
      'Abdullah Javed Buttar', 'Ahmed Mustafa Gill', 'Ahtisham Javed Buttar'
    ],
    musicOnByDefault: true
  };

  var GLINTS = __GLINTS__;

  /* ------------------------------------------------------------------ utils */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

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

  /* ------------------------------------------------------------------ assets (inlined at build) */
  var assetsReady = new Promise(function (resolve) {
    window.__setAssets = function (a) {
      root.style.setProperty('--art', 'url("' + a.art + '")');
      root.style.setProperty('--bism', 'url("' + a.bism + '")');
      var img = new Image(); img.decoding = 'async';
      img.onload = img.onerror = function () { resolve(); };
      img.src = a.art;
      if (img.decode) img.decode().then(resolve, resolve);
    };
  });

  // soft paper/velvet grain, generated (no image needed)
  (function makeNoise() {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 160;
      var g = c.getContext('2d'), d = g.createImageData(160, 160);
      for (var i = 0; i < d.data.length; i += 4) {
        var v = 128 + (Math.random() - .5) * 90;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 46;
      }
      g.putImageData(d, 0, 0);
      root.style.setProperty('--noise', 'url(' + c.toDataURL('image/png') + ')');
    } catch (e) { /* optional */ }
  })();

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
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) { wasRunning = ctx.state === 'running'; if (wasRunning) ctx.suspend(); }
      else if (wasRunning && !muted) { ctx.resume(); }
    });
    return {
      prerender: prerender, unlock: unlock, startMusic: startMusic, crack: crack, whoosh: whoosh, chime: chime,
      toggle: function () { setMuted(!muted); return muted; }, isMuted: function () { return muted; }
    };
  })();

  /* ==================================================================
     FX — petals, gold dust, sparkles, doves (one canvas)
     ================================================================== */
  var FX = (function () {
    var cv = $('#fx'), cx = cv.getContext('2d');
    var W = 0, H = 0, DPR = 1, last = 0, running = false;
    var dust = [], petals = [], sparks = [], doves = [];
    var petalTarget = 0, sprites = { petal: [], leaf: [], glow: null, star: null };

    function resize() {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    }
    function sprite(w, h, draw) { var c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
    function makeSprites() {
      var cols = [['#fffdf7', '#efdcbc'], ['#fffaf6', '#f2cbc1'], ['#fffbf2', '#f5d4ad'], ['#f9fcff', '#c7d8ea'], ['#ffffff', '#e8e1d2'], ['#fffaf0', '#f0d6b8']];
      cols.forEach(function (c) {
        sprites.petal.push(sprite(44, 52, function (g, w, h) {
          g.translate(w / 2, h / 2);
          var gr = g.createRadialGradient(0, h * .22, 2, 0, 0, h * .62); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]);
          g.fillStyle = gr; g.beginPath();
          g.moveTo(0, h * .46);
          g.bezierCurveTo(w * .58, h * .2, w * .5, -h * .46, w * .13, -h * .43);
          g.quadraticCurveTo(0, -h * .32, -w * .13, -h * .43);
          g.bezierCurveTo(-w * .5, -h * .46, -w * .58, h * .2, 0, h * .46);
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.beginPath();
          g.moveTo(0, h * .38); g.quadraticCurveTo(w * .06, 0, 0, -h * .3); g.stroke();
          g.fillStyle = 'rgba(160,120,80,.10)'; g.beginPath(); g.ellipse(0, h * .32, w * .12, h * .1, 0, 0, Math.PI * 2); g.fill();
        }));
      });
      [['#b8d1a6', '#5f8e57'], ['#cfe0bf', '#7ea36f']].forEach(function (c) {
        sprites.leaf.push(sprite(30, 46, function (g, w, h) {
          g.translate(w / 2, h / 2);
          var gr = g.createLinearGradient(-w / 2, 0, w / 2, 0); gr.addColorStop(0, c[1]); gr.addColorStop(1, c[0]);
          g.fillStyle = gr; g.beginPath(); g.moveTo(0, -h * .48);
          g.quadraticCurveTo(w * .55, -h * .05, 0, h * .48); g.quadraticCurveTo(-w * .55, -h * .05, 0, -h * .48); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -h * .4); g.lineTo(0, h * .44); g.stroke();
        }));
      });
      sprites.glow = sprite(64, 64, function (g, w) {
        var gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        gr.addColorStop(0, 'rgba(255,252,235,1)'); gr.addColorStop(.18, 'rgba(255,230,160,.85)'); gr.addColorStop(.45, 'rgba(230,185,90,.25)'); gr.addColorStop(1, 'rgba(230,185,90,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, w);
      });
      sprites.star = sprite(64, 64, function (g, w) {
        g.translate(w / 2, w / 2);
        var gr = g.createRadialGradient(0, 0, 0, 0, 0, w / 2); gr.addColorStop(0, 'rgba(255,255,250,1)'); gr.addColorStop(.3, 'rgba(255,236,170,.9)'); gr.addColorStop(1, 'rgba(255,220,130,0)');
        g.fillStyle = gr; g.beginPath();
        for (var i = 0; i < 4; i++) {
          var a = i * Math.PI / 2;
          g.lineTo(Math.cos(a) * w * .5, Math.sin(a) * w * .5);
          g.lineTo(Math.cos(a + Math.PI / 4) * w * .09, Math.sin(a + Math.PI / 4) * w * .09);
        }
        g.closePath(); g.fill();
        g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,250,230,.9)'; g.beginPath(); g.arc(0, 0, w * .07, 0, Math.PI * 2); g.fill();
      });
    }
    function addDust(n) {
      for (var i = 0; i < n; i++) dust.push({ x: rand(0, W), y: rand(0, H), r: rand(1.5, 4.6), vy: rand(-9, -2.5), vx: rand(-3, 3), tw: rand(0, 6.28), ts: rand(.8, 2.4), a: rand(.25, .75) });
    }
    function newPetal(top) {
      var leaf = Math.random() < .14, set = leaf ? sprites.leaf : sprites.petal;
      var s = leaf ? rand(9, 14) : rand(10, 19);
      return {
        img: set[(Math.random() * set.length) | 0], s: s, leaf: leaf,
        x: rand(-20, W + 20), y: top ? rand(-H * .25, -20) : rand(-H * .2, H * .9),
        vy: rand(34, 66), vx: rand(-10, 14), sway: rand(10, 34), sf: rand(.5, 1.3), sp: rand(0, 6.28),
        rot: rand(0, 6.28), vr: rand(-1.4, 1.4), flip: rand(0, 6.28), vf: rand(1.5, 3.6), a: rand(.78, 1)
      };
    }
    function startPetals(burst) {
      petalTarget = reduced ? 6 : (W < 700 ? 16 : 24);
      var n = reduced ? 8 : (burst ? (W < 700 ? 46 : 70) : petalTarget);
      for (var i = 0; i < n; i++) petals.push(newPetal(i > n * .45));
      setTimeout(function () { petalTarget = reduced ? 4 : (W < 700 ? 11 : 16); }, 45000);
    }
    function burst(x, y, n, power) {
      n = reduced ? Math.min(n, 30) : n;
      for (var i = 0; i < n; i++) {
        var a = rand(0, Math.PI * 2), v = rand(.25, 1) * (power || 620);
        sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rand(40, 160), life: rand(1.2, 2.6), t: 0, s: rand(5, 15), star: Math.random() < .45, g: rand(60, 160), drag: rand(1.6, 2.8) });
      }
    }
    function trail(x, y) {
      if (sparks.length > 220) return;
      for (var i = 0; i < 2; i++) sparks.push({ x: x + rand(-6, 6), y: y + rand(-6, 6), vx: rand(-40, 40), vy: rand(-50, 20), life: rand(.5, .9), t: 0, s: rand(5, 12), star: Math.random() < .6, g: 50, drag: 2.5 });
    }
    function flyDoves(count) {
      if (reduced) return;
      count = count || 2;
      for (var i = 0; i < count; i++) {
        var dir = Math.random() < .5 ? 1 : -1, size = rand(26, 38) * (W < 700 ? 1 : 1.3);
        doves.push({ x: dir > 0 ? -60 - i * 70 : W + 60 + i * 70, y: rand(H * .1, H * .32) + i * 26, dir: dir, s: size, v: rand(W * .09, W * .13) + 50, ph: rand(0, 6), f: rand(7.5, 9.5), bob: rand(6, 14), bf: rand(.6, 1.1), t: 0 });
      }
    }
    function drawWing(g, f, col, edge) {
      var tipX = -.16 + .06 * Math.abs(f), tipY = -.12 - .62 * f;
      g.fillStyle = col; g.beginPath(); g.moveTo(.16, -.07);
      g.quadraticCurveTo(.12, tipY * .55 - .08, tipX, tipY);
      g.quadraticCurveTo(-.05, tipY * .5, -.2, -.03);
      g.closePath(); g.fill();
      if (edge) { g.strokeStyle = 'rgba(150,165,180,.35)'; g.lineWidth = .02; g.stroke(); }
    }
    function drawDove(d) {
      var f = Math.sin(d.ph);
      cx.save();
      cx.translate(d.x, d.y + Math.sin(d.t * d.bf * 6.28) * d.bob);
      cx.scale(d.s * d.dir, d.s);
      cx.rotate(-.06 + f * .04);
      cx.shadowColor = 'rgba(255,240,200,.55)'; cx.shadowBlur = 8;
      drawWing(cx, f * .9 - .1, '#dfe6ec', false);
      cx.shadowBlur = 0;
      cx.fillStyle = '#eef2f5';
      cx.beginPath(); cx.moveTo(-.3, .02); cx.lineTo(-.7, -.1); cx.quadraticCurveTo(-.76, .03, -.69, .15); cx.closePath(); cx.fill();
      var gr = cx.createLinearGradient(0, -.2, 0, .18); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d6dee6');
      cx.fillStyle = gr; cx.beginPath();
      cx.moveTo(.43, -.07);
      cx.bezierCurveTo(.3, -.22, .05, -.16, -.22, -.05);
      cx.bezierCurveTo(-.38, .02, -.35, .1, -.18, .12);
      cx.bezierCurveTo(.06, .16, .3, .12, .43, -.01);
      cx.closePath(); cx.fill();
      cx.beginPath(); cx.arc(.4, -.1, .1, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#e0ae86'; cx.beginPath(); cx.moveTo(.49, -.115); cx.lineTo(.585, -.085); cx.lineTo(.49, -.06); cx.fill();
      cx.fillStyle = '#2a2a2a'; cx.beginPath(); cx.arc(.43, -.12, .016, 0, Math.PI * 2); cx.fill();
      drawWing(cx, f, '#ffffff', true);
      cx.restore();
    }
    function frame(now) {
      if (!running) return;
      var dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cx.clearRect(0, 0, W, H);
      var i, p;
      // gold dust
      cx.globalCompositeOperation = 'lighter';
      for (i = 0; i < dust.length; i++) {
        p = dust[i]; p.y += p.vy * dt; p.x += p.vx * dt; p.tw += p.ts * dt;
        if (p.y < -10) { p.y = H + 10; p.x = rand(0, W); }
        if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
        cx.globalAlpha = p.a * (.45 + .55 * Math.sin(p.tw) * Math.sin(p.tw));
        cx.drawImage(sprites.glow, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
      }
      // sparks / burst
      for (i = sparks.length - 1; i >= 0; i--) {
        p = sparks[i]; p.t += dt;
        if (p.t > p.life) { sparks.splice(i, 1); continue; }
        var k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        var lf = 1 - p.t / p.life, tw = .6 + .4 * Math.sin(p.t * 18 + p.x);
        cx.globalAlpha = Math.min(1, lf * 1.6) * tw;
        var sz = p.s * (p.star ? 1.4 : 1) * (.5 + .5 * lf);
        cx.drawImage(p.star ? sprites.star : sprites.glow, p.x - sz, p.y - sz, sz * 2, sz * 2);
      }
      cx.globalCompositeOperation = 'source-over';
      // petals
      for (i = petals.length - 1; i >= 0; i--) {
        p = petals[i];
        p.sp += p.sf * dt; p.rot += p.vr * dt; p.flip += p.vf * dt;
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.sp) * p.sway) * dt;
        if (p.y > H + 40) {
          if (petals.length > petalTarget) { petals.splice(i, 1); continue; }
          var np = newPetal(true); petals[i] = np; continue;
        }
        cx.globalAlpha = p.a;
        cx.setTransform(DPR, 0, 0, DPR, 0, 0);
        cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale(Math.cos(p.flip) * .85 + (p.cosBias || .15), 1);
        cx.drawImage(p.img, -p.s / 2, -p.s * .6, p.s, p.s * 1.2);
      }
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      // doves
      cx.globalAlpha = 1;
      for (i = doves.length - 1; i >= 0; i--) {
        p = doves[i]; p.t += dt; p.ph += p.f * dt; p.x += p.v * p.dir * dt; p.y -= 6 * dt;
        if ((p.dir > 0 && p.x > W + 80) || (p.dir < 0 && p.x < -80)) { doves.splice(i, 1); continue; }
        drawDove(p);
      }
      requestAnimationFrame(frame);
    }
    function start() {
      if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame);
    }
    window.addEventListener('resize', function () { resize(); });
    resize(); makeSprites(); addDust(reduced ? 12 : (W < 700 ? 34 : 54));
    // finger / mouse sparkle trail
    var lastTrail = 0;
    window.addEventListener('pointermove', function (e) {
      var now = performance.now(); if (now - lastTrail < 28 || reduced) return; lastTrail = now;
      if (e.pointerType === 'mouse' && !e.buttons && Math.random() < .5) return;
      trail(e.clientX, e.clientY);
    }, { passive: true });
    window.addEventListener('pointerdown', function (e) { if (!reduced) for (var i = 0; i < 4; i++) trail(e.clientX, e.clientY); }, { passive: true });
    return { start: start, burst: burst, startPetals: startPetals, flyDoves: flyDoves };
  })();

  /* ==================================================================
     GATE
     ================================================================== */
  var gate = $('#gate'), gateCard = $('#gateCard');
  function buildSealGeometry() {
    function lcg(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
    function blob(r, n, wob, seed) {
      var rnd = lcg(seed), pts = [], i;
      for (i = 0; i < n; i++) {
        var a = i / n * Math.PI * 2, rr = r * (1 + (rnd() - .5) * wob + .03 * Math.sin(a * 5 + 1.3) + (i % 7 === 3 ? .05 : 0));
        pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      var f = function (v) { return v.toFixed(2); }, d = 'M' + f(pts[0][0]) + ' ' + f(pts[0][1]);
      for (i = 0; i < n; i++) {
        var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
        d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ' ' + f(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ' ' + f(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f(p2[0]) + ' ' + f(p2[1]);
      }
      return d + 'Z';
    }
    var main = blob(50, 30, .07, 11);
    $('#sealBlob').setAttribute('d', main);
    $('#sealBlobShadow').setAttribute('d', main);
    $('#sealRim').setAttribute('d', blob(46.5, 30, .05, 11));
    // laurel wreath around the monogram
    var d = '', R = 28.6;
    function leaf(cx0, cy0, ang, L, w) {
      var ux = Math.cos(ang), uy = Math.sin(ang), px = -uy, py = ux;
      var ax = cx0 - ux * L / 2, ay = cy0 - uy * L / 2, bx = cx0 + ux * L / 2, by = cy0 + uy * L / 2;
      return 'M' + ax.toFixed(2) + ' ' + ay.toFixed(2) + 'Q' + (cx0 + px * w).toFixed(2) + ' ' + (cy0 + py * w).toFixed(2) + ' ' + bx.toFixed(2) + ' ' + by.toFixed(2) + 'Q' + (cx0 - px * w).toFixed(2) + ' ' + (cy0 - py * w).toFixed(2) + ' ' + ax.toFixed(2) + ' ' + ay.toFixed(2) + 'Z';
    }
    for (var side = -1; side <= 1; side += 2) {
      for (var k = 0; k < 9; k++) {
        var a = Math.PI / 2 + side * (.32 + k * .26);
        var x = Math.cos(a) * R, y = Math.sin(a) * R;
        var tang = a + side * Math.PI / 2;
        d += leaf(x + Math.cos(a) * 1.6, y + Math.sin(a) * 1.6, tang + side * .5, 6.6, 1.7);
        d += leaf(x - Math.cos(a) * 1.4, y - Math.sin(a) * 1.4, tang - side * .55, 5.8, 1.5);
      }
    }
    $('#laurel').setAttribute('d', d);
  }
  function buildGate() {
    var tpl = $('#gateArt');
    $$('.door-front').forEach(function (f) { f.appendChild(document.importNode(tpl.content, true)); });
    $$('[data-guest]').forEach(function (el) { el.textContent = guest ? 'Dear ' + guest : 'Assalam-o-Alaikum'; });
    buildSealGeometry();
    layoutGate();
  }
  function layoutGate() {
    var w = gateCard.clientWidth, h = gateCard.clientHeight;
    gateCard.style.setProperty('--g', Math.min(w / 300, h / 600) + 'px');
  }

  var opened = false;
  function openGate() {
    if (opened) return; opened = true;
    Sound.unlock(); Sound.crack();
    try { if (navigator.vibrate) navigator.vibrate([18, 40, 26]); } catch (e) { }
    gate.classList.add('cracking');
    var r = gateCard.getBoundingClientRect(), g = parseFloat(getComputedStyle(gateCard).getPropertyValue('--g')) || 1.3;
    FX.burst(r.left + r.width / 2, r.top + r.height / 2 + 100 * g, 26, 260);
    setTimeout(function () {
      gate.classList.add('opening');
      Sound.whoosh(); Sound.chime();
      assetsReady.then(function () {
        Hero.reveal();
      });
      setTimeout(function () { FX.burst(window.innerWidth / 2, window.innerHeight * .45, reduced ? 30 : 140, 700); FX.startPetals(true); }, 380);
      setTimeout(function () { FX.flyDoves(2); }, 1500);
      setTimeout(function () { Sound.startMusic(); }, 1100);
      setTimeout(function () {
        gate.classList.add('gone');
        document.body.classList.remove('is-locked');
        var mb = $('#musicBtn'); mb.classList.add('show');
        syncMusicBtn();
      }, 2550);
      setTimeout(function () { gate.remove(); }, 3300);
    }, reduced ? 150 : 430);
  }
  function syncMusicBtn() {
    var mb = $('#musicBtn'), m = Sound.isMuted();
    mb.classList.toggle('muted', m); mb.setAttribute('aria-pressed', String(m));
    mb.setAttribute('aria-label', m ? 'Play music' : 'Mute music');
  }
  $('#musicBtn').addEventListener('click', function () { Sound.unlock(); Sound.toggle(); Sound.startMusic(); syncMusicBtn(); });

  gate.addEventListener('click', openGate);
  gate.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openGate(); } });

  /* ==================================================================
     HERO — the card comes alive
     ================================================================== */
  var Hero = (function () {
    var hero = $('#hero'), cam = $('#cam'), card = $('#card'), tilt = $('#tilt');
    var S = {}, state = 'read', intro = false, done = false, timers = [], camAnim = null, U = 1;

    function prepText() {
      $$('[data-split]', card).forEach(function (el) {
        var txt = el.textContent, html = '', i = 0;
        txt.split('').forEach(function (ch) {
          if (ch === ' ') html += ' ';
          else html += '<span class="ch" style="--i:' + (i++) + '">' + ch + '</span>';
        });
        el.setAttribute('aria-label', txt); el.innerHTML = html; el.dataset.plain = txt;
      });
      var p = $('#cPara'), parts = p.innerHTML.split(/<br\s*\/?>/i), n = 0;
      p.innerHTML = parts.map(function (line) {
        return line.trim().split(/\s+/).map(function (w) { return '<span class="w" style="--i:' + (n++) + '">' + w + '</span>'; }).join(' ');
      }).join('<br>');
    }
    function fit() {
      $$('[data-maxw]', card).forEach(function (el) {
        el.style.fontSize = '';
        el.style.width = 'max-content';
        var fs = parseFloat(getComputedStyle(el).fontSize) / U, w = el.offsetWidth / U, max = +el.dataset.maxw;
        el.style.width = '';
        if (w > max) el.style.fontSize = 'calc(var(--u) * ' + (fs * max / w).toFixed(2) + ')';
      });
    }
    function layout() {
      var vw = hero.clientWidth, vh = hero.clientHeight;
      // leave room below the card for the zoom tip + scroll cue (and above it for the greeting)
      var Wfull = Math.min(vw * .94, (vh * .8) / 1.25, vh >= 560 ? (vh - 228) / 1.25 : 1e9, 760);
      var Wread = Math.max(Wfull, Math.min(vw * .97 * 1080 / 600, vh * .96 * 1080 / 890, Wfull * 2.4));
      cam.style.width = Wread + 'px'; cam.style.height = (Wread * 1.25) + 'px';
      U = Wread / 1080;
      card.style.setProperty('--u', U + 'px');
      S.read = { s: 1, y: (675 - 606) * U };
      S.full = { s: Wfull / Wread, y: vh < 560 ? 0 : 4 };
      setCam(state, 0);
    }
    function camT(st) { return 'translate(-50%,-50%) translate3d(0,' + st.y.toFixed(1) + 'px,0) scale(' + st.s.toFixed(4) + ')'; }
    function setCam(name, dur) {
      var to = camT(S[name]);
      if (camAnim) { try { camAnim.commitStyles && camAnim.commitStyles(); } catch (e) { } camAnim.cancel(); camAnim = null; }
      if (!dur || reduced) { cam.style.transform = to; state = name; return; }
      var from = getComputedStyle(cam).transform;
      camAnim = cam.animate([{ transform: from === 'none' ? camT(S[state]) : from }, { transform: to }], { duration: dur, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' });
      camAnim.onfinish = function () { cam.style.transform = to; if (camAnim) { camAnim.cancel(); camAnim = null; } };
      state = name;
      card.classList.toggle('zoomed', name === 'read');
    }
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function show(sel) { $$(sel, card).forEach(function (el) { el.classList.add('show'); }); }
    function foilNames() {
      $$('[data-split]', card).forEach(function (el) { el.textContent = el.dataset.plain; el.classList.add('foil'); });
      $$('.c-with', card).forEach(function (el) { el.classList.add('foil'); });
      requestAnimationFrame(function () { $$('.foil', card).forEach(function (el) { el.classList.add('sweep'); }); });
    }
    function finishIntro() {
      if (done) return; done = true; intro = false;
      timers.forEach(clearTimeout); timers = [];
      hero.classList.remove('intro');
      card.classList.add('fast');
      show('.c-bism, .c-l1, .c-host, .c-req, .c-name, .c-with, .c-div, .c-para, .c-sep, .c-col, .c-rsvp');
      setTimeout(function () { card.classList.remove('fast'); foilNames(); }, 450);
      setCam('full', reduced ? 0 : 2300);
      setTimeout(function () {
        hero.classList.add('ui');
        var tip = $('#zoomTip'); tip.classList.add('show'); setTimeout(function () { tip.classList.remove('show'); }, 3600);
      }, reduced ? 0 : 1700);
      startGlints();
    }
    function runIntro() {
      intro = true; hero.classList.add('intro');
      at(150, function () { show('.c-bism'); });
      at(1250, function () { show('.c-l1'); });
      at(1700, function () { show('.c-host'); });
      at(2100, function () { show('.c-req'); });
      at(2650, function () { show('.c-n1'); });
      at(3450, function () { show('.c-with'); });
      at(3750, function () { show('.c-n2'); });
      at(4750, function () { foilNames(); });
      at(4850, function () { show('.c-div'); });
      at(5250, function () { show('.c-para'); });
      at(6250, function () { show('.c-sep, .c-col'); });
      at(7250, function () { show('.c-rsvp'); });
      at(8300, function () { done = true; intro = false; hero.classList.remove('intro'); setCam('full', 2600); FX.flyDoves(1); });
      at(10000, function () {
        hero.classList.add('ui');
        var tip = $('#zoomTip'); tip.classList.add('show'); setTimeout(function () { tip.classList.remove('show'); }, 3600);
      });
      at(9200, startGlints);
    }
    var glintTimer = null, heroVisible = true;
    function startGlints() {
      if (glintTimer || reduced || !GLINTS.length) return;
      var layer = $('#glints');
      glintTimer = setInterval(function () {
        if (!heroVisible || document.hidden) return;
        var p = GLINTS[(Math.random() * GLINTS.length) | 0], el = document.createElement('i');
        el.className = 'glint';
        el.style.left = 'calc(var(--u) * ' + p[0] + ')'; el.style.top = 'calc(var(--u) * ' + p[1] + ')';
        el.style.transform = 'scale(0)';
        layer.appendChild(el); setTimeout(function () { el.remove(); }, 1500);
      }, 420);
    }
    // tilt: device orientation (Android) / pointer (desktop)
    var tx = 0, ty = 0, cxv = 0, cyv = 0, base = null, tiltOn = false;
    function tiltLoop() {
      cxv += (tx - cxv) * .08; cyv += (ty - cyv) * .08;
      tilt.style.transform = 'perspective(1600px) rotateX(' + (cyv).toFixed(2) + 'deg) rotateY(' + (cxv).toFixed(2) + 'deg)';
      $('#sheen').style.setProperty('--sx', (50 - cxv * 9).toFixed(1) + '%');
      requestAnimationFrame(tiltLoop);
    }
    function enableTilt() {
      if (tiltOn || reduced) return; tiltOn = true;
      window.addEventListener('deviceorientation', function (e) {
        if (e.beta == null) return;
        if (!base) base = { b: e.beta, g: e.gamma };
        base.b += (e.beta - base.b) * .02; base.g += (e.gamma - base.g) * .02;
        tx = clamp((e.gamma - base.g) * .35, -6, 6); ty = clamp(-(e.beta - base.b) * .3, -6, 6);
      });
      hero.addEventListener('pointermove', function (e) {
        if (e.pointerType !== 'mouse') return;
        var r = hero.getBoundingClientRect();
        tx = ((e.clientX - r.left) / r.width - .5) * 8; ty = -((e.clientY - r.top) / r.height - .5) * 6;
      });
      hero.addEventListener('pointerleave', function () { tx = ty = 0; });
      requestAnimationFrame(tiltLoop);
    }
    function reveal() {
      hero.classList.add('on');
      enableTilt();
      setTimeout(runIntro, 520);
    }
    card.addEventListener('click', function () {
      if (intro) { finishIntro(); return; }
      if (!done) return;
      setCam(state === 'read' ? 'full' : 'read', 1300);
    });
    $('#skipTip').addEventListener('click', function (e) { e.stopPropagation(); if (intro) finishIntro(); });
    $('#scrollCue').addEventListener('click', function () { var n = hero.nextElementSibling; if (n) n.scrollIntoView({ behavior: 'smooth' }); });
    window.addEventListener('scroll', function () { if (intro && window.scrollY > 30) finishIntro(); }, { passive: true });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { heroVisible = en[0].isIntersecting; }).observe(hero);
    }
    var rz = null;
    window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { layout(); }, 120); });
    prepText(); layout();
    return { reveal: reveal, fit: fit, layout: layout };
  })();

  /* ==================================================================
     SECTIONS
     ================================================================== */
  // RSVP list
  (function () {
    var ul = $('#rsvpList');
    ul.innerHTML = CONFIG.rsvp.map(function (n, i) {
      return '<li class="rv" style="--d:' + (.08 * i + .25).toFixed(2) + 's"><span class="mono" aria-hidden="true">✦</span><span class="nm"><small>Ch.</small>' + n + '</span></li>';
    }).join('');
    if (guest) { var gl = $('#guestLine'); gl.textContent = 'We look forward to welcoming you, ' + guest + '.'; gl.style.display = 'block'; gl.classList.add('rv'); }
    var ht = $('[data-guest-hero]');
    if (ht) { ht.textContent = guest ? 'Dear ' + guest : 'Kainat & Areeb'; }
  })();

  // scroll reveals
  (function () {
    var els = $$('.rv, .sig');
    if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) {
        if (x.isIntersecting) {
          x.target.classList.add('in'); io.unobserve(x.target);
          if (x.target.id === 'sig') setTimeout(function () { FX.flyDoves(1); }, 900);
        }
      });
    }, { threshold: .16, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (e) { io.observe(e); });
  })();

  // countdown
  (function () {
    var target = new Date(CONFIG.eventStart).getTime();
    var cells = {}; $$('.cd-num').forEach(function (el) { cells[el.dataset.k] = el; });
    var prev = {};
    function set(k, v) {
      var el = cells[k]; if (!el || prev[k] === v) return;
      var old = el.querySelector('span:not(.out)');
      if (prev[k] != null && old && !reduced) {
        old.classList.add('out'); setTimeout(function () { old.remove(); }, 560);
        var s = document.createElement('span'); s.className = 'in'; s.textContent = v; el.appendChild(s);
      } else { el.innerHTML = '<span>' + v + '</span>'; }
      prev[k] = v;
    }
    function upd() {
      var diff = target - Date.now();
      if (diff <= 0) {
        $('#countdown').style.display = 'none'; $('#cdNote').style.display = 'none';
        var dn = $('#cdDone'); dn.style.display = 'block';
        dn.textContent = diff > -6 * 3600e3 ? 'Alhamdulillah — the celebration has begun!' : 'Alhamdulillah — thank you for your duas and love.';
        return false;
      }
      var s = Math.floor(diff / 1000), d = Math.floor(s / 86400); s -= d * 86400;
      var h = Math.floor(s / 3600); s -= h * 3600; var m = Math.floor(s / 60); s -= m * 60;
      var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
      set('d', d < 100 ? p2(d) : String(d)); set('h', p2(h)); set('m', p2(m)); set('s', p2(s));
      return true;
    }
    if (upd()) var iv = setInterval(function () { if (!upd()) clearInterval(iv); }, 1000);
  })();

  // calendar + share + replay
  (function () {
    var isApple = /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent);
    function z(d) { return new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
    $('#calBtn').addEventListener('click', function () {
      var s = z(CONFIG.eventStart), e = z(CONFIG.eventEnd);
      if (isApple) {
        var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Barat Invitation//EN', 'BEGIN:VEVENT',
          'UID:barat-kainat-areeb-20261230@invite', 'DTSTAMP:' + z(Date.now()), 'DTSTART:' + s, 'DTEND:' + e,
          'SUMMARY:' + CONFIG.title, 'LOCATION:' + CONFIG.venue.replace(/,/g, '\\,'), 'DESCRIPTION:' + CONFIG.details.replace(/,/g, '\\,'),
          'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + CONFIG.title, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
        var a = document.createElement('a');
        a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
        a.download = 'Barat-Kainat-Areeb.ics'; document.body.appendChild(a); a.click(); a.remove();
      } else {
        var url = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(CONFIG.title) +
          '&dates=' + s + '/' + e + '&details=' + encodeURIComponent(CONFIG.details) + '&location=' + encodeURIComponent(CONFIG.venue);
        window.open(url, '_blank', 'noopener');
      }
    });
    $('#shareBtn').addEventListener('click', function () {
      var data = { title: 'Kainat & Areeb · Barat Invitation', text: 'You are invited to the Barat of Kainat & Areeb — Tuesday, 30 December 2026, 1:00 PM, Sultanat Marquee, Bahawalpur.', url: location.href };
      if (navigator.share) { navigator.share(data).catch(function () { }); return; }
      var done = function () { toast('Link copied — paste it anywhere'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(location.href).then(done, function () { toast(location.href); });
      else toast(location.href);
    });
    $('#replayBtn').addEventListener('click', function () { window.scrollTo(0, 0); location.reload(); });
  })();

  /* ==================================================================
     BOOT
     ================================================================== */
  buildGate();
  window.addEventListener('resize', layoutGate);
  FX.start();
  var fontsReady = (document.fonts && document.fonts.ready) ? Promise.race([document.fonts.ready, wait(1500)]) : wait(300);
  fontsReady.then(function () {
    Hero.fit(); Hero.layout();
    requestAnimationFrame(function () { gate.classList.add('ready'); });
    setTimeout(function () { Sound.prerender(); }, 1800);
  });
  window.scrollTo(0, 0);
})();
