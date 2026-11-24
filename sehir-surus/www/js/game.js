/* Şehir Sürüş — three.js r145 (global build) ile görüntü + kontrol + ses */
(function () {
  'use strict';
  var P = window.Physics, T = window.THREE, WK = window.Walker;
  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (x, a, b) { return x < a ? a : (x > b ? b : x); };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  };
  var isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

  /* ---------------- Dünya sabitleri ---------------- */
  var WORLD = { hx: 640, hz: 385 };
  var HOME = { x: 153, z: 70, hx: 5.8, hz: 3.6 };
  var MOSQUE = { x: -224, z: 80, y: -3.0 };            // cami avlusunun zemini modelde 3 m yüksekte -> yer seviyesine indirilir
  var RUG = { x: -224, z: 88.5 };                       // seccade: cami binasına (−z) bakar
  var PARK = { x: 146, z: 57.5, yaw: Math.PI / 2 };     // araç evin önünde park halinde
  var DOOR = { x: 153, z: 63.6, yaw: 0 };               // karakterin evden çıktığı nokta
  var TOWERS = [[162, -88, 1.0], [162, -36, 0.82], [81.5, -72, 1.15]];
  var MOTEL = { x: -233, z: -71 }, ABAND = { x: 72, z: 98 };
  var IX = -2000, IZ = -2000;                           // cami içi: sahnenin çok uzağında ayrı bir bölge
  var MDOOR = { x: MOSQUE.x, z: 82.6 };                 // cami dış kapısının önü (tetik noktası); kapı yüzeyi z≈81
  var CLOCK_RATE = 1;                                   // 1 gerçek saniye = 1 oyun dakikası

  var DEFS = {
    ducati: { label: 'Güç Cruiser', sub: 'Güçlü motor · otoban', kind: 'bike', file: 'ducati', paint: true, cam: { dist: 4.8, height: 2.0, look: 1.0, hood: [0, 1.32, -0.2] }, L2: 0.807, rake: 0.52,
      ride: { hip: [0, 0.84, 0.42], feet: [[-0.23, 0.33, -0.14], [0.23, 0.33, -0.14]], grip: [[-0.38, 0.06, -0.1], [0.38, 0.06, -0.1]], lean: 0.32 } },
    pcx: { label: 'Şehir Scooteri', sub: 'Kurye için ideal · çevik', kind: 'bike', file: 'pcx', paint: true, cam: { dist: 4.4, height: 1.9, look: 1.0, hood: [0, 1.32, -0.15] } },
    civic: { label: 'Spor Hatchback', sub: 'Önden çekişli · güçlü', kind: 'car', file: 'civic', paint: true, cam: { dist: 8.2, height: 2.7, look: 1.0, hood: [-0.36, 1.12, -0.2] }, blob: [2.2, 5.4] },
    peugeot: { label: 'Aile Sedanı', sub: 'Önden çekişli · rahat', kind: 'car', file: 'peugeot', paint: true, cam: { dist: 8.2, height: 2.7, look: 1.0, hood: [-0.36, 1.12, -0.2] }, blob: [2.1, 5.2] },
    police: { label: 'Polis Arabası', sub: 'V8 · arkadan itişli · siren', kind: 'car', file: 'police', paint: false, cam: { dist: 8.6, height: 3.1, look: 1.1, hood: [0, 1.28, -0.5] }, blob: [2.7, 6.2] }
  };
  var ORDER = ['civic', 'peugeot', 'police', 'pcx', 'ducati'];
  var COLORS = [
    { n: 'Kırmızı', h: 0xc4161c }, { n: 'Mavi', h: 0x1d4ed8 }, { n: 'Beyaz', h: 0xf1f1f1 }, { n: 'Siyah', h: 0x15171a },
    { n: 'Gümüş', h: 0xb5b9c0 }, { n: 'Sarı', h: 0xf2b500 }, { n: 'Yeşil', h: 0x1f8a4c }, { n: 'Turuncu', h: 0xff6a13 }
  ];

  /* ---------------- Renderer / sahne ---------------- */
  var canvas = $('c'), renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { window.__showErr('Bu cihazda 3B grafik (WebGL) açılamadı.'); return; }
  renderer.outputEncoding = T.sRGBEncoding; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  var QUALITY = ['Düşük', 'Orta', 'Yüksek'];
  var quality = parseInt(store.get('quality', isTouch ? '1' : '2'), 10); if (!(quality >= 0 && quality <= 2)) quality = 1;
  var scene = new T.Scene();
  var SKY_TOP = new T.Color(0x4f86c6), SKY_HOR = new T.Color(0xcfe0ee);
  scene.background = SKY_HOR.clone();
  scene.fog = new T.Fog(0xcfe0ee, 160, 620);
  var camera = new T.PerspectiveCamera(62, 1, 0.3, 1200);
  function applyQuality() {
    var dpr = window.devicePixelRatio || 1;
    var pr = quality === 0 ? Math.min(dpr, 0.75) : quality === 1 ? Math.min(dpr, 1.25) : Math.min(dpr, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    scene.fog.near = [90, 140, 180][quality]; scene.fog.far = [330, 520, 760][quality];
    camera.far = [420, 700, 1200][quality]; camera.updateProjectionMatrix();
    var s = 'Kalite: ' + QUALITY[quality];
    $('btnQuality').textContent = s; $('pQuality').textContent = s;
  }
  var hemi = new T.HemisphereLight(0xdfeaff, 0x70706a, 0.95); scene.add(hemi);
  var sun = new T.DirectionalLight(0xfff0d8, 1.55); sun.position.set(120, 200, 80); scene.add(sun);

  var skyMesh, groundMesh;
  (function () {
    var g = new T.SphereGeometry(1000, 24, 12), col = [], p = g.attributes.position;
    for (var i = 0; i < p.count; i++) { var h = clamp(p.getY(i) / 1000, 0, 1); var c = SKY_HOR.clone().lerp(SKY_TOP, Math.pow(h, 0.6)); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    var m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
    m.renderOrder = -10; scene.add(m); skyMesh = m;
    var ground = new T.Mesh(new T.PlaneGeometry(6000, 6000), new T.MeshLambertMaterial({ color: 0x6b6f66 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.6; scene.add(ground); groundMesh = ground;
  })();

  function onResize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight); camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', onResize); window.addEventListener('orientationchange', function () { setTimeout(onResize, 200); });
  applyQuality(); onResize();

  /* ---------------- Yükleme ---------------- */
  var prog = {};
  function setProgress() {
    var k, a = 0, n = 0; for (k in prog) { a += prog[k]; n++; }
    var p = n ? a / n : 0;
    $('loadbar').style.width = Math.round(clamp(p, 0, 1) * 100) + '%';
    $('loadmsg').textContent = 'Yükleniyor… %' + Math.round(clamp(p, 0, 1) * 100);
  }
  function isGLB(buf) { return buf && buf.byteLength > 12 && new Uint8Array(buf, 0, 4).join() === '103,108,84,70'; }
  function b64ToBuf(t) { var bin = atob(t.replace(/\s+/g, '')), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function fetchParts(url) {   // url.b64.0.txt, url.b64.1.txt ...
    var chunks = [], i = 0;
    function next() {
      return fetch(url + '.b64.' + i + '.txt').then(function (r) {
        if (!r.ok) { if (i === 0) throw new Error(url + ' yüklenemedi'); return null; }
        return r.text().then(function (t) { chunks.push(b64ToBuf(t)); i++; return next(); });
      });
    }
    return next().then(function () {
      var n = 0, k; for (k = 0; k < chunks.length; k++) n += chunks[k].length;
      var out = new Uint8Array(n), o = 0; for (k = 0; k < chunks.length; k++) { out.set(chunks[k], o); o += chunks[k].length; } return out.buffer;
    });
  }
  /* Önce .glb dosyası; sunucu .glb sunmuyorsa (web yayını) base64 metin kopyası (tek parça ya da parçalı). */
  function fetchModel(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('yok'); return r.arrayBuffer(); })
      .then(function (b) { if (!isGLB(b)) throw new Error('glb değil'); return b; })
      .catch(function () {
        return fetch(url + '.b64.txt').then(function (r) { if (!r.ok) throw new Error('yok'); return r.text(); }).then(function (t) { return b64ToBuf(t).buffer; })
          .catch(function () { return fetchParts(url); });
      });
  }
  function loadGLB(url, key) {
    if (key) { prog[key] = 0; setProgress(); }
    return fetchModel(url).then(function (buf) {
      return new Promise(function (res, rej) {
        new T.GLTFLoader().parse(buf, '', function (g) { if (key) { prog[key] = 1; setProgress(); } res(g); }, function () { rej(new Error(url + ' okunamadı')); });
      });
    });
  }
  var aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  /* ---------------- Yardımcılar ---------------- */
  function blobTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d');
    var g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
  }
  var blobTex = blobTexture();
  function makeBlob(w, l) {
    var m = new T.Mesh(new T.PlaneGeometry(w, l), new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.04; m.renderOrder = 1; return m;
  }
  function prepModel(model) {
    model.traverse(function (o) {
      if (!o.isMesh) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(function (m) { if (m.map) m.map.anisotropy = aniso; });
    });
  }
  function find(model, name) { var r = null; model.traverse(function (o) { if (!r && o.name === name) r = o; }); return r; }
  function srgbColor(hex) { var c = new T.Color(hex); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return c; }
  function angDiff(a, b) { var d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }

  /* ---------------- Karakter ---------------- */
  var hero = new WK.Character().makeHero();
  scene.add(hero.root);
  var heroAttached = null;     // 'bike' iken motorun model grubu
  var V3 = function (x, y, z) { return new T.Vector3(x, y, z); };
  var RIDE = { hip: V3(0, 0.87, 0.4), feet: [V3(-0.2, 0.3, -0.03), V3(0.2, 0.3, -0.03)], gripLocal: [V3(-0.33, 0.08, -0.003), V3(0.33, 0.08, -0.003)], lean: 0.5 };
  var _g0 = V3(0, 0, 0), _g1 = V3(0, 0, 0), rideO = { mode: 'ride', hip: RIDE.hip, feet: RIDE.feet, grips: [_g0, _g1], lean: RIDE.lean };
  var rideDuc = { mode: 'ride', hip: V3(0, 0, 0), feet: [V3(0, 0, 0), V3(0, 0, 0)], grips: [_g0, _g1], lean: 0.3 };
  function riderCfg(rd) {
    if (!rd.cfg) { rd.cfg = { gripLocal: [V3(rd.grip[0][0], rd.grip[0][1], rd.grip[0][2]), V3(rd.grip[1][0], rd.grip[1][1], rd.grip[1][2])] };
      rideDuc.hip.set(rd.hip[0], rd.hip[1], rd.hip[2]); rideDuc.feet[0].set(rd.feet[0][0], rd.feet[0][1], rd.feet[0][2]); rideDuc.feet[1].set(rd.feet[1][0], rd.feet[1][1], rd.feet[1][2]); rideDuc.lean = rd.lean; }
    return rd.cfg;
  }
  function attachHeroTo(parent) {
    if (hero.root.parent === parent) return;
    if (hero.root.parent) hero.root.parent.remove(hero.root);
    parent.add(hero.root); hero.root.position.set(0, 0, 0); hero.root.rotation.set(0, 0, 0);
  }

  /* ---------------- Araç görselleri ---------------- */
  var STEER_AX = new T.Vector3(0, Math.cos(0.47), Math.sin(0.47));
  function envMenuNow() { return envMenu ? envTex : envDay; }
  function buildVehicle(id, gltf) {
    var def = DEFS[id], model = gltf.scene; prepModel(model);
    var root = new T.Group(), paintMats = [];
    model.traverse(function (o) { if (o.isMesh && o.material && vehMats.indexOf(o.material) < 0) { vehMats.push(o.material); o.material.envMap = envMenuNow(); o.material.envMapIntensity = 0.8; } });
    model.traverse(function (o) { if (o.isMesh && o.material && o.material.name === 'paint' && paintMats.indexOf(o.material) < 0) paintMats.push(o.material); });
    var vis = { id: id, def: def, root: root, model: model, paintMats: paintMats, camCfg: def.cam, siren: id === 'police' };
    vis.paint = function (hex) { if (!def.paint) return; var c = srgbColor(hex); paintMats.forEach(function (m) { m.color.copy(c); }); };
    if (def.kind === 'car') {
      var tilt = new T.Group(); root.add(tilt); tilt.add(model); root.add(makeBlob(def.blob[0], def.blob[1]));
      var w = { fl: find(model, 'wheel_fl'), fr: find(model, 'wheel_fr'), rl: find(model, 'wheel_rl'), rr: find(model, 'wheel_rr') };
      ['fl', 'fr', 'rl', 'rr'].forEach(function (k) { if (w[k]) w[k].rotation.order = 'YXZ'; });
      var body = find(model, 'body'); if (id === 'police' && body && body.material) { body.material.metalness = 0.35; body.material.roughness = 0.38; }
      var bar = find(model, 'lightbar'), barMat = bar && bar.material;
      if (barMat && barMat.map) { barMat.emissiveMap = barMat.map; barMat.emissive = new T.Color(0xffffff); barMat.emissiveIntensity = 0; }
      vis.update = function (ph, t, sirenOn) {
        var mp = ph.modelPos(); root.position.set(mp[0], 0, mp[1]); root.rotation.set(0, ph.yaw, 0);
        tilt.rotation.set(ph.bodyPitch, 0, ph.bodyRoll);
        if (w.fl) { w.fl.rotation.y = ph.steerAngle; w.fl.rotation.x = -ph.wheelRot; }
        if (w.fr) { w.fr.rotation.y = ph.steerAngle; w.fr.rotation.x = -ph.wheelRot; }
        if (w.rl) w.rl.rotation.x = -ph.wheelRotRear; if (w.rr) w.rr.rotation.x = -ph.wheelRotRear;
        if (barMat) { var ph8 = Math.floor(t * 8) % 8, on = sirenOn ? 1 : 0, a = on && (ph8 < 3 || (ph8 >= 4 && ph8 < 7)) ? 1 : 0; barMat.emissiveIntensity = on ? (a ? 1.6 : 0.1) : 0; }
      };
      var hw = id === 'police' ? 0.75 : 0.78, rz = id === 'police' ? 1.4 : 1.3;
      vis.smokeAnchors = [[-hw, 0.1, rz], [hw, 0.1, rz]];
    } else {
      var lean = new T.Group(), pitchG = new T.Group();
      root.add(lean); lean.add(pitchG); var L2 = def.L2 || 0.6475; pitchG.position.set(0, 0, L2); model.position.set(0, 0, -L2); pitchG.add(model);
      var rd = def.ride, steerAx = new T.Vector3(0, Math.cos(def.rake || 0.47), Math.sin(def.rake || 0.47));
      root.add(makeBlob(1.1, 2.5));
      var wf = find(model, 'wheel_f'), wr = find(model, 'wheel_r'), st = find(model, 'steer');
      var q = new T.Quaternion();
      vis.seat = model;
      vis.update = function (ph) {
        var mp = ph.modelPos(); root.position.set(mp[0], 0, mp[1]); root.rotation.set(0, ph.yaw, 0);
        lean.rotation.set(0, 0, ph.bodyRoll); pitchG.rotation.set(ph.bodyPitch, 0, 0);
        if (wf) wf.rotation.x = -ph.wheelRot; if (wr) wr.rotation.x = -ph.wheelRotRear;
        if (st) st.quaternion.setFromAxisAngle(steerAx, clamp(ph.steerAngle * 1.7, -0.7, 0.7));
      };
      vis.rider = function (dt, speed) {
        var R = rd ? riderCfg(rd) : RIDE, o = rd ? rideDuc : rideO;
        if (st) { _g0.copy(R.gripLocal[0]).applyQuaternion(st.quaternion).add(st.position); _g1.copy(R.gripLocal[1]).applyQuaternion(st.quaternion).add(st.position); }
        hero.update(dt, o);
      };
      vis.smokeAnchors = [[0, 0.1, 0.65]];
    }
    root.visible = false; scene.add(root);
    return vis;
  }

  /* ---------------- Duman parçacıkları ---------------- */
  var smoke = (function () {
    var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d');
    var g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(235,235,235,.9)'); g.addColorStop(1, 'rgba(235,235,235,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var tex = new T.CanvasTexture(c), pool = [], N = 36, idx = 0;
    for (var i = 0; i < N; i++) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      s.visible = false; s.userData = { life: 0, max: 1, vy: 0 }; scene.add(s); pool.push(s);
    }
    return {
      emit: function (x, y, z) { var s = pool[idx++ % N]; s.position.set(x, y, z); s.userData.life = 1; s.userData.max = 1; s.userData.vy = 0.5 + Math.random() * 0.5; s.scale.setScalar(0.9); s.visible = true; s.material.opacity = 0.5; },
      update: function (dt) {
        for (var i = 0; i < N; i++) { var s = pool[i]; if (!s.visible) continue; s.userData.life -= dt * 0.9; if (s.userData.life <= 0) { s.visible = false; continue; }
          s.position.y += s.userData.vy * dt; var k = 1 - s.userData.life; s.scale.setScalar(0.9 + k * 3.2); s.material.opacity = 0.5 * s.userData.life; }
      }
    };
  })();

  /* ---------------- Ses ---------------- */
  var Snd = (function () {
    var ctx, master, noise, eng, sq, wind, siren, muted = store.get('mute', '0') === '1', ready = false;
    function noiseSrc() { var s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; return s; }
    function init() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try {
        ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
        var len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; noise = b;
        eng = {}; eng.o1 = ctx.createOscillator(); eng.o1.type = 'sawtooth'; eng.o2 = ctx.createOscillator(); eng.o2.type = 'square';
        eng.lp = ctx.createBiquadFilter(); eng.lp.type = 'lowpass'; eng.lp.frequency.value = 600; eng.g = ctx.createGain(); eng.g.gain.value = 0;
        eng.g2 = ctx.createGain(); eng.g2.gain.value = 0.5;
        eng.o1.connect(eng.lp); eng.o2.connect(eng.g2); eng.g2.connect(eng.lp); eng.lp.connect(eng.g); eng.g.connect(master); eng.o1.start(); eng.o2.start();
        sq = {}; sq.src = noiseSrc(); sq.bp = ctx.createBiquadFilter(); sq.bp.type = 'bandpass'; sq.bp.frequency.value = 1700; sq.bp.Q.value = 5; sq.g = ctx.createGain(); sq.g.gain.value = 0;
        sq.src.connect(sq.bp); sq.bp.connect(sq.g); sq.g.connect(master); sq.src.start();
        wind = {}; wind.src = noiseSrc(); wind.lp = ctx.createBiquadFilter(); wind.lp.type = 'lowpass'; wind.lp.frequency.value = 700; wind.g = ctx.createGain(); wind.g.gain.value = 0;
        wind.src.connect(wind.lp); wind.lp.connect(wind.g); wind.g.connect(master); wind.src.start();
        siren = {}; siren.o = ctx.createOscillator(); siren.o.type = 'square'; siren.o.frequency.value = 850; siren.lfo = ctx.createOscillator(); siren.lfo.frequency.value = 1.1; siren.lg = ctx.createGain(); siren.lg.gain.value = 260;
        siren.lfo.connect(siren.lg); siren.lg.connect(siren.o.frequency); siren.f = ctx.createBiquadFilter(); siren.f.type = 'lowpass'; siren.f.frequency.value = 2200; siren.g = ctx.createGain(); siren.g.gain.value = 0;
        siren.o.connect(siren.f); siren.f.connect(siren.g); siren.g.connect(master); siren.o.start(); siren.lfo.start();
        ready = true;
      } catch (e) { ctx = null; }
    }
    function set(param, v, tc) { param.setTargetAtTime(v, ctx.currentTime, tc || 0.05); }
    return {
      init: init,
      setMuted: function (m) { muted = m; store.set('mute', m ? '1' : '0'); if (ctx) set(master.gain, m ? 0 : 0.5, 0.05); },
      isMuted: function () { return muted; },
      update: function (ph, cfg, playing, sirenOn) {
        if (!ready) return;
        var k = cfg.type === 'bike' ? 3.2 : 4.0;
        var f = ph.rpm / 60 * k;
        set(eng.o1.frequency, f, 0.04); set(eng.o2.frequency, f * 0.5, 0.04);
        var thr = ph.throttle;
        set(eng.lp.frequency, 350 + 2600 * thr + ph.rpm * 0.1, 0.06);
        set(eng.g.gain, playing ? 0.07 + 0.14 * thr : 0, 0.08);
        set(sq.g.gain, playing ? ph.skid * 0.16 : 0, 0.05); set(sq.bp.frequency, 1500 + ph.speed * 12, 0.1);
        set(wind.g.gain, playing ? clamp(ph.speed / 60, 0, 1) * 0.22 : 0, 0.1);
        set(siren.g.gain, playing && sirenOn ? 0.05 : 0, 0.05);
      },
      crash: function (v) {
        if (!ready || v < 2.5) return;
        var s = noiseSrc(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 500 + v * 30;
        g.gain.setValueAtTime(clamp(v / 18, 0.1, 0.9), ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        s.connect(lp); lp.connect(g); g.connect(master); s.start(); s.stop(ctx.currentTime + 0.45);
      },
      silence: function () { if (!ready) return; set(eng.g.gain, 0, 0.05); set(sq.g.gain, 0, 0.05); set(wind.g.gain, 0, 0.05); set(siren.g.gain, 0, 0.05); }
    };
  })();

  /* ---------------- Durum ---------------- */
  var state = 'loading', mode = 'foot';           // mode: 'foot' | 'veh'
  var world = null, cur = null, curId = store.get('veh', 'civic'); if (!DEFS[curId]) curId = 'civic';
  var colorIdx = parseInt(store.get('color', '0'), 10) || 0; if (colorIdx < 0 || colorIdx >= COLORS.length) colorIdx = 0;
  var vehicles = {}, loadingVeh = {}, camMode = 0, sirenOn = false, camYaw = 0, shake = 0, camPos = new T.Vector3(), menuAng = 0.6, toastT = 0;
  var walker = { x: DOOR.x, z: DOOR.z, yaw: DOOR.yaw, speed: 0, turn: 0 };
  var cityGroup = new T.Group(), lifeGroup = new T.Group(); scene.add(cityGroup); scene.add(lifeGroup);
  var traffic = null, peds = null, graph = null, clsGrid = null, clsW = 0, clsH = 0, clsX0 = 0, clsZ0 = 0, cityInfo = null, wpt = null;
  var money = parseInt(store.get('money', '0'), 10) || 0, deliveries = parseInt(store.get('deliv', '0'), 10) || 0;
  function toast(s) { var t = $('toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 1700); }
  function show(id, on) { $(id).classList.toggle('hidden', !on); }

  /* ---------------- Girdi ---------------- */
  var keys = {}, touch = { left: 0, right: 0, gas: 0, brake: 0, hb: 0, wh: 0 };
  var steerIn = 0, actQueued = false;
  window.addEventListener('keydown', function (e) {
    Snd.init();
    keys[e.code] = 1;
    if (state === 'play' && dlg) {
      if (/^Digit[1-9]$/.test(e.code)) dialogueChoose(parseInt(e.code.slice(5), 10) - 1); else if (e.code === 'Escape' || e.code === 'KeyE') closeDialogue();
      e.preventDefault(); return;
    }
    if (state === 'play') {
      if (e.code === 'Escape' && pray.on) { endPrayer(false); return; }
      if (e.code === 'KeyC') cycleCam(); else if (e.code === 'KeyR') resetVehicle(); else if (e.code === 'KeyF') toggleSiren();
      else if (e.code === 'KeyE' && !e.repeat) actQueued = true; else if (e.code === 'KeyJ' && !e.repeat) toggleJob();
      else if (e.code === 'Escape' || e.code === 'KeyP') setState('pause');
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    } else if (state === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) setState('play');
    else if (state === 'menu' && (e.code === 'Enter')) startGame(false);
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = 0; });
  window.addEventListener('blur', function () { keys = {}; });
  function bindHold(id, prop) {
    var el = $(id), ids = {};
    function on(e) { e.preventDefault(); Snd.init(); ids[e.pointerId] = 1; touch[prop] = 1; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (x) { } }
    function off(e) { delete ids[e.pointerId]; if (!Object.keys(ids).length) { touch[prop] = 0; el.classList.remove('on'); } }
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  bindHold('bL', 'left'); bindHold('bR', 'right'); bindHold('bGas', 'gas'); bindHold('bBrake', 'brake'); bindHold('bHB', 'hb'); bindHold('bWh', 'wh');
  $('bAct').addEventListener('pointerdown', function (e) { e.preventDefault(); Snd.init(); actQueued = true; });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (!(e.target.closest && e.target.closest('.panel, .scroll'))) e.preventDefault(); }, { passive: false });
  function readInput(dt) {
    var l = keys.ArrowLeft || keys.KeyA || touch.left, r = keys.ArrowRight || keys.KeyD || touch.right;
    var target = (r ? 1 : 0) - (l ? 1 : 0);
    var rate = target === 0 ? 7 : (cur && cur.def.kind === 'bike' ? 3.4 : 5);
    var d = target - steerIn; steerIn += clamp(d, -rate * dt, rate * dt);
    return {
      steer: steerIn, rawSteer: target,
      throttle: (keys.ArrowUp || keys.KeyW || touch.gas) ? 1 : 0,
      brake: (keys.ArrowDown || keys.KeyS || touch.brake) ? 1 : 0,
      handbrake: (keys.Space || touch.hb) ? 1 : 0,
      wheelie: (keys.ShiftLeft || keys.ShiftRight || touch.wh) ? 1 : 0
    };
  }


  /* ---------------- Garaj (menü) ---------------- */
  var GX = 2000, GZ = 2000, garage = new T.Group(), gSpot, gRim, gFloor, envTex, envDay, envMenu = false, hiddenWorld = [];
  (function () {
    var floor = new T.Mesh(new T.CircleGeometry(16, 64), new T.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.32, metalness: 0.55 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(GX, 0, GZ); garage.add(floor);
    var ring = new T.Mesh(new T.RingGeometry(4.6, 4.72, 96), new T.MeshBasicMaterial({ color: 0xff7a1a, fog: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(GX, 0.01, GZ); garage.add(ring);
    var ring2 = new T.Mesh(new T.RingGeometry(6.4, 6.46, 96), new T.MeshBasicMaterial({ color: 0x3a4250 }));
    ring2.rotation.x = -Math.PI / 2; ring2.position.set(GX, 0.01, GZ); garage.add(ring2);
    var wall = new T.Mesh(new T.CylinderGeometry(15.5, 15.5, 9, 48, 1, true), new T.MeshStandardMaterial({ color: 0x20242b, roughness: 0.9, side: T.BackSide }));
    wall.position.set(GX, 4.5, GZ); garage.add(wall);
    gSpot = new T.SpotLight(0xffffff, 2.4, 40, 0.7, 0.6, 1); gSpot.position.set(GX + 2, 10, GZ + 3); gSpot.target.position.set(GX, 0, GZ); garage.add(gSpot); garage.add(gSpot.target);
    gRim = new T.PointLight(0x5aa0ff, 1.2, 25); gRim.position.set(GX - 6, 3, GZ - 5); garage.add(gRim);
    var gFill = new T.PointLight(0xffb070, 0.8, 22); gFill.position.set(GX + 6, 2.5, GZ + 5); garage.add(gFill);
    gSpot.castShadow = true; gSpot.shadow.mapSize.set(2048, 2048); gSpot.shadow.bias = -0.0004; gSpot.shadow.radius = 6; gSpot.shadow.camera.near = 4; gSpot.shadow.camera.far = 30;
    floor.receiveShadow = true; gFloor = floor;
    floor.material.roughness = 0.22; floor.material.metalness = 0.7;
    // stüdyo ortam haritası: koyu oda + yumuşak ışık panelleri
    var es = new T.Scene(), room = new T.Mesh(new T.BoxGeometry(40, 20, 40), new T.MeshBasicMaterial({ color: 0x07080b, side: T.BackSide })); room.position.y = 9; es.add(room);
    function panel(w, h, x, y, z, ry, k) { var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k * 0.96), side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.y = ry; es.add(m); }
    panel(14, 5, 0, 17, 0, 0, 6); es.children[es.children.length - 1].rotation.x = Math.PI / 2;
    panel(3, 10, -15, 7, 0, Math.PI / 2, 3.2); panel(3, 10, 15, 7, 0, -Math.PI / 2, 3.2); panel(12, 2.2, 0, 3, -17, 0, 2.2); panel(12, 2.2, 0, 3, 17, Math.PI, 1.6);
    var pm = new T.PMREMGenerator(renderer); envTex = pm.fromScene(es, 0.02).texture;
    // gündüz ortam haritası: gökyüzü + güneş
    var ds = new T.Scene(), sk = new T.Mesh(new T.SphereGeometry(30, 32, 16), new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })), pp = sk.geometry.attributes.position, cc = [];
    for (var i = 0; i < pp.count; i++) { var hh = clamp(pp.getY(i) / 30, -1, 1), c = hh > 0 ? new T.Color(0xcfe0ee).lerp(new T.Color(0x4f86c6), Math.pow(hh, 0.6)) : new T.Color(0x55575a).lerp(new T.Color(0x8c8f93), 1 + hh); cc.push(c.r, c.g, c.b); }
    sk.geometry.setAttribute('color', new T.Float32BufferAttribute(cc, 3)); ds.add(sk);
    var sunp = new T.Mesh(new T.PlaneGeometry(9, 9), new T.MeshBasicMaterial({ color: new T.Color(9, 8.4, 7.2), side: T.DoubleSide })); sunp.position.set(14, 22, 8); sunp.lookAt(0, 0, 0); ds.add(sunp);
    envDay = pm.fromScene(ds, 0.02).texture; pm.dispose();
    garage.visible = false; scene.add(garage);
  })();
  var vehMats = [];
  function applyVehEnv(tex) { for (var i = 0; i < vehMats.length; i++) { vehMats[i].envMap = tex; vehMats[i].envMapIntensity = tex === envTex ? 1.0 : 0.75; vehMats[i].needsUpdate = true; } }
  function setShadows(v, on) { v.vis.root.traverse(function (o) { if (o.isMesh && !(o.material && o.material.transparent)) { o.castShadow = on; } }); }
  function setEnv(menu) {
    if (menu === envMenu) return; envMenu = menu;
    garage.visible = menu; skyMesh.visible = !menu; groundMesh.visible = !menu;
    for (var i = 0; i < hiddenWorld.length; i++) hiddenWorld[i].visible = !menu;
    sun.intensity = menu ? 0.0 : 1.55; hemi.intensity = menu ? 0.25 : 0.95; scene.environment = null; applyVehEnv(menu ? envTex : envDay);
    var dpr = window.devicePixelRatio || 1; renderer.setPixelRatio(menu ? Math.min(dpr, 2.5) : (quality === 0 ? Math.min(dpr, 0.75) : quality === 1 ? Math.min(dpr, 1.25) : Math.min(dpr, 2))); renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (cur) setShadows(cur, menu);
    if (menu) { scene.background = new T.Color(0x0b0d11); scene.fog.color.set(0x0b0d11); scene.fog.near = 30; scene.fog.far = 60; }
    else { scene.background = SKY_HOR.clone(); scene.fog.color.set(0xcfe0ee); applyQuality(); if (clsGrid) applyTime(); }
  }
  /* araç özellik çubukları (0..1) */
  function statsOf(cfg) {
    var g1 = cfg.gears[0] * cfg.final * cfg.eff / cfg.wheelR, acc = cfg.torqueMax * g1 / cfg.mass;      // N/kg
    return [['HIZ', clamp(cfg.maxSpeed / 85, 0.1, 1)], ['İVME', clamp(acc / 14, 0.1, 1)], ['FREN', clamp(cfg.brakeForce * cfg.mu / 1.5, 0.1, 1)], ['KONTROL', clamp((cfg.mu * 0.55 + cfg.steerLock * 0.6) / 1.3 + (cfg.type === 'bike' ? 0.1 : 0), 0.1, 1)]];
  }
  function updateGarageUi() {
    var d = DEFS[curId], i = ORDER.indexOf(curId);
    $('gName').textContent = d.label; $('gSub').textContent = d.sub; $('gIdx').textContent = (i + 1) + ' / ' + ORDER.length;
    var st = statsOf(cur.cfg), h = '';
    st.forEach(function (r) { h += '<div class="stat"><span>' + r[0] + '</span><i><b style="width:' + Math.round(r[1] * 100) + '%"></b></i></div>'; });
    $('gStats').innerHTML = h;
  }
  function stepVehicle(dir) { var i = (ORDER.indexOf(curId) + dir + ORDER.length) % ORDER.length; chooseVehicle(ORDER[i]); }

  /* ---------------- Araç yönetimi ---------------- */
  function ensureVehicle(id) {
    if (vehicles[id]) return Promise.resolve(vehicles[id]);
    if (loadingVeh[id]) return loadingVeh[id];
    loadingVeh[id] = loadGLB('models/' + DEFS[id].file + '.glb', 'v_' + id).then(function (g) {
      var vis = buildVehicle(id, g), cfg = P.VEHICLES[id];
      vehicles[id] = { id: id, vis: vis, ph: new P.Vehicle(cfg), cfg: cfg, def: DEFS[id] };
      delete loadingVeh[id]; return vehicles[id];
    });
    return loadingVeh[id];
  }
  function applyPaint() { if (cur && cur.def.paint) cur.vis.paint(COLORS[colorIdx].h); }
  function updateSwatches() {
    var sw = document.querySelectorAll('.sw'); for (var i = 0; i < sw.length; i++) sw[i].classList.toggle('sel', i === colorIdx);
    $('swatches').classList.toggle('dim', !(DEFS[curId] && DEFS[curId].paint));
  }
  function updateCards() { var cards = document.querySelectorAll('.card'); for (var i = 0; i < cards.length; i++) cards[i].classList.toggle('sel', cards[i].getAttribute('data-v') === curId); }
  function parkVehicle() { cur.ph.reset(PARK.x, PARK.z, PARK.yaw); steerIn = 0; }
  function selectVehicle(id) {
    var v = vehicles[id]; if (!v) return;
    if (cur) cur.vis.root.visible = false;
    cur = v; curId = id; v.vis.root.visible = true; store.set('veh', id);
    applyPaint(); updateSwatches(); updateCards(); updateGarageUi();
    $('bWh').dataset.wh = (v.cfg.wheelie ? '1' : '0'); sirenOn = false;
    parkVehicle(); setMode('foot', true); walker.x = DOOR.x; walker.z = DOOR.z; walker.yaw = DOOR.yaw; walker.speed = 0;
    if (state === 'menu') { menuAng = 0.6; menuPose(); setShadows(v, true); }
  }
  function chooseVehicle(id) {
    if (vehicles[id]) { selectVehicle(id); return; }
    toast('Yükleniyor…'); show('loading', true); $('loadmsg').textContent = 'Araç yükleniyor…';
    ensureVehicle(id).then(function () { show('loading', state === 'loading'); selectVehicle(id); }).catch(function (e) { show('loading', false); toast('Araç yüklenemedi'); });
  }
  function resetVehicle() {
    if (!cur) return;
    if (mode === 'veh') { cur.ph.reset(PARK.x, PARK.z, PARK.yaw); camYaw = PARK.yaw; steerIn = 0; }
    else { parkVehicle(); }
    toast('Başlangıca dönüldü');
  }
  function toggleSiren() { if (curId !== 'police' || mode !== 'veh') return; sirenOn = !sirenOn; toast(sirenOn ? 'Siren açık' : 'Siren kapalı'); }
  var CAMN = ['Takip kamerası', 'Uzak kamera', 'Sürücü kamerası'];
  function cycleCam() { camMode = (camMode + 1) % 3; if (mode === 'foot' && camMode === 2) camMode = 0; toast(CAMN[camMode]); }

  function vehPos() { return cur.ph.modelPos(); }
  function nearVehicle() { var p = vehPos(), d = Math.hypot(p[0] - walker.x, p[1] - walker.z); return d < (cur.cfg.hull.hl + 1.6) ? d : -1; }
  function setMode(m, silent) {
    mode = m;
    if (m === 'veh') {
      if (cur.def.kind === 'bike') { attachHeroTo(cur.vis.seat); hero.setHelmet(true); hero.root.visible = true; }
      else { if (hero.root.parent) hero.root.parent.remove(hero.root); hero.root.visible = false; }
      camYaw = cur.ph.yaw; camMode = 0;
    } else {
      attachHeroTo(scene); hero.setHelmet(false); hero.root.visible = true;
      sirenOn = false; if (state === 'play' && !silent) camYaw = walker.yaw;
    }
    refreshControls();
  }
  function refreshControls() {
    var foot = mode === 'foot';
    $('bGas').textContent = foot ? 'YÜRÜ' : 'GAZ'; $('bBrake').textContent = foot ? 'GERİ' : 'FREN';
    show('bHB', true); $('bHB').innerHTML = foot ? 'KOŞ' : 'EL<br>FRENİ';
    var wh = !foot && cur && cur.cfg.wheelie; show('bWh', !!wh);
    $('btnSiren').style.display = (curId === 'police' && !foot) ? '' : 'none';
    show('speedbox', !foot);
    $('kbhint').textContent = foot
      ? '↑ / W: yürü · ←→ / A D: dön · Shift: koş · E: araca bin · J: kurye · C: kamera · Esc: menü'
      : '↑↓←→ / WASD: sür · Boşluk: el freni · ' + (cur && cur.cfg.wheelie ? 'Shift: wheelie · ' : '') + 'E: in · J: kurye · C: kamera · R: başa dön · Esc: menü';
  }
  function setInteriorView(on) {
    interior = on;
    for (var i = 0; i < hiddenWorld.length; i++) hiddenWorld[i].visible = !on;
    skyMesh.visible = !on; groundMesh.visible = !on; inter.group.visible = on;
    if (cur) cur.vis.root.visible = !on;
    if (on) {
      markerGroup.visible = false; wptBeam.visible = false; headL.intensity = 0;
      scene.background = new T.Color(0x16120c); scene.fog.color.set(0x16120c); scene.fog.near = 40; scene.fog.far = 120;
      hemi.intensity = 0.85; hemi.color.setRGB(1, 0.95, 0.86); sun.intensity = 0;
    } else {
      applyQuality(); scene.background = SKY_HOR.clone(); scene.fog.color.set(0xcfe0ee); applyTime();
      markerGroup.visible = job.st !== 'off'; wptBeam.visible = !!wpt;
    }
  }
  function enterMosque() {
    if (!inter || interior) return;
    exitPos.x = MDOOR.x; exitPos.z = MDOOR.z;
    walker.x = inter.spawn.x; walker.z = inter.spawn.z; walker.yaw = 0; walker.speed = 0; walker.turn = 0;
    setInteriorView(true); camYaw = 0; camPos.set(walker.x, 1.9, walker.z + 3.2);
    toast('Camiye girdin · Esselamü aleyküm');
  }
  function leaveMosque() {
    if (!interior) return;
    setInteriorView(false);
    walker.x = MDOOR.x; walker.z = MDOOR.z + 1.4; walker.yaw = 0; walker.speed = 0; walker.turn = 0; camYaw = 0; camPos.set(walker.x, 2, walker.z + 3.7);
    toast('Camiden çıktın');
  }
  function doAct() {
    if (dlg) return;
    if (mode === 'foot') {
      var a = ctxAction();
      if (a.type === 'enter') { setMode('veh'); toast('Araca bindin'); }
      else if (a.type === 'pray') startPrayer();
      else if (a.type === 'talk') openDialogue(a.ped);
      else if (a.type === 'mosqueIn') enterMosque();
      else if (a.type === 'mosqueOut') leaveMosque();
      else toast('Araca yaklaş');
    } else {
      if (cur.ph.kmh() > 12) { toast('Önce yavaşla'); return; }
      var ph = cur.ph, lx = -ph.rx, lz = -ph.rz, mp = vehPos(), off = cur.cfg.hull.hw + 0.8;
      walker.x = mp[0] + lx * off; walker.z = mp[1] + lz * off; walker.yaw = ph.yaw; walker.speed = 0;
      setMode('foot'); toast('Araçtan indin');
    }
  }

  /* ---------------- Yürüme fiziği ---------------- */
  var wtmp = [];
  function circleBox(x, z, r, b, out) {
    var dx = x - b.cx, dz = z - b.cz, u = dx * b.c + dz * b.s, v = -dx * b.s + dz * b.c;
    var cu = clamp(u, -b.hx, b.hx), cv = clamp(v, -b.hz, b.hz), du = u - cu, dv = v - cv, d2 = du * du + dv * dv;
    if (d2 >= r * r) return false;
    var nu, nv, pen;
    if (d2 > 1e-8) { var d = Math.sqrt(d2); nu = du / d; nv = dv / d; pen = r - d; }
    else { var pu = b.hx - Math.abs(u), pv = b.hz - Math.abs(v); if (pu < pv) { nu = u >= 0 ? 1 : -1; nv = 0; pen = pu + r; } else { nu = 0; nv = v >= 0 ? 1 : -1; pen = pv + r; } }
    out.x = (nu * b.c - nv * b.s) * pen; out.z = (nu * b.s + nv * b.c) * pen; return true;
  }
  var pushO = { x: 0, z: 0 };
  function stepWalker(dt, inp) {
    var run = keys.ShiftLeft || keys.ShiftRight || touch.hb;
    var fwd = (keys.ArrowUp || keys.KeyW || touch.gas) ? 1 : 0, back = (keys.ArrowDown || keys.KeyS || touch.brake) ? 1 : 0;
    var tgt = fwd ? (run ? 5.2 : 1.7) : (back ? -1.2 : 0);
    var a = Math.abs(tgt) > Math.abs(walker.speed) ? 9 : 12;
    walker.speed += clamp(tgt - walker.speed, -a * dt, a * dt);
    var turn = inp.rawSteer; walker.turn += (turn - walker.turn) * Math.min(1, dt * 10);
    walker.yaw -= walker.turn * (run && fwd ? 1.7 : 2.4) * dt;    // sağ tuş = sağa dön (yaw azalır)
    var fx = -Math.sin(walker.yaw), fz = -Math.cos(walker.yaw);
    walker.x += fx * walker.speed * dt; walker.z += fz * walker.speed * dt;
    if (interior) { if (inter.push(walker.x, walker.z, 0.35, pushO)) { walker.x += pushO.x; walker.z += pushO.z; } inter.bounds(walker); return; }
    // çarpışma (statik kutular + park halindeki araç)
    var list = world.query(walker.x, walker.z, 3, wtmp), i;
    for (i = 0; i < list.length; i++) if (circleBox(walker.x, walker.z, 0.35, list[i], pushO)) { walker.x += pushO.x; walker.z += pushO.z; }
    var dy = world.dyn;
    for (i = 0; i < dy.length; i++) if (circleBox(walker.x, walker.z, 0.35, dy[i], pushO)) { walker.x += pushO.x; walker.z += pushO.z; }
    var ph = cur.ph, hl = cur.cfg.hull.hl, hw = cur.cfg.hull.hw, mp = vehPos();
    var vb = { cx: mp[0], cz: mp[1], hx: hl, hz: hw, c: ph.rz * 0 - ph.fz * -1 * 0, s: 0 };
    // aracın OBB ekseni: A1 = ileri yön
    vb.c = ph.fx; vb.s = ph.fz; vb.hx = hl; vb.hz = hw;
    if (circleBox(walker.x, walker.z, 0.35, vb, pushO)) { walker.x += pushO.x; walker.z += pushO.z; }
    if (peds) { var pl = peds.nearby(walker.x, walker.z, 1.4, tmpList); for (i = 0; i < pl.length; i++) { var q = pl[i], ddx = walker.x - q.x, ddz = walker.z - q.z, dd = Math.hypot(ddx, ddz) || 0.01; if (dd < 0.7) { var pu = (0.7 - dd); walker.x += ddx / dd * pu; walker.z += ddz / dd * pu; } } }
    walker.x = clamp(walker.x, -world.hx + 1, world.hx - 1); walker.z = clamp(walker.z, -world.hz + 1, world.hz - 1);
  }

  /* ---------------- Kamera ---------------- */
  var tmpV = new T.Vector3();
  function updateCamera(dt, playing) {
    var ph = cur.ph, cc = cur.vis.camCfg, mp = ph.modelPos(), isBike = cur.def.kind === 'bike';
    if (!playing) {     // menü: aracın etrafında dön
      menuAng += dt * 0.5; var r = isBike ? 4.4 : 8.6;
      camera.position.set(GX + 0.6, isBike ? 1.0 : 1.05, GZ + r);
      camera.lookAt(GX, isBike ? 0.95 : 0.98, GZ); camera.fov += (40 - camera.fov) * 0.2; camera.updateProjectionMatrix(); camPos.copy(camera.position); return;
    }
    if (mode === 'foot' && pray.on && !interior) {
      var wy = walker.yaw, rx = Math.cos(wy), rz = -Math.sin(wy), ffx = -Math.sin(wy), ffz = -Math.cos(wy), k3 = 1 - Math.exp(-dt * 3);
      camPos.x += (walker.x + rx * 2.3 + ffx * 1.9 - camPos.x) * k3; camPos.z += (walker.z + rz * 2.3 + ffz * 1.9 - camPos.z) * k3; camPos.y += (1.25 - camPos.y) * k3;
      camera.position.copy(camPos); camera.rotation.order = 'XYZ'; camera.up.set(0, 1, 0); camera.lookAt(walker.x, 0.7, walker.z);
      camera.fov += (50 - camera.fov) * 0.1; camera.updateProjectionMatrix(); return;
    }
    if (mode === 'foot') {
      camYaw += angDiff(camYaw, walker.yaw) * (1 - Math.exp(-dt * 3.5));
      var fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), dist = camMode === 1 ? 6.5 : 3.7, h = camMode === 1 ? 3.2 : 1.9;
      if (interior) { dist = pray.on ? 2.8 : 3.2; h = pray.on ? 2.3 : 1.9; }
      var tx = walker.x - fx * dist, tz = walker.z - fz * dist, k = 1 - Math.exp(-dt * 9);
      camPos.x += (tx - camPos.x) * k; camPos.z += (tz - camPos.z) * k; camPos.y += (h - camPos.y) * k;
      if (interior) { camPos.x = clamp(camPos.x, inter.ox - 10.3, inter.ox + 10.3); camPos.z = clamp(camPos.z, inter.oz - 13.0, inter.oz + 13.0); }
      camera.position.copy(camPos); camera.rotation.order = 'XYZ'; camera.up.set(0, 1, 0);
      if (interior && pray.on) camera.lookAt(walker.x, 0.8, walker.z); else camera.lookAt(walker.x + fx * 2, 1.3, walker.z + fz * 2);
      camera.fov += (62 - camera.fov) * 0.1; camera.updateProjectionMatrix(); return;
    }
    var fov = 60 + clamp(ph.kmh() * 0.1, 0, 16);
    if (camMode === 2) {
      var hd = cc.hood, s = Math.sin(ph.yaw), c = Math.cos(ph.yaw);
      var wx = mp[0] + hd[0] * c + hd[2] * s, wz = mp[1] - hd[0] * s + hd[2] * c;
      camera.position.set(wx, hd[1], wz);
      camera.rotation.order = 'YXZ'; camera.rotation.set(isBike ? -ph.bodyPitch * 0.5 : 0, ph.yaw, isBike ? ph.bodyRoll * 0.6 : 0);
      camera.fov += (fov + 6 - camera.fov) * 0.1; camera.updateProjectionMatrix(); camPos.copy(camera.position);
    } else {
      var d2 = cc.dist * (camMode === 1 ? 1.6 : 1), h2 = cc.height * (camMode === 1 ? 1.7 : 1);
      camYaw += angDiff(camYaw, ph.yaw) * (1 - Math.exp(-dt * (ph.speed > 3 ? 4.5 : 2)));
      var gx = -Math.sin(camYaw), gz = -Math.cos(camYaw);
      var ux = ph.x - gx * d2, uz = ph.z - gz * d2, uy = h2 + ph.speed * 0.01, kk = 1 - Math.exp(-dt * 10);
      camPos.x += (ux - camPos.x) * kk; camPos.z += (uz - camPos.z) * kk; camPos.y += (uy - camPos.y) * kk;
      var o = tmpV.set(camPos.x, camPos.y, camPos.z);
      if (shake > 0.01) { o.x += (Math.random() - .5) * shake; o.y += (Math.random() - .5) * shake; o.z += (Math.random() - .5) * shake; shake *= Math.exp(-dt * 8); }
      camera.position.copy(o); camera.rotation.order = 'XYZ'; camera.up.set(0, 1, 0);
      camera.lookAt(ph.x + gx * 6, cc.look, ph.z + gz * 6);
      camera.fov += (fov - camera.fov) * 0.08; camera.updateProjectionMatrix();
    }
  }

  /* ---------------- Saat, namaz, saygınlık ---------------- */
  var respect = clamp(parseFloat(store.get('respect', '50')) || 50, 0, 100);
  var clockMin = parseFloat(store.get('gmin', '600')); if (!(clockMin >= 0 && clockMin < 1440)) clockMin = 600;
  var dayNo = parseInt(store.get('gday', '0'), 10) || 0;
  var prayed = [0, 0, 0, 0, 0]; try { var pj = JSON.parse(store.get('prayed', '[0,0,0,0,0]')); if (pj && pj.length === 5) prayed = pj; } catch (e) { }
  var interior = false, inter = null, exitPos = { x: MDOOR.x, z: MDOOR.z }, jamaatQ = false;
  var imamObj = { id: 99, name: 'İmam Hoca', role: 'imam', x: 0, z: 0, state: 'idle', gave: -1e9, chat: 0, yaw: 0 };
  var pray = { on: false, t: 0, cool: 0, inside: false }, prayO = { mode: 'ride', hip: V3(0, 0, 0), feet: [V3(0, 0, 0), V3(0, 0, 0)], grips: [V3(0, 0, 0), V3(0, 0, 0)], lean: 0, legPole: [0, 0, -1] }, prayPose = { hy: 0, hz: 0, lean: 0, f: [[0, 0, 0], [0, 0, 0]], h: [[0, 0, 0], [0, 0, 0]], pole: [0, 0, -1], label: '' };
  var lastTimeApplied = -1, lastClkTxt = '', lastRespTxt = '';
  function saveLife() { store.set('respect', String(Math.round(respect * 10) / 10)); store.set('gmin', String(Math.floor(clockMin))); store.set('gday', String(dayNo)); store.set('prayed', JSON.stringify(prayed)); }
  function respectTier(r) { return r < 20 ? 'Kötü' : r < 40 ? 'Düşük' : r < 65 ? 'Orta' : r < 85 ? 'İyi' : 'Saygın'; }
  function addRespect(d) { respect = clamp(respect + d, 0, 100); saveLife(); updateInfo(true); }
  function payMult() { return 0.85 + respect / 200; }
  function missPrayer(i) { addRespect(-8); toast(Life.PRAYERS[i].n + ' namazını kaçırdın · Saygınlık −8'); }
  function tickClock(dt) {
    var prev = clockMin, i; clockMin += dt * CLOCK_RATE;
    if (clockMin >= 1440) {
      clockMin -= 1440; dayNo++; if (!prayed[4]) missPrayer(4); prayed = [0, 0, 0, 0, 0]; prev = -1; saveLife();
    }
    for (i = 0; i < 4; i++) { var b = Life.PRAYERS[i].b; if (prev < b && clockMin >= b && !prayed[i]) { missPrayer(i); prayed[i] = -1; } }
    if (pray.cool > 0) pray.cool -= dt;
    if ((Math.floor(clockMin) % 10) === 0 && Math.floor(clockMin) !== lastTimeApplied) saveLife();
  }
  function prayInfo() {
    var idx = Life.prayerIndex(clockMin), nx = Life.nextPrayer(clockMin);
    return { idx: idx, name: idx >= 0 ? Life.PRAYERS[idx].n : '', done: prayed.map(function (v) { return v > 0 ? 1 : 0; }), nextName: Life.PRAYERS[nx].n, nextAt: Life.PRAYERS[nx].a };
  }
  function updateInfo(force) {
    var txt = Life.hhmm(clockMin), pi = prayInfo(), pt;
    if (pi.idx >= 0) pt = pi.name + (pi.done[pi.idx] ? ' kılındı ✓' : ' vakti · cami!'); else pt = pi.nextName + ' ' + Life.hhmm(pi.nextAt);
    var full = txt + '|' + pt;
    if (full !== lastClkTxt || force) { lastClkTxt = full; $('clk').textContent = txt; $('prayTxt').textContent = pt; $('prayTxt').classList.toggle('due', pi.idx >= 0 && !pi.done[pi.idx]); }
    var rt = Math.round(respect) + '|' + respectTier(respect);
    if (rt !== lastRespTxt || force) { lastRespTxt = rt; $('respVal').textContent = Math.round(respect) + ' · ' + respectTier(respect); $('respBar').style.width = Math.round(respect) + '%'; $('respBar').style.background = respect < 30 ? '#ff4d4d' : respect < 60 ? '#ffb020' : '#3ddc84'; }
  }
  /* gün / gece */
  var NIGHT_T = new T.Color(0.07, 0.1, 0.22), DAY_T = new T.Color(1, 1, 1), WARM_T = new T.Color(1, 0.6, 0.42), _tc = new T.Color(), nightK = 0;
  function sm(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function applyTime() {
    if (interior) { lastTimeApplied = Math.floor(clockMin); return; }
    var h = clockMin / 60, d = Math.min(sm(5, 6.7, h), 1 - sm(17.3, 19.6, h)); nightK = 1 - d;
    var w = clamp(4 * d * (1 - d), 0, 1);
    _tc.copy(NIGHT_T).lerp(DAY_T, d).lerp(WARM_T, w * 0.45);
    skyMesh.material.color.copy(_tc);
    var hor = SKY_HOR.clone().multiply(_tc); scene.background.copy(hor); scene.fog.color.copy(hor);
    hemi.intensity = 0.34 + 0.61 * d; hemi.color.setRGB(0.35 + 0.52 * d, 0.42 + 0.46 * d, 0.62 + 0.28 * d);
    sun.intensity = 0.1 + 1.45 * d; sun.color.setRGB(1, 0.62 + 0.34 * d, 0.45 + 0.43 * d);
    var a = clamp((h - 6) / 12, 0, 1) * Math.PI; sun.position.set(Math.cos(a) * 200 * (h > 5 && h < 19.5 ? 1 : -0.5), Math.sin(a) * 190 + 25, 80);
    lastTimeApplied = Math.floor(clockMin);
  }
  var headL = new T.SpotLight(0xfff2d6, 0, 80, 0.5, 0.55, 1); scene.add(headL); scene.add(headL.target);

  /* ---------------- Dünya: trafik, yayalar ---------------- */
  var blobTexLife = blobTex, tmpList = [];
  function walkableAt(x, z) {
    if (!clsGrid) return true;
    var ix = Math.floor(x - clsX0), iz = Math.floor(z - clsZ0);
    if (ix < 0 || iz < 0 || ix >= clsW || iz >= clsH) return true;
    return clsGrid[iz * clsW + ix] !== 0;
  }
  var obstExtra = [];
  function updateLife(dt) {
    var vp = vehPos(), px = mode === 'veh' ? vp[0] : walker.x, pz = mode === 'veh' ? vp[1] : walker.z;
    obstExtra.length = 0;
    obstExtra.push({ x: vp[0], z: vp[1], v: cur.ph.speed, len: cur.cfg.hull.hl * 2, active: true });
    if (mode === 'foot') obstExtra.push({ x: walker.x, z: walker.z, v: walker.speed, len: 0.8, active: true });
    traffic.update(dt, px, pz, obstExtra);
    traffic.fillDyn(world.dyn, vp[0], vp[1], 90);
    peds.update(dt, px, pz);
    if (mode === 'veh') {
      var ph = cur.ph, hits = peds.hitTest(vp[0], vp[1], ph.fx, ph.fz, cur.cfg.hull.hl, cur.cfg.hull.hw, ph.speed);
      if (hits.length) { addRespect(-4 * hits.length); job.hits += hits.length; Snd.crash(8); shake = Math.max(shake, 0.25); toast('Yayaya çarptın! Saygınlık −' + (4 * hits.length)); }
    }
  }
  function mosqueText() {
    var dx = RUG.x - walker.x, dz = RUG.z - walker.z, d = Math.round(Math.hypot(dx, dz) / 5) * 5;
    var dir = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'doğu' : 'batı') : (dz > 0 ? 'güney' : 'kuzey');
    return 'Cami buradan yaklaşık ' + d + ' metre ' + dir + ' yönünde, şehrin batı tarafında.';
  }

  /* ---------------- Namaz ---------------- */
  var rugGroup = new T.Group(), rugRing = null;
  function buildRug() {
    var c = document.createElement('canvas'); c.width = 128; c.height = 256; var g = c.getContext('2d');
    g.fillStyle = '#7a1620'; g.fillRect(0, 0, 128, 256); g.strokeStyle = '#e8d9a8'; g.lineWidth = 6; g.strokeRect(8, 8, 112, 240); g.lineWidth = 2; g.strokeRect(18, 18, 92, 220);
    g.fillStyle = '#e8d9a8'; g.beginPath(); g.moveTo(64, 36); g.lineTo(92, 84); g.lineTo(92, 150); g.lineTo(36, 150); g.lineTo(36, 84); g.closePath(); g.globalAlpha = 0.28; g.fill(); g.globalAlpha = 1;
    var tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    var m = new T.Mesh(new T.PlaneGeometry(1.1, 1.95), new T.MeshStandardMaterial({ map: tex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.rotation.x = -Math.PI / 2; m.position.set(RUG.x, 0.03, RUG.z); rugGroup.add(m);
    rugRing = new T.Mesh(new T.RingGeometry(1.5, 1.75, 32), new T.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.7, side: T.DoubleSide, depthWrite: false }));
    rugRing.rotation.x = -Math.PI / 2; rugRing.position.set(RUG.x, 0.06, RUG.z); rugGroup.add(rugRing);
    cityGroup.add(rugGroup);
  }
  function startPrayer() {
    var idx = Life.prayerIndex(clockMin);
    pray.on = true; pray.t = 0; pray.idx = idx; pray.inside = interior;
    if (interior) { walker.x = inter.slot.x; walker.z = inter.slot.z; } else { walker.x = RUG.x; walker.z = RUG.z; }
    walker.yaw = 0; walker.speed = 0; walker.turn = 0; camYaw = 0;
    show('prayBox', true); toast((interior ? 'Cemaatle ' : '') + (idx >= 0 && !prayed[idx] ? Life.PRAYERS[idx].n + ' namazına duruyorsun' : (interior ? 'nafile' : 'Nafile') + ' namaza duruyorsun'));
  }
  function endPrayer(done) {
    pray.on = false; show('prayBox', false);
    if (!done) { toast('Namaz yarıda kaldı'); return; }
    var idx = Life.prayerIndex(clockMin);
    var bonus = pray.inside ? 2 : 0, cem = pray.inside ? ' cemaatle' : '';
    if (idx >= 0 && prayed[idx] <= 0 && pray.idx === idx) { prayed[idx] = 1; addRespect(10 + bonus); toast(Life.PRAYERS[idx].n + ' namazı' + cem + ' kılındı · Saygınlık +' + (10 + bonus)); }
    else if (pray.cool <= 0) { pray.cool = 90; addRespect(3 + bonus); toast('Nafile namaz' + cem + ' kılındı · Saygınlık +' + (3 + bonus)); }
    else toast('Namaz kılındı · Allah kabul etsin');
    saveLife(); updateInfo(true);
  }
  function stepPrayer(dt, moveReq) {
    pray.t += dt;
    if (moveReq && pray.t > 1.2) { endPrayer(false); return; }
    var po = Life.prayerPose(pray.t, prayPose);
    prayO.hip.set(0, po.hy, po.hz); prayO.lean = po.lean;
    for (var i = 0; i < 2; i++) { prayO.feet[i].set(po.f[i][0], po.f[i][1], po.f[i][2]); prayO.grips[i].set(po.h[i][0], po.h[i][1], po.h[i][2]); }
    prayO.legPole = po.pole;
    $('prayLbl').textContent = po.label; $('prayBar').style.width = Math.round(clamp(pray.t / Life.PRAYER_TOTAL, 0, 1) * 100) + '%';
    if (pray.t >= Life.PRAYER_TOTAL) endPrayer(true);
  }

  /* ---------------- Diyalog ---------------- */
  var dlg = null, dlgPed = null;
  function dlgEnv() {
    return { respect: respect, minute: dayNo * 1440 + clockMin, money: money, jobOff: job.st === 'off', title: respect >= 70 ? 'kardeşim' : 'abi', mosqueText: mosqueText, pray: prayInfo(),
      act: function (name, arg) {
        if (name === 'waypoint') { wpt = { x: RUG.x, z: RUG.z + 2, label: 'Cami' }; wptBeam.visible = true; }
        else if (name === 'give') { setMoney(money - arg); addRespect(3); toast('₺' + arg + ' verdin · Saygınlık +3'); }
        else if (name === 'job') startJobFromNPC(arg);
        else if (name === 'jamaat') jamaatQ = true;
        else if (name === 'dua') { addRespect(1); toast('Dua edildi · Saygınlık +1'); }
      } };
  }
  function renderDialogue() {
    $('dlgName').textContent = dlgPed.name + ' · ' + dlgPed.role; $('dlgText').textContent = dlg.text;
    var h = '', i; for (i = 0; i < dlg.opts.length; i++) h += '<button class="dopt" data-i="' + i + '"><kbd>' + (i + 1) + '</kbd> ' + dlg.opts[i].label + '</button>';
    $('dlgOpts').innerHTML = h; show('dlg', true);
  }
  function openDialogue(ped) {
    dlgPed = ped; ped.state = 'talk'; ped.yaw = Math.atan2(-(walker.x - ped.x), -(walker.z - ped.z)); walker.speed = 0;
    walker.yaw = Math.atan2(-(ped.x - walker.x), -(ped.z - walker.z));
    dlg = Life.dialogue('root', ped, dlgEnv()); renderDialogue();
  }
  function closeDialogue() { if (dlgPed && dlgPed.state === 'talk') { dlgPed.state = 'walk'; } dlg = null; dlgPed = null; show('dlg', false); }
  function dialogueChoose(i) {
    if (!dlg || !dlg.opts[i]) return; var id = dlg.opts[i].id;
    if (id === 'bye') { closeDialogue(); return; }
    var n = Life.dialogue(id, dlgPed, dlgEnv()); if (!n) { closeDialogue(); return; }
    dlg = n; renderDialogue();
    if (jamaatQ) { jamaatQ = false; closeDialogue(); if (interior) startPrayer(); }
  }

  /* ---------------- Kurye görevi ---------------- */
  var job = { st: 'off', pickup: null, drop: null, t: 0, dist0: 0, hits: 0 };
  var markerGroup = new T.Group(); scene.add(markerGroup); markerGroup.visible = false;
  var beamMat = new T.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide, fog: false });
  var beam = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 60, 20, 1, true), beamMat); beam.position.y = 30; markerGroup.add(beam);
  var ring = new T.Mesh(new T.RingGeometry(2.6, 3.2, 32), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: T.DoubleSide, fog: false, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; markerGroup.add(ring);
  var wptBeam = new T.Group(); scene.add(wptBeam); wptBeam.visible = false;
  (function () { var m = new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 70, 16, 1, true), new T.MeshBasicMaterial({ color: 0x5aa0ff, transparent: true, opacity: 0.28, depthWrite: false, side: T.DoubleSide, fog: false })); m.position.y = 35; wptBeam.add(m);
    var r = new T.Mesh(new T.RingGeometry(2.2, 2.7, 28), new T.MeshBasicMaterial({ color: 0x9cc8ff, transparent: true, opacity: 0.8, side: T.DoubleSide, fog: false, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.y = 0.1; wptBeam.add(r); })();
  function playerPos() { if (interior) return [exitPos.x, exitPos.z]; if (mode === 'veh') { var p = vehPos(); return [p[0], p[1]]; } return [walker.x, walker.z]; }
  function pointFree(x, z) {
    var l = world.query(x, z, 5, []), i, b, dx, dz, u, v;
    for (i = 0; i < l.length; i++) { b = l[i]; dx = x - b.cx; dz = z - b.cz; u = dx * b.c + dz * b.s; v = -dx * b.s + dz * b.c; if (Math.abs(u) < b.hx + 3 && Math.abs(v) < b.hz + 3) return false; }
    return true;
  }
  var _ep = { x: 0, z: 0, fx: 0, fz: 0 };
  function randomStreetPoint(from, minD, maxD) {
    var E = graph.edges;
    for (var k = 0; k < 160; k++) {
      var e = E[(Math.random() * E.length) | 0]; if (e.len < 14) continue;
      var p = Life.edgeAt(e, 1, 6 + Math.random() * (e.len - 12), _ep), x = p.x - p.fz * (Math.random() * 4 - 2), z = p.z + p.fx * (Math.random() * 4 - 2);
      var d = Math.hypot(x - from[0], z - from[1]);
      if (d >= minD && d <= maxD && pointFree(x, z)) return [x, z];
    }
    return null;
  }
  function startJobFromNPC(ped) {
    var pp = playerPos(), b = randomStreetPoint(pp, 140, 460) || randomStreetPoint(pp, 60, 600);
    if (!b) { toast('Uygun adres bulunamadı'); return; }
    job.pickup = [ped.x, ped.z]; job.drop = b; job.st = 'drop'; job.hits = 0; job.dist0 = Math.hypot(b[0] - pp[0], b[1] - pp[1]); job.t = 30 + job.dist0 / 6.5;
    beamMat.color.setHex(0x2ee6a0); markerGroup.visible = true; toast('Paket sende! Teslim noktasına git'); renderJob();
  }
  function toggleJob() {
    if (job.st === 'off') {
      var pp = playerPos(), a = randomStreetPoint(pp, 60, 260);
      if (!a) { toast('Uygun adres bulunamadı'); return; }
      var b = randomStreetPoint(a, 160, 420) || randomStreetPoint(a, 80, 600);
      if (!b) { toast('Uygun adres bulunamadı'); return; }
      job.pickup = a; job.drop = b; job.st = 'pickup'; job.hits = 0; job.dist0 = Math.hypot(b[0] - a[0], b[1] - a[1]);
      beamMat.color.setHex(0xffb020); markerGroup.visible = true; toast('Kurye görevi başladı: paketi al');
    } else { job.st = 'off'; markerGroup.visible = false; toast('Görev iptal edildi'); }
    renderJob();
  }
  function setMoney(m) { money = Math.max(0, Math.round(m)); store.set('money', String(money)); $('money').textContent = '₺' + money.toLocaleString('tr-TR'); }
  function renderJob() {
    var el = $('job'); show('job', job.st !== 'off'); $('btnJob').classList.toggle('on', job.st !== 'off');
    if (job.st === 'off') return;
  }
  var jobArrow = $('jobArrow'), jobTxt = $('jobTxt');
  function updateJob(dt) {
    if (job.st === 'off') return;
    var pp = playerPos(), tgt = job.st === 'pickup' ? job.pickup : job.drop;
    var dx = tgt[0] - pp[0], dz = tgt[1] - pp[1], d = Math.hypot(dx, dz);
    markerGroup.position.set(tgt[0], 0, tgt[1]); ring.scale.setScalar(1 + 0.12 * Math.sin(tNow * 4)); beam.rotation.y += dt * 0.6;
    var heading = mode === 'veh' ? cur.ph.yaw : walker.yaw, ang = Math.atan2(-dx, -dz) - heading;   // hedefin göreli açısı
    jobArrow.style.transform = 'rotate(' + (-ang * 57.2958).toFixed(1) + 'deg)';
    var slow = mode === 'foot' || cur.ph.kmh() < 14;
    if (job.st === 'pickup') {
      jobTxt.textContent = 'Paketi al · ' + Math.round(d) + ' m';
      if (d < 6.5 && slow) {
        job.st = 'drop'; job.t = 25 + job.dist0 / 6.5; beamMat.color.setHex(0x2ee6a0); toast('Paket alındı! Teslim noktasına git');
      }
    } else {
      job.t -= dt; var tl = Math.max(0, job.t);
      jobTxt.textContent = 'Teslim et · ' + Math.round(d) + ' m · ' + Math.floor(tl / 60) + ':' + ('0' + Math.floor(tl % 60)).slice(-2);
      if (d < 6.5 && slow) {
        var base = 40 + job.dist0 * 0.45, bonus = Math.min(70, job.t * 1.4), pen = Math.min(base * 0.6, job.hits * 9);
        var pay = (base + bonus - pen) * (curId === 'pcx' ? 1.15 : 1) * payMult();
        setMoney(money + pay); deliveries++; store.set('deliv', String(deliveries));
        toast('Teslim edildi! +₺' + Math.round(pay)); addRespect(1); job.st = 'off'; markerGroup.visible = false; renderJob();
      } else if (job.t <= 0) { toast('Süre doldu, görev bitti'); job.st = 'off'; markerGroup.visible = false; renderJob(); }
    }
  }

  /* ---------------- Mini harita ---------------- */
  var mini = { cv: $('mini'), ctx: null, bg: null, S: 1.2, MX: 650, MZ: 395, zoom: 1.35 };
  function buildMini() {
    mini.ctx = mini.cv.getContext('2d'); var S = mini.S, MX = mini.MX, MZ = mini.MZ;
    var bg = document.createElement('canvas'); bg.width = Math.round(MX * 2 * S); bg.height = Math.round(MZ * 2 * S); var g = bg.getContext('2d');
    g.fillStyle = '#4a4b4d'; g.fillRect(0, 0, bg.width, bg.height);
    var X = function (x) { return (x + MX) * S; }, Z = function (z) { return (z + MZ) * S; };
    // otoban
    var rp = cityInfo.ring; g.lineJoin = 'round'; g.beginPath();
    for (var i = 0; i <= rp.length; i++) { var q = rp[i % rp.length]; if (i) g.lineTo(X(q.x), Z(q.z)); else g.moveTo(X(q.x), Z(q.z)); }
    g.strokeStyle = '#5a6068'; g.lineWidth = 30 * S; g.stroke(); g.strokeStyle = '#d9a441'; g.lineWidth = 3 * S; g.stroke();
    g.strokeStyle = '#6b727c'; g.lineWidth = 12 * S;
    City.CONN.forEach(function (c) { g.beginPath(); g.moveTo(X(c[0]), Z(c[1])); g.lineTo(X(c[2]), Z(c[3])); g.stroke(); });
    // şehir (yol / bina / boş)
    var cv = document.createElement('canvas'); cv.width = clsW; cv.height = clsH; var cg = cv.getContext('2d'), im = cg.createImageData(clsW, clsH), d = im.data;
    for (i = 0; i < clsW * clsH; i++) { var v = clsGrid[i], o = i * 4; if (v === 1) { d[o] = 0x6b; d[o + 1] = 0x72; d[o + 2] = 0x7c; } else if (v === 0) { d[o] = 0x14; d[o + 1] = 0x17; d[o + 2] = 0x1c; } else { d[o] = 0x58; d[o + 1] = 0x59; d[o + 2] = 0x5b; } d[o + 3] = 255; }
    cg.putImageData(im, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(cv, X(clsX0), Z(clsZ0), clsW * S, clsH * S);
    // yerleşkeler
    g.fillStyle = '#14171c'; cityInfo.landmarks.forEach(function (b) { g.fillRect(X(b[0] - b[2]), Z(b[1] - b[3]), b[2] * 2 * S, b[3] * 2 * S); });
    g.fillStyle = '#2f5a35'; g.fillRect(X(-23), Z(48), 47 * S, 47 * S);
    mini.bg = bg;
  }
  function drawMini() {
    if (!mini.ctx || !mini.bg || state !== 'play') return;
    var g = mini.ctx, W = mini.cv.width, pp = playerPos(), S = mini.S, zoom = mini.zoom;
    var heading = mode === 'veh' ? cur.ph.yaw : walker.yaw, fx = -Math.sin(heading), fz = -Math.cos(heading), i;
    g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 1, 0, 6.2832); g.clip();
    g.fillStyle = '#1a1d22'; g.fillRect(0, 0, W, W);
    g.translate(W / 2, W / 2); g.rotate(-Math.PI / 2 - Math.atan2(fz, fx)); g.scale(zoom, zoom);
    g.drawImage(mini.bg, -(pp[0] + mini.MX) * S, -(pp[1] + mini.MZ) * S);
    function dot(x, z, r, col, ring) {
      var dx = (x - pp[0]) * S, dz = (z - pp[1]) * S, dd = Math.hypot(dx, dz), lim = (W / 2 - 8) / zoom;
      if (dd > lim) { if (!ring) return; dx *= lim / dd; dz *= lim / dd; }
      g.fillStyle = col; g.beginPath(); g.arc(dx, dz, r / zoom, 0, 6.2832); g.fill(); if (ring) { g.strokeStyle = '#000'; g.lineWidth = 2 / zoom; g.stroke(); }
    }
    if (traffic) for (i = 0; i < traffic.cars.length; i++) { var c = traffic.cars[i]; if (Math.abs(c.x - pp[0]) < 110 && Math.abs(c.z - pp[1]) < 110) dot(c.x, c.z, 2.4, '#aab2bd'); }
    if (peds) for (i = 0; i < peds.list.length; i++) { var q = peds.list[i]; if (q.dist < 70) dot(q.x, q.z, 1.8, '#ffffff'); }
    dot(RUG.x, RUG.z, 6, '#3ddc84', true); dot(HOME.x, HOME.z + 5, 5, '#ffffff', true);
    if (wpt) dot(wpt.x, wpt.z, 6, '#5aa0ff', true);
    if (job.st !== 'off') { var t = job.st === 'pickup' ? job.pickup : job.drop; dot(t[0], t[1], 7, job.st === 'pickup' ? '#ffb020' : '#2ee6a0', true); }
    if (mode === 'foot' && cur) { var vp = vehPos(); dot(vp[0], vp[1], 4, '#ff7a1a', true); }
    g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(W / 2, W / 2 - 8); g.lineTo(W / 2 + 6, W / 2 + 6); g.lineTo(W / 2 - 6, W / 2 + 6); g.closePath(); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke();
  }

  /* ---------------- HUD ---------------- */
  var lastGearTxt = '', lastSpeed = -1;
  function updateHud() {
    var ph = cur.ph, sp = Math.round(ph.kmh());
    if (sp !== lastSpeed) { $('speed').firstChild.nodeValue = sp; lastSpeed = sp; }
    var g = cur.cfg.cvt ? 'D' : (ph.reverse ? 'R' : (ph.kmh() < 1 && ph.throttle < 0.05 ? 'N' : String(ph.gear)));
    if (cur.def.id === 'pcx' || curId === 'pcx') g = ph.reverse ? 'R' : (ph.kmh() < 1 && ph.throttle < 0.05 ? 'N' : 'D');
    if (g !== lastGearTxt) { $('gear').textContent = g; lastGearTxt = g; }
    $('rpm').firstChild.style.width = Math.round(clamp((ph.rpm - cur.cfg.idle) / (cur.cfg.redline - cur.cfg.idle), 0, 1) * 100) + '%';
  }
  var promptOn = false, lastPromptTxt = '';
  function ctxAction() {
    if (mode === 'veh') return { type: 'exit', label: 'İN', ok: cur.ph.kmh() < 12 };
    if (pray.on || dlg) return { type: 'none', label: '…', ok: false };
    if (interior && inter) {
      if (Math.hypot(walker.x - inter.slot.x, walker.z - inter.slot.z) < 1.4) { var ii = Life.prayerIndex(clockMin); return { type: 'pray', label: 'NAMAZ', ok: true, hint: ii >= 0 && prayed[ii] <= 0 ? 'Cemaatle ' + Life.PRAYERS[ii].n + ' namazını kıl' : 'Cemaatle nafile namaz kıl' }; }
      if (Math.hypot(walker.x - inter.imamPos.x, walker.z - inter.imamPos.z) < 2.8) return { type: 'talk', label: 'KONUŞ', ok: true, ped: imamObj, hint: 'İmam hocayla konuş' };
      if (Math.hypot(walker.x - inter.exit.x, walker.z - inter.exit.z) < 2.4) return { type: 'mosqueOut', label: 'ÇIK', ok: true, hint: 'Camiden çık' };
      return { type: 'none', label: 'ÇIK', ok: false };
    }
    if (Math.hypot(walker.x - MDOOR.x, walker.z - MDOOR.z) < 2.6) return { type: 'mosqueIn', label: 'GİR', ok: true, hint: 'Camiye gir' };
    if (Math.hypot(walker.x - RUG.x, walker.z - RUG.z) < 3.2) { var idx = Life.prayerIndex(clockMin); return { type: 'pray', label: 'NAMAZ', ok: true, hint: idx >= 0 && prayed[idx] <= 0 ? Life.PRAYERS[idx].n + ' namazını kıl' : 'Nafile namaz kıl' }; }
    var pd = peds ? peds.nearest(walker.x, walker.z, 2.6) : null, dv = nearVehicle();
    if (pd && (dv < 0 || Math.hypot(pd.x - walker.x, pd.z - walker.z) < dv)) return { type: 'talk', label: 'KONUŞ', ok: true, ped: pd, hint: pd.name + ' ile konuş' };
    if (dv >= 0) return { type: 'enter', label: 'BİN', ok: true, hint: 'Araca bin' };
    return { type: 'none', label: 'BİN', ok: false };
  }
  function updatePrompt() {
    var a = ctxAction(), b = $('bAct'); if (b.textContent !== a.label) b.textContent = a.label;
    b.classList.toggle('dim', !a.ok);
    var want = mode === 'foot' && a.ok && a.hint, txt = want ? (isTouch ? a.hint + ' · ' + a.label + ' düğmesi' : 'E: ' + a.hint) : '';
    if (want !== promptOn || txt !== lastPromptTxt) { promptOn = want; lastPromptTxt = txt; $('prompt').classList.toggle('on', !!want); if (want) $('prompt').textContent = txt; }
  }

  /* ---------------- Durum geçişleri ---------------- */
  function setState(s) {
    state = s;
    show('menu', s === 'menu'); show('pause', s === 'pause'); show('hud', s === 'play' || s === 'pause');
    show('touch', (s === 'play') && isTouch); show('about', false); show('loading', s === 'loading');
    if (s !== 'play' && s !== 'pause') { if (dlg) closeDialogue(); if (pray.on) { pray.on = false; show('prayBox', false); } }
    $('kbhint').style.display = isTouch ? 'none' : 'block';
    if (s !== 'play') { Snd.silence(); touch.left = touch.right = touch.gas = touch.brake = touch.hb = touch.wh = 0; }
    if (s === 'menu' && interior) setInteriorView(false);
    if (s === 'menu') { menuPose(); } setEnv(s === 'menu');
  }
  function menuPose() {
    if (!cur) return;
    mode = 'foot'; walker.x = DOOR.x; walker.z = DOOR.z; walker.yaw = DOOR.yaw;
    if (hero.root.parent) hero.root.parent.remove(hero.root); hero.root.visible = false; menuRide = false;
  }
  var menuRide = false;
  function startGame(inVeh) {
    Snd.init(); if (!cur) return;
    parkVehicle(); walker.x = DOOR.x; walker.z = DOOR.z; walker.yaw = DOOR.yaw; walker.speed = 0; camPos.set(DOOR.x, 2, DOOR.z + 4);
    setState('play'); setMode('foot', true); camYaw = walker.yaw;
    if (inVeh) { setMode('veh'); }
    refreshControls();
  }

  function updateWpt(dt) {
    if (!wpt) { if (wptBeam.visible) wptBeam.visible = false; return; }
    var pp = playerPos(); wptBeam.position.set(wpt.x, 0, wpt.z); wptBeam.rotation.y += dt * 0.5;
    if (Math.hypot(wpt.x - pp[0], wpt.z - pp[1]) < 9) { wpt = null; wptBeam.visible = false; toast('Camiye vardın'); }
  }
  /* ---------------- Ana döngü ---------------- */
  var acc = 0, last = 0, STEP = 1 / 180, tNow = 0, smokeAcc = 0, HOLD = { steer: 0, throttle: 0, brake: 0, handbrake: 1, wheelie: 0 }, NOINP = HOLD;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts; tNow += dt;
    if (state === 'loading' || !cur) return;
    var playing = state === 'play';
    if (state === 'menu') { var wr = cur.ph.wheelRot; cur.ph.reset(GX, GZ, menuAng); cur.ph.wheelRot = wr; cur.ph.wheelRotRear = wr; }
    if (state === 'menu' && world.dyn.length) world.dyn.length = 0;
    if (playing) {
      var inp = readInput(dt); acc += dt; var n = 0, maxImp = 0;
      tickClock(dt); if (Math.floor(clockMin) !== lastTimeApplied) applyTime(); updateInfo(); if (!interior) updateLife(dt); updateWpt(dt);
      if (actQueued) { actQueued = false; doAct(); }
      if (mode === 'veh') {
        while (acc >= STEP && n < 12) { cur.ph.step(STEP, inp, world); if (cur.ph.impact > maxImp) maxImp = cur.ph.impact; acc -= STEP; n++; }
      } else {
        if (pray.on) { walker.speed = 0; stepPrayer(dt, !!(inp.rawSteer || inp.throttle || inp.brake)); }
        else if (dlg) { walker.speed = 0; walker.turn = 0; }
        else stepWalker(dt, inp);
        while (acc >= STEP && n < 12) { if (cur.ph.speed > 0.05 || cur.ph.impact > 0 || Math.abs(cur.ph.w) > 0.01) cur.ph.step(STEP, HOLD, world); acc -= STEP; n++; }
      }
      if (n === 12) acc = 0;
      if (maxImp > 2.5) { Snd.crash(maxImp); shake = Math.min(0.6, maxImp * 0.03); if (maxImp > 5) job.hits++; }
      smokeAcc += dt;
      if (mode === 'veh' && cur.ph.skid > 0.35 && cur.ph.speed > 3 && smokeAcc > 0.05) {
        smokeAcc = 0; var anc = cur.vis.smokeAnchors, s = Math.sin(cur.ph.yaw), c = Math.cos(cur.ph.yaw), mp = cur.ph.modelPos();
        for (var i = 0; i < anc.length; i++) { var a = anc[i]; smoke.emit(mp[0] + a[0] * c + a[2] * s, a[1], mp[1] - a[0] * s + a[2] * c); }
      }
      if (mode === 'veh') updateHud();
      updateJob(dt); updatePrompt(); drawMini();
    }
    smoke.update(dt);
    cur.vis.update(cur.ph, tNow, sirenOn);
    // karakter
    if (state === 'menu') { /* karakter gizli */ } else if (mode === 'veh') { if (cur.def.kind === 'bike') cur.vis.rider(dt, cur.ph.speed); }
    else {
      hero.root.position.set(walker.x, 0, walker.z); hero.root.rotation.set(0, walker.yaw, 0); hero.update(dt, pray.on ? prayO : { mode: 'walk', speed: walker.speed });
      if (interior) {
        inter.faceImam(!pray.on && dlg && dlgPed === imamObj ? Math.atan2(-(walker.x - inter.imamPos.x), -(walker.z - inter.imamPos.z)) : 0);
        inter.update(dt, pray.on && pray.inside ? pray.t : -1, tNow);
      }
    }
    updateCamera(dt, state !== 'menu');
    Snd.update(cur.ph, cur.cfg, playing && mode === 'veh', sirenOn);
    if (playing && mode === 'veh' && nightK > 0.05) { var hp = cur.ph, hm = vehPos(); headL.position.set(hm[0] + hp.fx * 1.8, 0.85, hm[1] + hp.fz * 1.8); headL.target.position.set(hm[0] + hp.fx * 30, 0, hm[1] + hp.fz * 30); headL.intensity = 2.6 * nightK; } else headL.intensity = 0;
    if (rugRing) rugRing.material.opacity = 0.45 + 0.3 * Math.sin(tNow * 3);
    renderer.render(scene, camera);
  }

  /* ---------------- Arayüz bağlantıları ---------------- */
  function on(id, fn) { var el = $(id); el.addEventListener('click', function (e) { Snd.init(); fn(e); }); }
  (function buildMenu() {
    $('gPrev').addEventListener('click', function () { Snd.init(); stepVehicle(-1); });
    $('gNext').addEventListener('click', function () { Snd.init(); stepVehicle(1); });
    window.addEventListener('keydown', function (e) { if (state !== 'menu') return; if (e.code === 'ArrowLeft') stepVehicle(-1); else if (e.code === 'ArrowRight') stepVehicle(1); else if (e.code === 'Enter') startGame(false); });
    var sw = $('swatches'); sw.innerHTML = '';
    COLORS.forEach(function (c, i) {
      var b = document.createElement('button'); b.className = 'sw'; b.title = c.n; b.setAttribute('aria-label', c.n);
      b.style.background = '#' + ('000000' + c.h.toString(16)).slice(-6);
      b.addEventListener('click', function () { Snd.init(); colorIdx = i; store.set('color', String(i)); applyPaint(); updateSwatches(); });
      sw.appendChild(b);
    });
  })();
  on('btnStart', function () { startGame(false); }); on('btnStartVeh', function () { startGame(true); });
  on('btnPause', function () { setState('pause'); }); on('pResume', function () { setState('play'); });
  on('pChange', function () { setState('menu'); });
  on('btnCam', cycleCam); on('btnSiren', toggleSiren); on('btnReset', resetVehicle); on('btnJob', toggleJob);
  function cycleQuality() { quality = (quality + 1) % 3; store.set('quality', String(quality)); applyQuality(); }
  on('btnQuality', cycleQuality); on('pQuality', cycleQuality);
  function toggleSound() { Snd.setMuted(!Snd.isMuted()); var s = 'Ses: ' + (Snd.isMuted() ? 'Kapalı' : 'Açık'); $('btnSound').textContent = s; $('pSound').textContent = s; }
  on('btnSound', toggleSound); on('pSound', toggleSound);
  function openAbout() { show('about', true); }
  on('btnAbout', openAbout); on('pAbout', openAbout);
  on('aClose', function () { show('about', false); });
  $('btnSound').textContent = 'Ses: ' + (Snd.isMuted() ? 'Kapalı' : 'Açık'); $('pSound').textContent = $('btnSound').textContent;
  document.addEventListener('visibilitychange', function () { if (document.hidden && state === 'play') setState('pause'); });
  $('dlgOpts').addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('.dopt') : null; if (b) { Snd.init(); dialogueChoose(parseInt(b.getAttribute('data-i'), 10)); } });
  setMoney(money);

  /* ---------------- Başlat ---------------- */
  var LOADS = [
    loadGLB('models/district.glb', 'district'),
    fetch('models/district.json').then(function (r) { if (!r.ok) throw new Error('district.json yüklenemedi'); return r.json(); }),
    ensureVehicle(curId),
    loadGLB('models/house.glb', 'house'),
    loadGLB('models/mosque.glb', 'mosque'),
    loadGLB('models/motel.glb', 'motel'),
    loadGLB('models/nightbld.glb', 'tower'),
    loadGLB('models/aband.glb', 'aband'),
    loadGLB('models/civic_t.glb', 'tciv'),
    loadGLB('models/peugeot_t.glb', 'tpeu'),
    loadGLB('models/police_t.glb', 'tpol')
  ];
  function b64Bytes(t) { var bin = atob(t), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function scatter(rect, n, seed, ex) {
    var r = City.rng(seed), out = [], k = 0;
    while (out.length < n && k++ < n * 30) {
      var x = rect[0] + r() * (rect[1] - rect[0]), z = rect[2] + r() * (rect[3] - rect[2]), bad = false;
      for (var i = 0; ex && i < ex.length; i++) if (Math.abs(x - ex[i][0]) < ex[i][2] && Math.abs(z - ex[i][1]) < ex[i][3]) bad = true;
      if (!bad) out.push([x, z, 0.75 + r() * 0.6, r()]);
    }
    return out;
  }
  Promise.all(LOADS).then(function (res) {
    var dg = res[0], dj = res[1];
    // --- şehir bölgesi
    var dRoot = dg.scene; prepModel(dRoot); cityGroup.add(dRoot);
    clsW = dj.W; clsH = dj.H; clsX0 = dj.X0; clsZ0 = dj.Z0; clsGrid = b64Bytes(dj.cls);
    graph = Life.prepEdges(dj.graph);
    var boxes = dj.boxes.slice();
    // --- otoban halkası + bağlantılar + çim
    var city = City.build(cityGroup); boxes = boxes.concat(city.boxes);
    // --- yerleşkeler
    var landmarks = [];
    function place(obj, x, z, y, sy, rot) { obj.position.set(x, y || 0, z); if (sy) obj.scale.y = sy; if (rot) obj.rotation.y = rot; cityGroup.add(obj); }
    var house = res[3].scene; prepModel(house); place(house, HOME.x, HOME.z, 0); boxes.push([HOME.x, HOME.z, HOME.hx, HOME.hz, 0, 1]); landmarks.push([HOME.x, HOME.z, HOME.hx, HOME.hz]);
    var mosque = res[4].scene; prepModel(mosque); place(mosque, MOSQUE.x, MOSQUE.z, MOSQUE.y);
    // cami çarpışmaları: ibadethane gövdesi + avlu duvarları (giriş güneyde, 7 m açıklık)
    boxes.push([MOSQUE.x, MOSQUE.z - 9.55, 12.3, 11.45, 0, 1], [MOSQUE.x - 11.7, MOSQUE.z + 11.3, 0.8, 8.4, 0, 1], [MOSQUE.x + 11.7, MOSQUE.z + 11.3, 0.8, 8.4, 0, 1],
      [MOSQUE.x - 8, MOSQUE.z + 20.2, 4.5, 0.8, 0, 1], [MOSQUE.x + 8, MOSQUE.z + 20.2, 4.5, 0.8, 0, 1]);
    landmarks.push([MOSQUE.x, MOSQUE.z, 12.4, 21]);
    (function () {   // cami giriş kapısı (cephedeki kapı yüzeyinin önüne)
      var c = document.createElement('canvas'); c.width = 512; c.height = 288; var x = c.getContext('2d');
      x.fillStyle = '#d6b45c'; x.fillRect(0, 0, 512, 288); x.fillStyle = '#5b3a1e'; x.fillRect(12, 12, 488, 276);
      for (var k = 0; k < 2; k++) {
        var X = 20 + k * 240; x.fillStyle = '#6e4423'; x.fillRect(X, 20, 230, 268);
        for (var r = 0; r < 2; r++) { x.strokeStyle = '#d6b45c'; x.lineWidth = 4; x.strokeRect(X + 18, 36 + r * 124, 194, 108); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(X + 22, 40 + r * 124, 186, 100); }
        x.fillStyle = '#e6c870'; x.beginPath(); x.arc(X + (k ? 24 : 206), 160, 9, 0, 6.3); x.fill();
      }
      x.fillStyle = '#d6b45c'; x.fillRect(250, 12, 12, 276);
      var tx = new T.CanvasTexture(c); if (T.sRGBEncoding) tx.encoding = T.sRGBEncoding;
      var door = new T.Mesh(new T.PlaneGeometry(3.4, 1.9), new T.MeshStandardMaterial({ map: tx, roughness: 0.7, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      door.position.set(MOSQUE.x, 1.07, MOSQUE.z + 1.06); cityGroup.add(door);
      var rg = new T.Mesh(new T.RingGeometry(1.2, 1.4, 28), new T.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false }));
      rg.rotation.x = -Math.PI / 2; rg.position.set(MDOOR.x, 0.07, MDOOR.z + 0.2); cityGroup.add(rg);
    })();
    var motel = res[5].scene; prepModel(motel); place(motel, MOTEL.x, MOTEL.z, 0); boxes.push([MOTEL.x, MOTEL.z, 36, 26.5, 0, 1]); landmarks.push([MOTEL.x, MOTEL.z, 38, 28.5]);
    TOWERS.forEach(function (t, i) { var o = i ? res[6].scene.clone(true) : res[6].scene; prepModel(o); place(o, t[0], t[1], 0, t[2]); boxes.push([t[0], t[1], 13.6, 13.6, 0, 1]); landmarks.push([t[0], t[1], 14, 14]); });
    var ab = res[7].scene; prepModel(ab); place(ab, ABAND.x, ABAND.z, 0); boxes.push([ABAND.x, ABAND.z, 8, 8, 0, 1]); landmarks.push([ABAND.x, ABAND.z, 8.4, 8.4]);
    // --- ağaçlar: park, evin ve caminin çevresi, otoban dışı
    var extra = scatter([-23, 24, 48, 95], 34, 11).concat(scatter([-259, -192, 49, 112], 14, 12, [[MOSQUE.x, MOSQUE.z, 15, 24]]), scatter([121, 186, 49, 112], 12, 13, [[HOME.x, HOME.z, 9, 7], [PARK.x, PARK.z, 6, 4], [ABAND.x, ABAND.z, 10, 10]]),
      scatter([-169, -136, -25, 4], 8, 14), scatter([-97, -46, -97, -82], 6, 15), scatter([-97, -46, 82, 97], 6, 16), scatter([47, 98, 82, 114], 6, 17, [[ABAND.x, ABAND.z, 11, 11]]));
    var rects = landmarks.map(function (l) { return [l[0], l[1], l[2], l[3]]; });
    var trees = City.addTrees(cityGroup, city, rects, 900, 7, extra); boxes = boxes.concat(trees.boxes);
    // park zemini + bankler
    var gt = City.grassTexture(); gt.repeat.set(4, 4);
    var pk = new T.Mesh(new T.PlaneGeometry(47, 47), new T.MeshLambertMaterial({ map: gt, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); pk.rotation.x = -Math.PI / 2; pk.position.set(0.5, 0.02, 71.5); cityGroup.add(pk);
    var bmat = new T.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.8 });
    [[-10, 60], [10, 60], [-10, 83], [10, 83]].forEach(function (b) { var m = new T.Mesh(new T.BoxGeometry(2.2, 0.5, 0.6), bmat); m.position.set(b[0], 0.3, b[1]); cityGroup.add(m); boxes.push([b[0], b[1], 1.2, 0.4, 0, 1]); });
    buildRug();
    cityInfo = { ring: city.ring, landmarks: landmarks };
    world = new P.World(boxes, [WORLD.hx, WORLD.hz]);
    inter = Interior.build({ ox: IX, oz: IZ, rnd: City.rng(77), Character: WK.Character, quality: quality }); scene.add(inter.group);
    imamObj.x = inter.imamPos.x; imamObj.z = inter.imamPos.z;
    buildMini();
    // --- trafik + yayalar
    var models = { civic: res[8].scene, peugeot: res[9].scene, police: res[10].scene };
    Object.keys(models).forEach(function (k) { prepModel(models[k]); models[k].traverse(function (o) { if (o.isMesh && o.material && vehMats.indexOf(o.material) < 0) { vehMats.push(o.material); o.material.envMap = envDay; o.material.envMapIntensity = 0.75; } }); });
    var rnd = City.rng(2024), nR = quality === 0 ? 18 : 30;
    traffic = new Life.Traffic({ scene: scene, parent: lifeGroup, rnd: rnd, graph: graph, ring: city.ring, RING: City.RING, models: models, blobTex: blobTex, nRing: nR, nCity: quality === 0 ? 12 : (quality === 1 ? 18 : 24) });
    peds = new Life.Peds({ scene: scene, parent: lifeGroup, rnd: rnd, graph: graph, Character: WK.Character, walkable: walkableAt, count: 30, pool: quality === 0 ? 8 : 14, radius: quality === 0 ? 60 : 85 });
    hiddenWorld = [cityGroup, lifeGroup];
    selectVehicle(curId);
    applyTime(); updateInfo(true);
    window.__game = { interior: function () { return interior; }, inter: function () { return inter; }, enterMosque: enterMosque, leaveMosque: leaveMosque, walker: walker, mode: function () { return mode; }, state: function () { return state; }, cur: function () { return cur; }, job: job, money: function () { return money; }, world: world, vehicles: vehicles, traffic: traffic, peds: peds,
      respect: function () { return respect; }, clock: function () { return clockMin; }, setClock: function (m) { clockMin = m; applyTime(); updateInfo(true); }, prayed: function () { return prayed; }, dlg: function () { return dlg; }, pray: pray,
      walkable: walkableAt, ctx: ctxAction, act: doAct, choose: dialogueChoose, wpt: function () { return wpt; }, setRespect: function (r) { respect = r; }, setPrayed: function (a) { prayed = a; },
      setPlayer: function (x, z) { if (mode === 'veh') { cur.ph.x = x; cur.ph.z = z; } else { walker.x = x; walker.z = z; } } };
    setState('menu');
    requestAnimationFrame(frame);
  }).catch(function (e) { window.__showErr('Yükleme hatası: ' + (e && e.message ? e.message : e)); });
})();
