(function () {
  'use strict';

  /* ==================================================================
     Invitation details (edit here)
     ================================================================== */
  var CONFIG = {
    eventStart: '2026-12-30T13:00:00+05:00',
    eventEnd: '2026-12-30T17:00:00+05:00',
    title: 'Barat Ceremony — Kainat & Areeb',
    venue: 'Sultanat Marquee, Bahawalpur',
    details: 'Mr. & Mrs. Javed Buttar request the honour of your presence at the Barat ceremony of their beloved daughter Kainat Javed with Areeb Ali.',
    // Schedule of Events. Only the 1:00 PM start is printed on the card; the rest is a
    // suggested programme, so change the times and names here (or empty the list to hide it).
    schedule: [
      ['1:00', 'PM', 'Barat', 'Arrival'],
      ['2:00', 'PM', 'Nikah', 'Ceremony'],
      ['3:00', 'PM', 'Lunch', ''],
      ['4:30', 'PM', 'Rukhsati', '']
    ],
    musicOnByDefault: true
  };

  /* ------------------------------------------------------------------ utils */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var seg = function (t, a, b) { return clamp((t - a) / (b - a), 0, 1); };
  var easeIO = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var root = document.documentElement;
  var env = $('#env'), env3d = $('#env3d'), hero = $('#hero'), seal = $('#seal');

  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) { }
  window.scrollTo(0, 0);

  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ------------------------------------------------------------------ guest personalisation (?to=Name) */
  var guest = '';
  try {
    var qp = new URLSearchParams(location.search);
    guest = (qp.get('to') || qp.get('guest') || qp.get('name') || '').replace(/[+_]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 42);
  } catch (e) { guest = ''; }

  /* ------------------------------------------------------------------ artwork (inlined at build) */
  // The envelope's artwork arrives in the first call, the invitation's in the second.
  var resolveEnv, resolvePage;
  var envReady = new Promise(function (r) { resolveEnv = r; });
  var pageReady = new Promise(function (r) { resolvePage = r; });
  var calls = 0;
  function decodeAll(a, keys, done) {
    keys = keys.filter(function (k) { return a[k]; });
    var left = keys.length; if (!left) { done(); return; }
    keys.forEach(function (k) {
      var img = new Image(); img.decoding = 'async';
      var fin = function () { if (--left === 0) done(); };
      img.onload = img.onerror = fin; img.src = a[k];
      if (img.decode) img.decode().catch(function () { });
    });
    setTimeout(done, 3000);
  }
  window.__setAssets = function (a) {
    Object.keys(a).forEach(function (k) {
      root.style.setProperty(k === 'bism' ? '--bism' : '--img-' + k, 'url("' + a[k] + '")');
    });
    calls++;
    if (calls === 1) decodeAll(a, ['envside', 'envbot', 'envtop', 'seal'], resolveEnv);
    else decodeAll(a, ['heroback', 'heroarch', 'swans', 'rosesl', 'rosesr', 'envsidegold', 'envbotgold', 'envsideline', 'envbotline'], resolvePage);
  };

  /* ==================================================================
     AUDIO — procedural harp + celesta (Pachelbel's Canon in D, public domain)
     ================================================================== */
  var Sound = (function () {
    var SR = 44100, ctx = null, master, musicBus, sfxBus, timer = null;
    var muted = !CONFIG.musicOnByDefault, musicOn = false, wasRunning = false;
    var bufs = {}, rendered = false, rendering = false, waiting = [], tick = 0, nextT = 0;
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
    // pre-render the instrument samples in small slices so the page never stutters
    function prerender(done) {
      if (done) waiting.push(done);
      if (rendered) { flush(); return; }
      if (rendering) return;
      rendering = true;
      var jobs = [], seen = {};
      function add(kind, m) { var key = kind + m; if (!seen[key]) { seen[key] = 1; jobs.push([kind, m]); } }
      CHIME.forEach(function (m) { add('b', m); });
      CH.forEach(function (c) { var t = c[1] ? 3 : 4; [c[0], c[0] + 7, c[0] + 12, c[0] + 12 + t].forEach(function (m) { add('h', m); }); });
      V1.forEach(function (m) { add('b', m); add('h', m - 12); });
      V2.forEach(function (m) { add('b', m); add('h', m - 12); });
      V3.forEach(function (m) { add('b', m); });
      var idle = window.requestIdleCallback || function (cb) { return setTimeout(function () { cb(); }, 16); };
      (function step() {
        var t0 = performance.now();
        while (jobs.length && (performance.now() - t0 < 9)) {
          var j = jobs.shift(); bufs[j[0] + j[1]] = j[0] === 'h' ? harp(j[1]) : bell(j[1]);
        }
        if (jobs.length) idle(step); else { rendered = true; rendering = false; flush(); }
      })();
    }
    function flush() { var w = waiting; waiting = []; w.forEach(function (f) { f(); }); }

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
      if (ctx) { if (ctx.state === 'suspended' && !muted && ctx.resume) ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
      try { ctx = new AC(); } catch (e) { ctx = null; return; }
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
      master.gain.setValueAtTime(0, ctx.currentTime);
      if (!muted) master.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
      prerender();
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
      if (nextT < ctx.currentTime - .5) nextT = ctx.currentTime + .05;  // after a pause, don't rush to catch up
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
      musicOn = true;
      prerender(function () { nextT = ctx.currentTime + .15; tick = 0; timer = setInterval(schedule, 60); schedule(); });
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
    // the wax seal giving way
    function crack() {
      if (!ctx) return; var t = ctx.currentTime + .01;
      var s = ctx.createBufferSource(); s.buffer = noise(.14);
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = .8;
      var g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.34, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .12);
      s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(t);
      var o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(46, t + .2);
      var og = ctx.createGain(); og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(.42, t + .012); og.gain.exponentialRampToValueAtTime(.0001, t + .3);
      o.connect(og); og.connect(sfxBus); o.start(t); o.stop(t + .32);
    }
    // paper sliding: the flap lifting
    function whoosh() {
      if (!ctx) return; var t = ctx.currentTime + .03;
      var s = ctx.createBufferSource(); s.buffer = noise(1.8);
      var lp = ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.Q.value = .7;
      lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(2200, t + .8); lp.frequency.exponentialRampToValueAtTime(500, t + 1.6);
      var g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.07, t + .6); g.gain.exponentialRampToValueAtTime(.0001, t + 1.7);
      s.connect(lp); lp.connect(g); g.connect(sfxBus); s.start(t);
    }
    // a shimmer of bells as the light rises
    function chime(soft) {
      if (!ctx) return;
      prerender(function () {
        var t = ctx.currentTime + .05, v = soft ? .3 : .55;
        [86, 90, 93, 98].forEach(function (m, i) { play('b', m, t + i * .09, v, -.4 + i * .27); });
        for (var i = 0; i < 6; i++) play('b', CHIME[(i * 3) % CHIME.length], t + .5 + i * .14 + Math.random() * .05, v * .4, rand(-.7, .7));
      });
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
     FX — gold motes and sparks (envelope), drifting petals (hero),
     falling gold leaf (location). One canvas over the column.
     ================================================================== */
  var FX = (function () {
    var cv = $('#fx'), cx = cv.getContext('2d');
    var W = 0, H = 0, DPR = 1, last = 0, running = false;
    var dust = [], petals = [], sparks = [];
    var target = 0, mode = 'none', dustOn = false;
    var sprites = { blush: [], gold: [], glow: null, star: null };
    var ox = 0, oy = 0;

    function resize() {
      DPR = Math.min(2, window.devicePixelRatio || 1);
      var r = cv.getBoundingClientRect();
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
        var sh = g.createLinearGradient(-w / 2, 0, w / 2, 0); sh.addColorStop(0, 'rgba(90,20,30,.16)'); sh.addColorStop(.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(255,255,255,.18)');
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(-w / 2, -h / 2, w, h);
      });
    }
    // a torn flake of gold leaf
    function flakeSprite(c0, c1, seed) {
      return sprite(40, 40, function (g, w, h) {
        g.translate(w / 2, h / 2);
        var n = 5 + (seed % 2), pts = [];
        for (var i = 0; i < n; i++) {
          var a = i / n * Math.PI * 2 + Math.sin(seed * 7.3 + i * 2.1) * .35;
          var r = w * (.3 + .16 * Math.abs(Math.sin(seed * 3.7 + i * 1.9)));
          pts.push([Math.cos(a) * r, Math.sin(a) * r * .78]);
        }
        var gr = g.createLinearGradient(-w * .4, -h * .4, w * .4, h * .4);
        gr.addColorStop(0, c0); gr.addColorStop(.55, c1); gr.addColorStop(1, c0);
        g.fillStyle = gr; g.beginPath();
        pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
        g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,246,214,.7)'; g.lineWidth = .8; g.stroke();
      });
    }
    function makeSprites() {
      [['#f7d9dc', '#e2a7b1'], ['#fbeae6', '#eec5c1'], ['#f1c0c8', '#d28b99'], ['#fff7f3', '#efd3cc'], ['#e9a9b4', '#b96677']].forEach(function (c) {
        sprites.blush.push(petalSprite(c[0], c[1], 'rgba(255,255,255,.5)'));
      });
      [['#fff0c2', '#c99441'], ['#f9dc96', '#b07a2b'], ['#ffe7aa', '#d6a24c'], ['#f3d28a', '#a8722a']].forEach(function (c, i) {
        sprites.gold.push(flakeSprite(c[0], c[1], i + 1));
      });
      sprites.glow = sprite(64, 64, function (g, w) {
        var gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        gr.addColorStop(0, 'rgba(255,250,236,1)'); gr.addColorStop(.2, 'rgba(255,226,176,.8)'); gr.addColorStop(.5, 'rgba(226,170,110,.22)'); gr.addColorStop(1, 'rgba(226,170,110,0)');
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
    function newPetal(top) {
      var gold = mode === 'gold', set = gold ? sprites.gold : sprites.blush;
      var s = gold ? rand(11, 19) : rand(13, 21);
      return {
        gold: gold, img: set[(Math.random() * set.length) | 0], s: s, z: rand(.65, 1.2),
        x: rand(-10, W + 10), y: top ? rand(-H * .25, -20) : rand(-H * .1, H * .6),
        vy: gold ? rand(26, 46) : rand(30, 56), vx: rand(-10, 12), sway: rand(12, 34), sf: rand(.5, 1.2), sp: rand(0, 6.28),
        rot: rand(0, 6.28), vr: rand(-1.4, 1.4), flip: rand(0, 6.28), vf: rand(1.4, 3.6), tilt: rand(0, 6.28), vt: rand(.8, 2.2), a: rand(.8, 1)
      };
    }
    function setMode(m) {
      if (m === mode) return;
      mode = m;
      target = m === 'blush' ? (reduced ? 3 : 9) : m === 'gold' ? (reduced ? 4 : 15) : 0;
      if (target) { for (var i = petals.length; i < target * .5; i++) petals.push(newPetal(false)); kick(); }
    }
    function burst(x, y, n, power) {
      n = reduced ? Math.min(n, 16) : n;
      for (var i = 0; i < n; i++) {
        var a = rand(0, Math.PI * 2), v = rand(.25, 1) * (power || 420);
        sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - rand(20, 90), life: rand(.9, 2.1), t: 0, s: rand(4, 12), star: Math.random() < .5, g: rand(40, 120), drag: rand(1.8, 3) });
      }
      kick();
    }
    function setDust(on) {
      dustOn = on && !reduced;
      if (dustOn && !dust.length) {
        for (var i = 0, n = W < 700 ? 24 : 34; i < n; i++) dust.push({ x: rand(0, W), y: rand(0, H), r: rand(1.2, 3.2), vy: rand(-9, -2), vx: rand(-2.5, 2.5), tw: rand(0, 6.28), ts: rand(.8, 2.2), a: rand(.18, .5) });
      }
      kick();
    }
    function frame(now) {
      var dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cx.clearRect(0, 0, W, H);
      var i, p;
      cx.globalCompositeOperation = 'lighter';
      if (dustOn) {
        for (i = 0; i < dust.length; i++) {
          p = dust[i]; p.y += p.vy * dt; p.x += p.vx * dt; p.tw += p.ts * dt;
          if (p.y < -10) { p.y = H + 10; p.x = rand(0, W); }
          cx.globalAlpha = p.a * (.35 + .65 * Math.sin(p.tw) * Math.sin(p.tw));
          cx.drawImage(sprites.glow, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
        }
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
          if (petals.length > target || (p.gold !== (mode === 'gold'))) { petals.splice(i, 1); if (petals.length < target) petals.push(newPetal(true)); continue; }
          petals[i] = newPetal(true); continue;
        }
        // tumbling in 3D: squash on two axes; gold leaf glints as it turns
        var fx = Math.cos(p.flip), fy = .55 + .45 * Math.cos(p.tilt);
        cx.globalAlpha = p.gold ? p.a * (.55 + .45 * Math.abs(fx)) : p.a;
        cx.setTransform(DPR, 0, 0, DPR, 0, 0);
        cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale((Math.abs(fx) * .9 + .1) * p.z, fy * p.z);
        cx.drawImage(p.img, -p.s / 2, -p.s * .58, p.s, p.s * 1.16);
        if (p.gold && Math.abs(fx) > .93) {
          cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = (Math.abs(fx) - .93) * 9;
          cx.drawImage(sprites.glow, -p.s, -p.s, p.s * 2, p.s * 2);
          cx.globalCompositeOperation = 'source-over';
        }
      }
      cx.setTransform(DPR, 0, 0, DPR, 0, 0);
      cx.globalAlpha = 1;
      if (dustOn || sparks.length || petals.length || target) requestAnimationFrame(frame);
      else { running = false; cx.clearRect(0, 0, W, H); }
    }
    function kick() {
      if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame);
    }
    window.addEventListener('resize', resize);
    resize(); makeSprites();
    return {
      burst: function (x, y, n, p) { burst(x - ox, y - oy, n, p); },
      setMode: setMode, setDust: setDust, resize: resize
    };
  })();

  /* ==================================================================
     TILT — the envelope and the painted scene lean with the phone (or mouse)
     ================================================================== */
  var Tilt = (function () {
    var tx = 0, ty = 0, gx = 0, gy = 0, lastInput = -1e9, base = null, target = env3d;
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
    var lastKey = '';
    function loop(now) {
      requestAnimationFrame(loop);
      if (!target || reduced) return;
      if (target === hero && (window.pageYOffset || 0) > hero.offsetHeight) return;
      var idle = now - lastInput > 2500;
      var aX = idle ? Math.sin(now / 2300) * .35 : gx, aY = idle ? Math.sin(now / 3100) * .25 : gy;
      tx += (aX - tx) * .05; ty += (aY - ty) * .05;
      var key = tx.toFixed(3) + ',' + ty.toFixed(3);
      if (key === lastKey) return;
      lastKey = key;
      target.style.setProperty('--tx', tx.toFixed(3));
      target.style.setProperty('--ty', ty.toFixed(3));
    }
    requestAnimationFrame(loop);
    return { ask: ask, to: function (el) { target = el; lastKey = ''; } };
  })();

  /* ==================================================================
     HERO — the painted arch, fitted like a cover image; text in its units
     ================================================================== */
  function layoutHero() {
    var W = hero.clientWidth, H = hero.clientHeight;
    var u = Math.max(W / 1080, H / 2160);
    var hy = (H - 2160 * u) * .62;          // crop a little more from the top than from the roses
    hero.style.setProperty('--u', u.toFixed(5));
    hero.style.setProperty('--hy', hy.toFixed(1) + 'px');
  }

  /* ==================================================================
     THE ENVELOPE — tap: gold light sweeps the roses, the flap lifts with
     the seal, light pours out of the opening, and it dissolves into the
     invitation.
     ================================================================== */
  var opened = false;
  var Envelope = (function () {
    var t0 = 0, dist = 600, rw = 260, finished = false, cues = {};
    var set = function (k, v) { env.style.setProperty(k, v); };
    // glow strokes along each hairline (copies of the line, wider and softer)
    $$('.edge').forEach(function (svg) {
      var ln = $('.ln', svg);
      ['g2', 'g1'].forEach(function (c) { var p = ln.cloneNode(); p.setAttribute('class', c); svg.insertBefore(p, ln); });
    });
    function measure() {
      var W = env.clientWidth, H = env.clientHeight;
      dist = Math.sqrt(W * W / 4 + Math.pow(H * .54, 2));
      rw = Math.max(200, H * .33);
      set('--rw', rw.toFixed(0) + 'px');
    }
    function cue(name, t, at, fn) { if (t >= at && !cues[name]) { cues[name] = 1; fn(); } }
    function centre() {
      var r = env.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height * .44 };
    }
    function frame(now) {
      if (finished) return;
      var t = now - t0;
      if (reduced) {
        set('--press', (1 - .06 * Math.sin(Math.PI * seg(t, 0, 260))).toFixed(4));
        set('--flash', easeIO(seg(t, 80, 520)).toFixed(3));
        env.style.opacity = (1 - easeIO(seg(t, 520, 1150))).toFixed(3);
        cue('hero', t, 420, showHero);
        if (t < 1150) requestAnimationFrame(frame); else finish();
        return;
      }
      // 1 · the seal is pressed
      var press = t < 130 ? 1 - .075 * easeOut(t / 130) : 1 - .075 * (1 - easeOut(seg(t, 130, 560)));
      // 2 · a ring of golden light travels out from the seal across the embossed roses
      var sw = seg(t, 160, 2150);
      var sr = (.35 * easeOut(sw) + .65 * sw) * (dist + rw);
      var gold = sw > 0 && sw < 1 ? 1 : 0;
      // 3 · the top flap lifts toward us, carrying the seal
      var lift = easeIO(seg(t, 1450, 2750)) * 37;
      // 4 · light from inside; the side and bottom flaps part
      var glow = easeOut(seg(t, 2350, 3600));
      var part = easeIO(seg(t, 2500, 4150));
      var spill = easeOut(seg(t, 2500, 3750)) * (1 - .35 * seg(t, 4500, 5000));
      // 5 · the roses light up in gold outline
      var lines = easeOut(seg(t, 3150, 4100)) * (1 - seg(t, 5000, 5400));
      var lr = easeOut(seg(t, 3150, 4700)) * (dist + 160);
      // 6 · a flood of light, and the invitation appears through it
      var flash = easeIO(seg(t, 4550, 5250));
      var fade = easeIO(seg(t, 5100, 6100));

      // the seal stays on the flap's tip: project the tip through the flap's perspective
      var a = lift * Math.PI / 180, hgt = env.clientHeight * .46, z = hgt * Math.sin(a), k = 1300 / (1300 - z);
      seal.style.setProperty('--sy', (hgt * (Math.cos(a) - 1) * k).toFixed(2) + 'px');
      seal.style.setProperty('--ss', k.toFixed(4));
      set('--press', press.toFixed(4));
      set('--sr', sr.toFixed(1) + 'px');
      set('--gold', gold);
      set('--lift', lift.toFixed(3));
      set('--glow', glow.toFixed(3));
      set('--part', part.toFixed(4));
      set('--spill', spill.toFixed(3));
      set('--lines', lines.toFixed(3));
      set('--lr', lr.toFixed(1) + 'px');
      set('--flash', flash.toFixed(3));
      env.style.opacity = (1 - fade).toFixed(3);

      cue('chime', t, 220, function () { Sound.chime(); });
      cue('whoosh', t, 1400, function () { Sound.whoosh(); });
      cue('lit', t, 2400, function () { env.classList.add('lit'); });
      cue('burst', t, 2850, function () { var c = centre(); FX.burst(c.x, c.y, 70, 460); Sound.chime(true); });
      cue('burst2', t, 3500, function () { var c = centre(); FX.burst(c.x, c.y, 40, 300); });
      cue('dust', t, 4600, function () { FX.setDust(false); });
      cue('hero', t, 4750, showHero);
      if (t < 6100) requestAnimationFrame(frame); else finish();
    }
    function open() {
      if (opened) return;
      opened = true;
      Sound.unlock(); Sound.startMusic(); Sound.crack();
      Tilt.ask();
      env.classList.add('opening');
      measure();
      t0 = performance.now();
      requestAnimationFrame(frame);
      setTimeout(finish, 9000);   // safety net (e.g. if frames are throttled)
    }
    function finish() {
      if (finished) return;
      finished = true;
      showHero();
      env.classList.add('gone');
      env.setAttribute('aria-hidden', 'true');
      root.classList.remove('locked');
      FX.setDust(false);
      Tilt.to(hero);
      $('#musicBtn').classList.add('show'); syncMusic();
      onScroll();
    }
    env.addEventListener('click', open);
    window.addEventListener('keydown', function (e) {
      if (!opened && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); }
    });
    window.addEventListener('resize', function () { if (!opened) measure(); });
    return { open: open };
  })();

  var heroShown = false;
  function showHero() {
    if (heroShown) return;
    heroShown = true;
    hero.classList.add('go');
    setTimeout(function () { hero.classList.add('show'); }, reduced ? 0 : 120);
  }

  /* ==================================================================
     REVEALS — each line blurs into view as it scrolls up
     ================================================================== */
  var io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function (entries) {
      var batch = 0;
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        el.style.setProperty('--d', (batch++ * 140) + 'ms');
        el.classList.add('in');
        io.unobserve(el);
        if (el.id === 'countdown') Countdown.start();
      });
    }, { rootMargin: '0px 0px -9% 0px', threshold: .12 });
    $$('.rv').forEach(function (el) { io.observe(el); });
    io.observe($('#countdown'));
  } else {
    $$('.rv').forEach(function (el) { el.classList.add('in'); });
    $('#countdown').classList.add('in');
  }

  /* ==================================================================
     COUNTDOWN
     ================================================================== */
  var Countdown = (function () {
    var target = new Date(CONFIG.eventStart).getTime(), timer = null;
    var els = {}; $$('#countdown b').forEach(function (b) { els[b.dataset.k] = b; });
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function put(el, v) {
      if (el.textContent === v) return;
      el.textContent = v;
      if (el.parentNode.classList.contains('in')) { el.classList.remove('tick'); void el.offsetWidth; el.classList.add('tick'); }
    }
    function tick() {
      var d = Math.max(0, target - Date.now());
      if (d <= 0) { $('#countdown').hidden = true; $('#cdDone').hidden = false; clearInterval(timer); return; }
      var s = Math.floor(d / 1000);
      put(els.d, pad(Math.floor(s / 86400))); put(els.h, pad(Math.floor(s / 3600) % 24));
      put(els.m, pad(Math.floor(s / 60) % 60)); put(els.s, pad(s % 60));
    }
    tick();
    return { start: function () { tick(); if (!timer) timer = setInterval(tick, 1000); } };
  })();

  /* ==================================================================
     SCHEDULE — a rose travels down the line as the guest scrolls
     ================================================================== */
  var Timeline = (function () {
    var tl = $('#tl'), list = $('#tlList'), line = $('#tlLine'), fill = $('#tlFill'), rose = $('#tlRose');
    var rows = [], dots = [], lastY = -1;
    if (!CONFIG.schedule.length) { $('#schedSec').hidden = true; return { layout: function () { }, update: function () { } }; }
    CONFIG.schedule.forEach(function (ev) {
      var li = document.createElement('li'); li.className = 'tl-row';
      var tm = document.createElement('span'); tm.className = 'tl-time';
      tm.appendChild(document.createTextNode(ev[0]));
      var sm = document.createElement('small'); sm.textContent = ev[1]; tm.appendChild(sm);
      var dot = document.createElement('span'); dot.className = 'tl-dot';
      var nm = document.createElement('span'); nm.className = 'tl-ev';
      nm.appendChild(document.createTextNode(ev[2]));
      if (ev[3]) { nm.appendChild(document.createElement('br')); nm.appendChild(document.createTextNode(ev[3])); }
      li.appendChild(tm); li.appendChild(dot); li.appendChild(nm);
      list.appendChild(li); rows.push(li);
    });
    function layout() {
      dots = rows.map(function (r) { return r.offsetTop + r.offsetHeight / 2; });
      line.style.top = dots[0] + 'px';
      line.style.height = (dots[dots.length - 1] - dots[0]) + 'px';
      lastY = -1; update();
    }
    function update() {
      if (!dots.length) return;
      var r = tl.getBoundingClientRect(), vh = window.innerHeight;
      if (r.bottom < -100 || r.top > vh + 100) return;
      var y = clamp(vh * .56 - r.top, dots[0], dots[dots.length - 1]);
      if (Math.abs(y - lastY) < .3) return;
      lastY = y;
      rose.style.setProperty('--ry', y.toFixed(1) + 'px');
      rose.style.setProperty('--rr', ((y - dots[0]) * .45).toFixed(1) + 'deg');
      fill.style.setProperty('--fill', (y - dots[0]).toFixed(1) + 'px');
      rows.forEach(function (row, i) { row.classList.toggle('on', dots[i] <= y + 6); });
    }
    return { layout: layout, update: update };
  })();

  /* ==================================================================
     SCROLL — hero parallax, the timeline rose, which petals fall
     ================================================================== */
  var ticking = false, locSec = $('#locSec');
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  function update() {
    ticking = false;
    var y = window.pageYOffset || root.scrollTop || 0, hh = hero.offsetHeight;
    if (y <= hh + 40) hero.style.setProperty('--py', (reduced ? 0 : Math.min(y, hh)).toFixed(1));
    Timeline.update();
    if (!opened) return;
    var m = 'none';
    if (y < hh * .7) m = 'blush';
    else if (locSec.getBoundingClientRect().top < window.innerHeight * .85) m = 'gold';
    FX.setMode(m);
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ==================================================================
     PAGE FEATURES — calendar, share, replay, music
     ================================================================== */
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
    window.open('https://wa.me/?text=' + encodeURIComponent(data.text + ' ' + url), '_blank', 'noopener');
  });
  $('#replayBtn').addEventListener('click', function () { window.scrollTo(0, 0); location.reload(); });

  function syncMusic() {
    var mb = $('#musicBtn'), m = Sound.isMuted();
    mb.classList.toggle('muted', m); mb.setAttribute('aria-pressed', String(m));
    mb.setAttribute('aria-label', m ? 'Play music' : 'Pause music');
  }
  $('#musicBtn').addEventListener('click', function (e) { e.stopPropagation(); Sound.unlock(); Sound.toggle(); Sound.startMusic(); syncMusic(); });

  /* ==================================================================
     BOOT
     ================================================================== */
  function layoutAll() { layoutHero(); Timeline.layout(); FX.resize(); onScroll(); }
  var rz = null;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(layoutAll, 120); });
  layoutAll();
  var fontsReady = (document.fonts && document.fonts.ready) ? Promise.race([document.fonts.ready, new Promise(function (r) { setTimeout(r, 1500); })]) : Promise.resolve();
  Promise.all([envReady, fontsReady]).then(function () {
    document.body.classList.add('ready');
    env.classList.add('show');
    FX.setDust(true);
    layoutAll();
    setTimeout(function () { Sound.prerender(); }, 900);
  });
  pageReady.then(function () { layoutAll(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { Timeline.layout(); });
})();
