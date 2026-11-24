/* Şehir hayatı: trafik (gerçek araç modelleri), yayalar, namaz vakitleri, diyalog metinleri. */
(function () {
  'use strict';
  var T = window.THREE;
  var clamp = function (x, a, b) { return x < a ? a : (x > b ? b : x); };
  function angDiff(a, b) { var d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }

  /* =============== Namaz vakitleri (oyun saati, dakika) =============== */
  var PRAYERS = [
    { id: 'sabah', n: 'Sabah', a: 300, b: 420 },
    { id: 'ogle', n: 'Öğle', a: 720, b: 930 },
    { id: 'ikindi', n: 'İkindi', a: 930, b: 1110 },
    { id: 'aksam', n: 'Akşam', a: 1110, b: 1200 },
    { id: 'yatsi', n: 'Yatsı', a: 1200, b: 1440 }
  ];
  function prayerIndex(m) { for (var i = 0; i < PRAYERS.length; i++) if (m >= PRAYERS[i].a && m < PRAYERS[i].b) return i; return -1; }
  function nextPrayer(m) { for (var i = 0; i < PRAYERS.length; i++) if (PRAYERS[i].a > m) return i; return 0; }
  function hhmm(m) { m = ((Math.floor(m) % 1440) + 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }

  /* =============== Namaz hareketleri (karakter yerel uzay: ileri = -z) =============== */
  var POSE = {
    stand: { hy: 0.935, hz: 0, lean: 0.03, f: [[-0.1, 0.075, 0], [0.1, 0.075, 0]], h: [[-0.07, 1.06, -0.2], [0.07, 1.06, -0.2]], pole: [0, 0, -1] },
    raise: { hy: 0.935, hz: 0, lean: 0.0, f: [[-0.1, 0.075, 0], [0.1, 0.075, 0]], h: [[-0.2, 1.56, -0.1], [0.2, 1.56, -0.1]], pole: [0, 0, -1] },
    bow: { hy: 0.9, hz: 0.12, lean: 1.45, f: [[-0.1, 0.075, 0], [0.1, 0.075, 0]], h: [[-0.15, 0.52, -0.1], [0.15, 0.52, -0.1]], pole: [0, 0, -1] },
    sajda: { hy: 0.24, hz: 0.55, lean: 1.84, f: [[-0.09, 0.07, 0.6], [0.09, 0.07, 0.6]], h: [[-0.2, 0.05, -0.22], [0.2, 0.05, -0.22]], pole: [0, 0, -1] },
    sit: { hy: 0.22, hz: 0.48, lean: 0.06, f: [[-0.08, 0.07, 0.5], [0.08, 0.07, 0.5]], h: [[-0.11, 0.27, 0.2], [0.11, 0.27, 0.2]], pole: [0, 0, -1] }
  };
  var PRAYER_SEQ = [
    ['stand', 2.4, 'Niyet · Kıyam'], ['raise', 0.9, 'Tekbir'], ['stand', 2.0, 'Kıyam'], ['bow', 2.2, 'Rükû'], ['stand', 1.4, 'Kavme'],
    ['sajda', 2.4, 'Secde'], ['sit', 1.2, 'Celse'], ['sajda', 2.4, 'Secde'],
    ['stand', 1.8, '2. rekât · Kıyam'], ['bow', 2.0, 'Rükû'], ['stand', 1.2, 'Kavme'], ['sajda', 2.2, 'Secde'], ['sit', 1.0, 'Celse'], ['sajda', 2.2, 'Secde'],
    ['sit', 2.6, 'Tahiyyat'], ['sit', 1.3, 'Selam →'], ['sit', 1.1, 'Selam ←']
  ];
  var PRAYER_TOTAL = 0; PRAYER_SEQ.forEach(function (s) { PRAYER_TOTAL += s[1]; });
  /** t saniyedeki poz: {hy,hz,lean,f,h,pole,label,k} — geçişler 0.6 sn'de yumuşatılır. */
  function prayerPose(t, out) {
    var acc = 0, i, prev = POSE.stand;
    for (i = 0; i < PRAYER_SEQ.length; i++) {
      var s = PRAYER_SEQ[i];
      if (t < acc + s[1] || i === PRAYER_SEQ.length - 1) {
        var k = clamp((t - acc) / 0.6, 0, 1); k = k * k * (3 - 2 * k);
        var A = prev, B = POSE[s[0]];
        out.hy = A.hy + (B.hy - A.hy) * k; out.hz = A.hz + (B.hz - A.hz) * k; out.lean = A.lean + (B.lean - A.lean) * k;
        for (var j = 0; j < 2; j++) for (var q = 0; q < 3; q++) { out.f[j][q] = A.f[j][q] + (B.f[j][q] - A.f[j][q]) * k; out.h[j][q] = A.h[j][q] + (B.h[j][q] - A.h[j][q]) * k; }
        out.pole = B.pole; out.label = s[2]; out.i = i; return out;
      }
      acc += s[1]; prev = POSE[s[0]];
    }
    return out;
  }

  /* =============== Yardımcı: çok noktalı yol üzerinde ilerleme =============== */
  function prepEdges(graph) {
    var E = graph.edges, i, k;
    for (i = 0; i < E.length; i++) {
      var e = E[i], pts = e[2], cum = [0];
      for (k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      e.cum = cum; e.len = cum[cum.length - 1]; e.w = e[3];
    }
    var adj = graph.nodes.map(function () { return []; });
    for (i = 0; i < E.length; i++) { adj[E[i][0]].push({ e: i, dir: 1 }); adj[E[i][1]].push({ e: i, dir: -1 }); }
    graph.adj = adj; return graph;
  }
  /** kenar e, yön dir, mesafe d (yönde) -> out {x,z,fx,fz} */
  function edgeAt(edge, dir, d, out) {
    var L = edge.len, s = dir > 0 ? d : L - d, cum = edge.cum, pts = edge[2], k = 1;
    s = clamp(s, 0, L);
    while (k < cum.length - 1 && cum[k] < s) k++;
    var a = pts[k - 1], b = pts[k], sl = cum[k] - cum[k - 1] || 1, t = (s - cum[k - 1]) / sl;
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t;
    var fx = (b[0] - a[0]) / sl, fz = (b[1] - a[1]) / sl; if (dir < 0) { fx = -fx; fz = -fz; }
    out.fx = fx; out.fz = fz; return out;
  }
  function nextEdge(graph, node, fromEdge, rnd) {
    var list = graph.adj[node], opts = list.filter(function (o) { return o.e !== fromEdge; });
    if (!opts.length) opts = list;
    return opts[Math.floor(rnd() * opts.length) % opts.length];
  }

  /* =============== Trafik =============== */
  var CAR_DIM = { civic: [2.25, 0.92, 4.5], peugeot: [2.3, 0.9, 4.6], police: [2.7, 1.0, 5.3] };
  var PAINTS = [0xc4161c, 0x1d4ed8, 0xf1f1f1, 0x15171a, 0xb5b9c0, 0xf2b500, 0x1f8a4c, 0xff6a13, 0x7a8088, 0x5b2a86, 0x8a1c2e, 0x2a5f6b];
  function srgb(hex) { var c = new T.Color(hex); if (c.convertSRGBToLinear) c.convertSRGBToLinear(); return c; }

  function Traffic(o) {
    var self = this; this.scene = o.scene; this.parent = o.parent || o.scene; this.rnd = o.rnd; this.graph = prepEdges(o.graph); this.ring = o.ring; this.RING = o.RING;
    this.cars = []; this.blobTex = o.blobTex; this.models = o.models; this.walkable = o.walkable;
    var kinds = ['civic', 'peugeot', 'civic', 'peugeot'], i, c;
    function pickKind(allowPolice) { return allowPolice && self.rnd() < 0.09 ? 'police' : kinds[Math.floor(self.rnd() * kinds.length)]; }
    // otoban: her yönde 3 şerit
    var nRing = o.nRing, perLane = nRing / 6;
    for (var dir = 1; dir >= -1; dir -= 2) for (var lane = 0; lane < 3; lane++) for (i = 0; i < perLane; i++) {
      c = this.makeCar(pickKind(true)); c.type = 'ring'; c.dir = dir; c.lane = lane;
      c.s = (i + self.rnd() * 0.6 + lane * 0.31 + (dir > 0 ? 0 : 0.17)) / perLane * this.ring.total;
      c.vmax = [30, 25, 20.5][lane] + (self.rnd() - 0.5) * 3; c.v = c.vmax; this.cars.push(c);
    }
    // şehir: yol grafiği
    for (i = 0; i < o.nCity; i++) {
      c = this.makeCar(pickKind(true)); c.type = 'city';
      var ei = Math.floor(self.rnd() * this.graph.edges.length), E = this.graph.edges[ei];
      c.e = ei; c.edir = self.rnd() < 0.5 ? 1 : -1; c.d = self.rnd() * E.len; c.lane = 2.4 + (E.w > 7 && self.rnd() < 0.35 ? 3.0 : 0);
      c.vmax = 8.5 + self.rnd() * 3.5; c.v = c.vmax * 0.6;
      var p = edgeAt(E, c.edir, c.d, this._p); c.x = p.x; c.z = p.z; c.fx = p.fx; c.fz = p.fz; c.yaw = Math.atan2(-p.fx, -p.fz);
      c.off = c.lane; this.cars.push(c);
    }
    this._p = { x: 0, z: 0, fx: 0, fz: 0 }; this.obst = [];
  }
  Traffic.prototype._p = { x: 0, z: 0, fx: 0, fz: 0 };
  Traffic.prototype.makeCar = function (kind) {
    var src = this.models[kind], g = src.clone(true), hex = kind === 'police' ? null : PAINTS[Math.floor(this.rnd() * PAINTS.length)], wheels = {};
    g.traverse(function (o) {
      if (/^wheel_(fl|fr|rl|rr)$/.test(o.name)) wheels[o.name.slice(6)] = o;
      if (o.isMesh && hex !== null && o.material && o.material.name === 'paint') { o.material = o.material.clone(); o.material.color.copy(srgb(hex)); }
    });
    var root = new T.Group(); root.add(g);
    var blob = new T.Mesh(new T.PlaneGeometry(CAR_DIM[kind][1] * 2.3, CAR_DIM[kind][2] * 1.12), new T.MeshBasicMaterial({ map: this.blobTex, transparent: true, depthWrite: false, fog: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.07; blob.renderOrder = 1; root.add(blob);
    this.parent.add(root); root.visible = false;
    var d = CAR_DIM[kind];
    return { g: root, kind: kind, wheels: wheels, hx: d[0], hz: d[1], len: d[2], x: 0, z: 0, yaw: 0, v: 0, vmax: 10, rot: 0, stuck: 0, ghost: 0, vx: 0, vz: 0, fx: 0, fz: -1, shown: false,
      box: { cx: 0, cz: 0, hx: d[2] / 2, hz: d[1] * 0.98, c: 1, s: 0, vx: 0, vz: 0, r: Math.hypot(d[2] / 2, d[1]), kind: 3 } };
  };
  Traffic.prototype.ringAt = function (s, out) {
    var pts = this.ring, N = pts.length, tot = pts.total; s = ((s % tot) + tot) % tot;
    var lo = 0, hi = N - 1; while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (pts[mid].s <= s) lo = mid; else hi = mid - 1; }
    var i = lo, a = pts[i], b = pts[(i + 1) % N], sb = i + 1 === N ? tot : b.s, t = (s - a.s) / ((sb - a.s) || 1);
    out.x = a.x + (b.x - a.x) * t; out.z = a.z + (b.z - a.z) * t;
    var tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t, l = Math.hypot(tx, tz) || 1; out.tx = tx / l; out.tz = tz / l; return out;
  };
  var _r = { x: 0, z: 0, tx: 0, tz: 1 };
  Traffic.prototype.update = function (dt, px0, pz0, extras) {
    var ne = extras ? extras.length : 0;
    var cars = this.cars, n = cars.length, i, j, c, o, RING = this.RING, lastV = [];
    var obst = this.obst; obst.length = 0;
    for (i = 0; i < n; i++) { c = cars[i]; obst.push(c); }
    for (i = 0; i < n; i++) {
      c = cars[i]; var vt = c.vmax;
      if (c.type === 'city') {
        var E = this.graph.edges[c.e], rem = E.len - c.d;
        // yaklaşan köşe: yavaşla
        if (rem < 16) vt = Math.min(vt, 5.5 + rem * 0.3);
        else if (c.d < 8) vt = Math.min(vt, 6 + c.d * 0.35);
      }
      if (c.ghost > 0) { c.ghost -= dt; }
      else {
        var fx = c.fx, fz = c.fz, best = 1e9, bv = 0;
        for (j = 0; j < n + ne; j++) {
          o = j < n ? cars[j] : extras[j - n]; if (!o || o === c) continue;
          var dx = o.x - c.x, dz = o.z - c.z, fw = dx * fx + dz * fz;
          if (fw < 0.5 || fw > 42) continue;
          var lat = Math.abs(-dx * fz + dz * fx); if (lat > 2.2) continue;
          if (c.type === 'ring' && o.type === 'ring' && o.dir !== c.dir) continue;
          var gap = fw - c.len * 0.5 - (o.len || 2.2) * 0.5;
          if (gap < best) { best = gap; bv = o.v || 0; }
        }
        if (best < 1e8) vt = Math.min(vt, best < 3.2 ? 0 : Math.min(bv + (best - 3.2) * 0.9, (best - 2.2) * 1.5));
      }
      var a = vt > c.v ? 3.0 : 10; c.v += clamp(vt - c.v, -a * dt, a * dt); if (c.v < 0) c.v = 0;
      if (c.v < 0.3 && vt < 0.5) { c.stuck += dt; if (c.stuck > 5.5) { c.ghost = 3.5; c.stuck = 0; } } else c.stuck = 0;
      var px = c.x, pz = c.z;
      if (c.type === 'ring') {
        c.s += c.v * dt * c.dir;
        var rp = this.ringAt(c.s, _r), off = (c.dir > 0 ? 1 : -1) * (RING.median / 2 + RING.lane * (c.lane + 0.5));
        var tfx = c.dir * rp.tx, tfz = c.dir * rp.tz;
        c.x = rp.x + (-rp.tz) * off; c.z = rp.z + rp.tx * off; c.fx = tfx; c.fz = tfz;
        var ty = Math.atan2(-tfx, -tfz); if (!c._init) { c.yaw = ty; c._init = 1; } c.yaw += angDiff(c.yaw, ty) * Math.min(1, dt * 10);
      } else {
        var Ed = this.graph.edges[c.e]; c.d += c.v * dt;
        if (c.d >= Ed.len) {
          var node = c.edir > 0 ? Ed[1] : Ed[0], nx = nextEdge(this.graph, node, c.e, this.rnd);
          c.d = c.d - Ed.len; c.e = nx.e; c.edir = nx.dir; Ed = this.graph.edges[c.e]; if (c.d > Ed.len) c.d = 0;
        }
        var p = edgeAt(Ed, c.edir, c.d, this._p), rx = -p.fz, rz = p.fx, tx = p.x + rx * c.off, tz = p.z + rz * c.off;
        if (!c._init) { c.x = tx; c.z = tz; c.yaw = Math.atan2(-p.fx, -p.fz); c._init = 1; }
        var k = Math.min(1, dt * 7); c.x += (tx - c.x) * k; c.z += (tz - c.z) * k;
        c.fx += (p.fx - c.fx) * Math.min(1, dt * 6); c.fz += (p.fz - c.fz) * Math.min(1, dt * 6);
        var fl = Math.hypot(c.fx, c.fz) || 1; c.fx /= fl; c.fz /= fl;
        c.yaw += angDiff(c.yaw, Math.atan2(-c.fx, -c.fz)) * Math.min(1, dt * 8);
      }
      c.vx = dt > 0 ? (c.x - px) / dt : 0; c.vz = dt > 0 ? (c.z - pz) / dt : 0;
      if (Math.abs(c.vx) > 60 || Math.abs(c.vz) > 60) { c.vx = 0; c.vz = 0; }
      c.rot += c.v * dt / 0.31;
      // görünürlük
      var near = Math.hypot(c.x - px0, c.z - pz0), show = near < 240;
      if (show !== c.shown) { c.shown = show; c.g.visible = show; }
      if (show) {
        c.g.position.set(c.x, 0, c.z); c.g.rotation.y = c.yaw;
        if (c.wheels.fl) { c.wheels.fl.rotation.x = -c.rot; c.wheels.fr.rotation.x = -c.rot; c.wheels.rl.rotation.x = -c.rot; c.wheels.rr.rotation.x = -c.rot; }
      }
    }
  };
  /** oyuncuya yakın araçların dinamik çarpışma kutularını world.dyn'e yaz */
  Traffic.prototype.fillDyn = function (list, px, pz, R) {
    list.length = 0;
    for (var i = 0; i < this.cars.length; i++) {
      var c = this.cars[i]; if (Math.abs(c.x - px) > R || Math.abs(c.z - pz) > R) continue;
      var b = c.box; b.cx = c.x; b.cz = c.z; b.c = c.fx; b.s = c.fz; b.vx = c.vx; b.vz = c.vz; list.push(b);
    }
  };

  /* =============== Yayalar =============== */
  var NAMES = ['Ahmet', 'Mehmet', 'Ayşe', 'Fatma', 'Ali', 'Zeynep', 'Hasan', 'Emine', 'Mustafa', 'Elif', 'Yusuf', 'Kerem', 'Selin', 'Burak', 'Merve', 'İbrahim', 'Hüseyin', 'Esra', 'Murat', 'Derya', 'Emre', 'Hatice', 'Can', 'Büşra', 'Osman', 'Gül', 'Barış', 'Naz', 'Tarık', 'Leyla'];
  var ROLES = ['esnaf', 'öğrenci', 'emekli', 'kurye', 'ofis çalışanı', 'taksici', 'komşu', 'turist'];
  var SHIRTS = [0xd9531e, 0x2f6fb3, 0x3b8a4c, 0xb8b8b2, 0x7a2d6b, 0xd0a21f, 0x8c1f2b, 0x2e3a4f, 0x5d8aa8, 0xe2e2dc, 0x4a4a4a, 0xa65d2e];
  var PANTS = [0x2a3140, 0x1f2430, 0x4a4f5c, 0x5a4a3a, 0x30343c, 0x232a38];
  var SKINS = [0xc99a77, 0xe0b090, 0xa87855, 0x8d5b3d, 0xf0c8a8];

  function Peds(o) {
    var self = this; this.scene = o.scene; this.parent = o.parent || o.scene; this.rnd = o.rnd; this.graph = o.graph.adj ? o.graph : prepEdges(o.graph); this.Character = o.Character; this.walkable = o.walkable;
    this.list = []; this.pool = []; this.R = o.radius || 85;
    var E = this.graph.edges, i, k, tests = [1.9, 1.3, 0.7, 0.2, -0.5];
    // her kenar için kaldırım ofsetini doğrula (bina içine girmesin)
    for (i = 0; i < E.length; i++) {
      var e = E[i]; e.soff = [0, 0];
      for (var side = 0; side < 2; side++) {
        var sg = side ? 1 : -1, found = tests[tests.length - 1];
        for (var t = 0; t < tests.length; t++) {
          var off = e.w + tests[t], ok = true;
          for (var s = 0; s <= e.len && ok; s += 5) {
            var p = edgeAt(e, 1, s, this._p); if (!o.walkable(p.x - p.fz * sg * off, p.z + p.fx * sg * off)) ok = false;
          }
          if (ok) { found = tests[t]; break; }
        }
        e.soff[side] = sg * (e.w + found);
      }
    }
    for (i = 0; i < o.count; i++) {
      var ei = Math.floor(self.rnd() * E.length), side = self.rnd() < 0.5 ? 0 : 1, ed = E[ei];
      var pd = { id: i, name: NAMES[i % NAMES.length], role: ROLES[Math.floor(self.rnd() * ROLES.length)], e: ei, edir: self.rnd() < 0.5 ? 1 : -1, d: self.rnd() * ed.len, side: side,
        speed: 1.05 + self.rnd() * 0.5, v: 0, x: 0, z: 0, yaw: 0, state: 'walk', t: 0, slot: -1, shirt: SHIRTS[Math.floor(self.rnd() * SHIRTS.length)], pants: PANTS[Math.floor(self.rnd() * PANTS.length)], skin: SKINS[Math.floor(self.rnd() * SKINS.length)],
        dist: 1e9, wait: 0, gave: -1e9, chat: 0 };
      var q = edgeAt(ed, pd.edir, pd.d, this._p); pd.x = q.x - q.fz * ed.soff[side]; pd.z = q.z + q.fx * ed.soff[side]; pd.yaw = Math.atan2(-q.fx, -q.fz);
      this.list.push(pd);
    }
    for (i = 0; i < o.pool; i++) { var ch = new this.Character(); ch.root.visible = false; ch.root.rotation.order = 'YXZ'; this.parent.add(ch.root); this.pool.push({ ch: ch, ped: null }); }
  }
  Peds.prototype._p = { x: 0, z: 0, fx: 0, fz: 0 };
  Peds.prototype.update = function (dt, px, pz) {
    var L = this.list, i, p, E = this.graph.edges;
    for (i = 0; i < L.length; i++) {
      p = L[i]; p.dist = Math.hypot(p.x - px, p.z - pz);
      if (p.state === 'down') { p.t -= dt; if (p.t <= 0) { p.state = 'walk'; p.v = 0; } continue; }
      if (p.state === 'talk') { p.v = 0; continue; }
      if (p.wait > 0) { p.wait -= dt; p.v += (0 - p.v) * Math.min(1, dt * 6); if (p.wait <= 0) p.state = 'walk'; }
      else p.v += (p.speed - p.v) * Math.min(1, dt * 3);
      var ed = E[p.e]; p.d += p.v * dt;
      if (p.d >= ed.len) {
        var node = p.edir > 0 ? ed[1] : ed[0], nx = nextEdge(this.graph, node, p.e, this.rnd);
        p.d = 0; p.e = nx.e; p.edir = nx.dir; ed = E[p.e];
        if (this.rnd() < 0.3) { p.wait = 2 + this.rnd() * 5; p.state = 'idle'; }
        if (this.rnd() < 0.35) p.side = 1 - p.side;
      }
      var q = edgeAt(ed, p.edir, p.d, this._p), off = ed.soff[p.side], tx = q.x - q.fz * off, tz = q.z + q.fx * off, k = Math.min(1, dt * 4);
      if (!this.walkable(tx, tz)) { tx = q.x - q.fz * off * 0.5; tz = q.z + q.fx * off * 0.5; if (!this.walkable(tx, tz)) { tx = q.x; tz = q.z; } }
      if (p.v > 0.05 || p.wait <= 0) { var dx = tx - p.x, dz = tz - p.z; var nx2 = p.x + dx * k, nz2 = p.z + dz * k; if (this.walkable(nx2, nz2)) { p.x = nx2; p.z = nz2; } else { p.x = tx; p.z = tz; } if (Math.hypot(dx, dz) > 0.02) p.yaw += angDiff(p.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 6); }
    }
    // görünür havuz
    var pool = this.pool, R = this.R, s;
    for (s = 0; s < pool.length; s++) { var pp = pool[s].ped; if (pp && (pp.dist > R + 12)) { pool[s].ch.root.visible = false; pp.slot = -1; pool[s].ped = null; } }
    var cand = L.filter(function (a) { return a.slot < 0 && a.dist < R; }).sort(function (a, b) { return a.dist - b.dist; });
    for (i = 0; i < cand.length; i++) {
      var free = -1; for (s = 0; s < pool.length; s++) if (!pool[s].ped) { free = s; break; }
      if (free < 0) {   // en uzak görünürü değiştir
        var far = -1, fd = cand[i].dist; for (s = 0; s < pool.length; s++) if (pool[s].ped.dist > fd + 6) { fd = pool[s].ped.dist; far = s; }
        if (far < 0) break; pool[far].ped.slot = -1; pool[far].ch.root.visible = false; pool[far].ped = null; free = far;
      }
      var slot = pool[free], pd = cand[i], m = slot.ch.mats;
      slot.ped = pd; pd.slot = free; m.shirt.color.copy(srgb(pd.shirt)); m.pants.color.copy(srgb(pd.pants)); m.skin.color.copy(srgb(pd.skin)); slot.ch.root.visible = true;
    }
    for (s = 0; s < pool.length; s++) {
      var sl = pool[s], pd2 = sl.ped; if (!pd2) continue;
      var r = sl.ch.root; r.position.set(pd2.x, pd2.state === 'down' ? 0.12 : 0, pd2.z); r.rotation.y = pd2.yaw;
      if (pd2.state === 'down') { r.rotation.x = -1.5; sl.ch.update(dt, { mode: 'walk', speed: 0 }); }
      else { r.rotation.x = 0; sl.ch.update(dt, { mode: 'walk', speed: pd2.v }); }
    }
  };
  /** Araç gövdesi (OBB) yayalara çarptı mı? Çarpılan yayaları döndürür. */
  Peds.prototype.hitTest = function (x, z, fx, fz, hl, hw, speed) {
    var hits = [], L = this.list;
    if (speed < 2.2) return hits;
    for (var i = 0; i < L.length; i++) {
      var p = L[i]; if (p.state === 'down' || p.dist > 12) continue;
      var dx = p.x - x, dz = p.z - z, u = dx * fx + dz * fz, v = -dx * fz + dz * fx;
      if (Math.abs(u) < hl + 0.35 && Math.abs(v) < hw + 0.35) { p.state = 'down'; p.t = 7; p.v = 0; hits.push(p); }
    }
    return hits;
  };
  Peds.prototype.nearest = function (x, z, maxd) {
    var best = null, bd = maxd, L = this.list;
    for (var i = 0; i < L.length; i++) { var p = L[i]; if (p.state === 'down') continue; var d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    return best;
  };
  Peds.prototype.nearby = function (x, z, r, out) {
    out.length = 0; for (var i = 0; i < this.list.length; i++) { var p = this.list[i]; if (p.state !== 'down' && Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) out.push(p); } return out;
  };

  /* =============== Diyalog =============== */
  var CHAT = [
    'Hava bugün çok güzel, değil mi? Şehir de bir hareketli, bir hareketli…',
    'Otobanda bazıları çok hızlı gidiyor, bir şey olacak diye korkuyorum.',
    'Kurye arkadaşlar olmasa bu şehir yürümez, helal olsun size.',
    'Bu mahallede herkes birbirini tanır. Sen de artık bizdensin.',
    'Motosikletle şehirde dikkatli ol, yayalara yol ver, Allah yardımcın olsun.',
    'Akşam olunca şu gökdelenlerin ışıkları çok güzel görünüyor.',
    'Çay içer misin? Yok… yetişmem lazım, geç kaldım.'
  ];
  function tone(r) { return r >= 70 ? 2 : (r >= 35 ? 1 : 0); }
  /** env: { respect, minute, money, jobOff, mosqueText(), pray:{idx, done[], nextName, nextAt}, act(name,arg) } */
  function imamRoot(p, env) {
    var t = tone(env.respect), pr = env.pray, txt;
    if (t === 2) txt = 'Aleykümselam, evladım! Hayırlı insanlarla dolu bir cemaatimiz var, sen de bizdensin. Buyur, ne istersin?';
    else if (t === 1) txt = 'Aleykümselam. Hoş geldin, buyur evladım.';
    else txt = 'Aleykümselam… Camiye gelmen güzel. Gönlünü düzeltmenin yolu burada, buyur.';
    if (pr.idx >= 0 && !pr.done[pr.idx]) txt += ' ' + pr.name + ' vakti girdi, cemaatle kılalım mı?';
    return { text: txt, opts: [
      { id: 'imam_pray', label: 'Cemaatle namaz kılmak istiyorum' },
      { id: 'imam_dua', label: 'Hocam, bana dua eder misin?' },
      { id: 'imam_time', label: 'Namaz vakitleri nasıl?' },
      { id: 'bye', label: 'Hoşça kal' }
    ] };
  }
  function dialogueRoot(p, env) {
    if (p.role === 'imam') return imamRoot(p, env);
    var t = tone(env.respect), pr = env.pray, txt;
    if (t === 2) txt = ['Selamün aleyküm, ' + (env.title || 'kardeşim') + '! Mahallede herkes senden hayırla bahsediyor.', 'Aleykümselam! Seni görmek güzel, buyur.'][p.id % 2];
    else if (t === 1) txt = ['Selam, buyur?', 'Merhaba, bir şey mi lazım?'][p.id % 2];
    else txt = ['Hım… Sen miydin? Çok iyi şeyler duymuyorum senden. Ne istiyorsun?', 'Yol ver bakalım, çabuk söyle ne lazım.'][p.id % 2];
    if (pr.idx >= 0 && !pr.done[pr.idx] && t >= 1 && p.id % 3 === 0) txt += ' (' + pr.name + ' vakti girdi, camiye uğradın mı?)';
    return { text: txt, opts: [
      { id: 'chat', label: 'Nasılsın, ne var ne yok?' },
      { id: 'mosque', label: 'Cami nerede?' },
      { id: 'job', label: 'Kurye işi var mı?' },
      { id: 'time', label: 'Namaz vakti ne zaman?' },
      { id: 'give', label: 'Bir şeyler ver (₺20)' },
      { id: 'bye', label: 'Hoşça kal' }
    ] };
  }
  function dialogueNode(id, p, env) {
    var t = tone(env.respect), back = [{ id: 'root', label: 'Başka bir şey…' }, { id: 'bye', label: 'Hoşça kal' }];
    switch (id) {
      case 'root': return dialogueRoot(p, env);
      case 'imam_pray': env.act('jamaat'); return { text: 'Buyur, safa geç evladım; birlikte kılalım.', opts: [{ id: 'bye', label: 'Hadi bakalım' }] };
      case 'imam_dua': {
        if (env.minute - p.gave < 180 && p.gave > -1e8) return { text: 'Az önce dua ettik evladım. Allah kabul etsin, sen işine bak.', opts: [{ id: 'root', label: 'Başka bir şey…' }, { id: 'bye', label: 'Hoşça kal' }] };
        p.gave = env.minute; env.act('dua');
        return { text: 'Allah razı olsun, yolun açık, kazancın bereketli olsun. Âmin.', opts: [{ id: 'root', label: 'Başka bir şey…' }, { id: 'bye', label: 'Hoşça kal' }] };
      }
      case 'imam_time': {
        var pr2 = env.pray, s2 = 'Saat şu an ' + hhmm(env.minute) + '. ';
        if (pr2.idx >= 0) s2 += pr2.name + ' vakti' + (pr2.done[pr2.idx] ? ' — kılmışsın, maşallah.' : ' — henüz kılmadın evladım.');
        else s2 += 'Şu an vakit arası. Sıradaki: ' + pr2.nextName + ' (' + hhmm(pr2.nextAt) + ').';
        return { text: s2, opts: [{ id: 'root', label: 'Başka bir şey…' }, { id: 'bye', label: 'Hoşça kal' }] };
      }
      case 'chat': {
        var line = CHAT[(p.id * 3 + (p.chat++)) % CHAT.length];
        if (t === 0) line = 'İdare ediyoruz… ' + line.split('…')[0];
        return { text: line + ' (' + p.name + ', ' + p.role + ')', opts: back };
      }
      case 'mosque': {
        env.act('waypoint', 'mosque');
        return { text: env.mosqueText() + ' Haritana işaret koydum.', opts: back };
      }
      case 'time': {
        var pr = env.pray, s = 'Saat şu an ' + hhmm(env.minute) + '. ';
        if (pr.idx >= 0) s += pr.name + ' vakti' + (pr.done[pr.idx] ? ' — kılmışsın, maşallah.' : ' — henüz kılmadın, geç kalma.');
        else s += 'Şu an vakit arası. Sıradaki: ' + pr.nextName + ' (' + hhmm(pr.nextAt) + ').';
        if (t === 2) s += ' Hayırlı olsun, böyle devam!';
        return { text: s, opts: back };
      }
      case 'job': {
        if (!env.jobOff) return { text: 'Zaten bir paketin var, önce onu teslim et.', opts: back };
        if (env.respect < 25) return { text: 'Sana paket mi emanet edeceğim? Önce adını düzelt, namazını kıl, sonra gel.', opts: back };
        return { text: (t === 2 ? 'Sana güvenirim. ' : '') + 'Şu paketi karşı mahalleye ulaştırırsan hakkını veririm' + (t === 2 ? ' (saygınlığın yüksek olduğu için fazladan).' : '.') , opts: [{ id: 'job_yes', label: 'Kabul et' }, { id: 'root', label: 'Vazgeç' }] };
      }
      case 'job_yes': env.act('job', p); return { text: 'Sağ ol, paket sende. Haritada teslim noktası var, kolay gelsin!', opts: [{ id: 'bye', label: 'Hadi bakalım' }] };
      case 'give': {
        if (env.money < 20) return { text: 'Cebinde yeterli para yok ki, boş ver.', opts: back };
        if (env.minute - p.gave < 240 && p.gave > -1e8) return { text: 'Allah razı olsun, daha önce de vermiştin, yeter artık.', opts: back };
        p.gave = env.minute; env.act('give', 20);
        return { text: 'Allah razı olsun! Hayırlı kazançlar.', opts: back };
      }
      default: return null;
    }
  }

  window.Life = { PRAYERS: PRAYERS, prayerIndex: prayerIndex, nextPrayer: nextPrayer, hhmm: hhmm, prayerPose: prayerPose, PRAYER_SEQ: PRAYER_SEQ, PRAYER_TOTAL: PRAYER_TOTAL, POSE: POSE,
    prepEdges: prepEdges, edgeAt: edgeAt, Traffic: Traffic, Peds: Peds, dialogue: dialogueNode, tone: tone };
})();
