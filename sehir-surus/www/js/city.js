/* Şehir dış dünyası: otoban halkası, bağlantı yolları, çim zemin, ağaçlar.
 * Koordinatlar: x doğu, z güney (üstten bakışta aşağı), ileri = (-sin yaw, -cos yaw). */
(function () {
  'use strict';
  var T = window.THREE;

  /* ---- sabitler ---- */
  var RING = { A: 560, B: 330, R: 170, hw: 15.1, median: 3.0, lane: 3.7, lanes: 3 };
  var CONN = [   // [x0, z0, x1, z1, genişlik]  şehir bölgesinden halkaya
    [-70, -114, -70, -316, 12], [36, 113, 36, 316, 12], [187, -0.5, 546, -0.5, 12], [-277, 17, -546, 17, 12]
  ];

  function rng(seed) { var a = seed >>> 0; return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* ---- halka merkez çizgisi (saat yönünün tersi, doğu kenarında kuzeye gider; sağ = dış) ---- */
  function ringPoints(step) {
    var A = RING.A, B = RING.B, R = RING.R, pts = [], i, n, a;
    function line(x0, z0, x1, z1) { var L = Math.hypot(x1 - x0, z1 - z0); n = Math.max(1, Math.round(L / step)); for (i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]); }
    function arc(cx, cz, a0, a1) { var L = Math.abs(a1 - a0) * R; n = Math.max(4, Math.round(L / step)); for (i = 0; i < n; i++) { a = a0 + (a1 - a0) * i / n; pts.push([cx + R * Math.cos(a), cz + R * Math.sin(a)]); } }
    line(A, B - R, A, -(B - R));
    arc(A - R, -(B - R), 0, -Math.PI / 2);
    line(A - R, -B, -(A - R), -B);
    arc(-(A - R), -(B - R), -Math.PI / 2, -Math.PI);
    line(-A, -(B - R), -A, B - R);
    arc(-(A - R), B - R, Math.PI, Math.PI / 2);
    line(-(A - R), B, A - R, B);
    arc(A - R, B - R, Math.PI / 2, 0);
    var out = [], N = pts.length, s = 0;
    for (i = 0; i < N; i++) {
      var p = pts[i], q = pts[(i + 1) % N], pr = pts[(i + N - 1) % N], tx = q[0] - pr[0], tz = q[1] - pr[1], l = Math.hypot(tx, tz) || 1;
      tx /= l; tz /= l;
      out.push({ x: p[0], z: p[1], tx: tx, tz: tz, rx: -tz, rz: tx, s: s });   // r = sağ (dış)
      s += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    out.total = s;
    return out;
  }
  /* halkaya en yakın uzaklık (merkez çizgisine, yaklaşık analitik) */
  function ringDist(x, z) {
    var A = RING.A, B = RING.B, R = RING.R, ax = Math.abs(x), az = Math.abs(z), cx = A - R, cz = B - R;
    var dx = ax - cx, dz = az - cz;
    if (dx > 0 && dz > 0) return Math.abs(Math.hypot(dx, dz) - R);
    return Math.min(Math.abs(ax - A), Math.abs(az - B));
  }

  /* ---- dokular ---- */
  function noiseFill(g, w, h, base, amp, n) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (var i = 0; i < n; i++) { var v = (Math.random() - 0.5) * amp; g.fillStyle = 'rgba(' + (v > 0 ? '255,255,255' : '0,0,0') + ',' + Math.abs(v) / 255 + ')'; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  }
  function highwayTexture() {
    var W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
    noiseFill(g, W, H, '#3a3c40', 60, 9000);
    var tw = RING.hw * 2, ppm = W / tw;
    function X(m) { return (m + RING.hw) * ppm; }                     // m: merkezden yanal mesafe
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, X(-RING.hw + 2.5), H); g.fillRect(X(RING.hw - 2.5), 0, X(RING.hw) - X(RING.hw - 2.5), H);   // banketler
    var m0 = RING.median / 2, L = RING.lane;
    g.fillStyle = '#e6c94a'; g.fillRect(X(-m0 - 0.45), 0, 0.2 * ppm, H); g.fillRect(X(m0 + 0.25), 0, 0.2 * ppm, H);
    g.fillStyle = '#e8e8e4';
    g.fillRect(X(-(m0 + L * 3) - 0.1), 0, 0.22 * ppm, H); g.fillRect(X(m0 + L * 3 - 0.1), 0, 0.22 * ppm, H);
    // kesikli şerit çizgileri: periyot 12 m = tüm doku
    var dash = 3 / 12 * H;
    for (var k = 1; k <= 2; k++) for (var side = -1; side <= 1; side += 2) g.fillRect(X(side * (m0 + L * k) - 0.1), 0, 0.2 * ppm, dash);
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (T.sRGBEncoding) t.encoding = T.sRGBEncoding; return t;
  }
  function roadTexture() {
    var W = 256, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d');
    noiseFill(g, W, H, '#3d3f43', 55, 5000);
    g.fillStyle = '#e8e8e4'; g.fillRect(14, 0, 5, H); g.fillRect(W - 19, 0, 5, H);
    g.fillStyle = '#e6c94a'; g.fillRect(W / 2 - 2, 0, 4, H * 0.5);
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (T.sRGBEncoding) t.encoding = T.sRGBEncoding; return t;
  }
  function concreteTexture() {
    var W = 256, c = document.createElement('canvas'); c.width = c.height = W; var g = c.getContext('2d');
    noiseFill(g, W, W, '#8d8e8c', 38, 7000);
    for (var i = 0; i < 30; i++) { var v = 120 + Math.random() * 40; g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v - 2) + ',0.14)'; g.beginPath(); g.arc(Math.random() * W, Math.random() * W, 8 + Math.random() * 30, 0, 6.3); g.fill(); }
    for (i = 0; i < 14; i++) { g.fillStyle = 'rgba(60,58,55,0.10)'; g.beginPath(); g.arc(Math.random() * W, Math.random() * W, 3 + Math.random() * 9, 0, 6.3); g.fill(); }
    g.fillStyle = 'rgba(40,40,40,0.55)'; g.fillRect(0, 0, W, 2); g.fillRect(0, 0, 2, W); g.fillRect(0, W / 2, W, 1.5); g.fillRect(W / 2, 0, 1.5, W);
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (T.sRGBEncoding) t.encoding = T.sRGBEncoding; return t;
  }
  function grassTexture() {
    var W = 256, c = document.createElement('canvas'); c.width = c.height = W; var g = c.getContext('2d');
    noiseFill(g, W, W, '#5f7a3a', 50, 5000);
    for (var i = 0; i < 40; i++) { g.fillStyle = 'rgba(' + (60 + Math.random() * 40) + ',' + (95 + Math.random() * 40) + ',45,0.18)'; g.beginPath(); g.arc(Math.random() * W, Math.random() * W, 10 + Math.random() * 26, 0, 6.3); g.fill(); }
    for (i = 0; i < 25; i++) { g.fillStyle = 'rgba(120,100,60,0.12)'; g.beginPath(); g.arc(Math.random() * W, Math.random() * W, 4 + Math.random() * 12, 0, 6.3); g.fill(); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (T.sRGBEncoding) t.encoding = T.sRGBEncoding; return t;
  }

  /* ---- şerit (yol) geometrisi: noktalar [{x,z,tx,tz,rx,rz}] boyunca [-hw, hw] ---- */
  function strip(pts, hw, closed, vper, y) {
    var n = pts.length, pos = [], uv = [], idx = [], i, p, v = 0, prev = null, m = closed ? n + 1 : n;
    for (i = 0; i < m; i++) {
      p = pts[i % n];
      if (prev) v += Math.hypot(p.x - prev.x, p.z - prev.z);
      if (closed && i === n) v = pts.total;
      prev = p;
      pos.push(p.x - p.rx * hw, y, p.z - p.rz * hw, p.x + p.rx * hw, y, p.z + p.rz * hw);
      uv.push(0, v / vper, 1, v / vper);
      if (i > 0) { var a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    var nn = []; for (i = 0; i < pos.length / 3; i++) nn.push(0, 1, 0); g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3));
    g.setIndex(idx); return g;
  }
  /* profil [[yanal, yükseklik], ...] boyunca uzatma (bariyer) */
  function extrude(pts, profile, closed, offset) {
    var n = pts.length, pos = [], idx = [], i, k, m = closed ? n + 1 : n, P = profile.length;
    for (i = 0; i < m; i++) {
      var p = pts[i % n];
      for (k = 0; k < P; k++) { var l = profile[k][0] + (offset || 0); pos.push(p.x + p.rx * l, profile[k][1], p.z + p.rz * l); }
      if (i > 0) for (k = 0; k < P - 1; k++) { var a = (i - 1) * P + k, b = i * P + k; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }

  /* ---- ana kurucu ---- */
  function build(scene, opts) {
    opts = opts || {};
    var step = 4, pts = ringPoints(step), boxes = [], i, k;
    var res = { ring: pts, RING: RING, CONN: CONN, boxes: boxes, ringDist: ringDist, group: new T.Group(), rects: [] };
    var grp = res.group; scene.add(grp);

    // zemin (beton)
    var gt = concreteTexture(); gt.repeat.set(3600 / 12, 2600 / 12);
    var ground = new T.Mesh(new T.PlaneGeometry(3600, 2600), new T.MeshLambertMaterial({ map: gt, color: 0xffffff }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06; grp.add(ground); res.ground = ground;

    // otoban
    var ht = highwayTexture();
    var hm = new T.MeshStandardMaterial({ map: ht, roughness: 0.92, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    var hg = strip(pts, RING.hw, true, 12, 0.03); var hmesh = new T.Mesh(hg, hm); grp.add(hmesh);
    // bariyer (orta)
    var jersey = [[-0.45, 0], [-0.45, 0.32], [-0.2, 0.8], [0.2, 0.8], [0.45, 0.32], [0.45, 0], [-0.45, 0]];
    var bm = new T.MeshStandardMaterial({ color: 0xb8b8b2, roughness: 0.9, side: T.DoubleSide });
    grp.add(new T.Mesh(extrude(pts, jersey, true, 0), bm));
    // dış korkuluk (görsel, yalnızca bağlantı yolu olmayan yerlerde değil — tüm halka; bağlantılar için boşluk bırakılır)
    var gapAt = function (p) { for (var c = 0; c < CONN.length; c++) { if (Math.hypot(p.x - CONN[c][2], p.z - CONN[c][3]) < 22) return true; } return false; };
    var rail = [[0, 0.45], [0.05, 0.45], [0.05, 0.85], [0, 0.85], [0, 0.45]];
    var edgeOff = RING.hw - 0.6, railPts = [];
    // korkuluk parçaları: bağlantı noktalarında kesilir
    var segs = [], cur = [];
    for (i = 0; i < pts.length; i++) { if (gapAt(pts[i])) { if (cur.length > 1) segs.push(cur); cur = []; } else cur.push(pts[i]); }
    if (cur.length > 1) segs.push(cur);
    var rm = new T.MeshStandardMaterial({ color: 0xc9ccd1, roughness: 0.4, metalness: 0.7, side: T.DoubleSide });
    segs.forEach(function (sg) {
      [-1, 1].forEach(function (side) { grp.add(new T.Mesh(extrude(sg, rail, false, side * edgeOff), rm)); });
    });
    // bariyer çarpışma kutuları (orta + korkuluklar) ~8 m'lik parçalar
    function addSeg(a, b, off, hwid, kind) {
      var cx = (a.x + b.x) / 2 + a.rx * off, cz = (a.z + b.z) / 2 + a.rz * off, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
      boxes.push([+cx.toFixed(2), +cz.toFixed(2), +(L / 2 + 0.3).toFixed(2), hwid, +Math.atan2(dz, dx).toFixed(4), kind]);
    }
    for (i = 0; i < pts.length; i += 2) { addSeg(pts[i], pts[(i + 2) % pts.length], 0, 0.45, 1); }
    segs.forEach(function (sg) { for (var j = 0; j < sg.length - 2; j += 2) { addSeg(sg[j], sg[j + 2], -edgeOff, 0.12, 1); addSeg(sg[j], sg[j + 2], edgeOff, 0.12, 1); } });

    // bağlantı yolları
    var rt = roadTexture(), rmat = new T.MeshStandardMaterial({ map: rt, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    CONN.forEach(function (c) {
      var L = Math.hypot(c[2] - c[0], c[3] - c[1]), n = Math.max(2, Math.round(L / 8)), tx = (c[2] - c[0]) / L, tz = (c[3] - c[1]) / L, p = [];
      for (i = 0; i <= n; i++) p.push({ x: c[0] + (c[2] - c[0]) * i / n, z: c[1] + (c[3] - c[1]) * i / n, tx: tx, tz: tz, rx: -tz, rz: tx });
      p.total = L; var g = strip(p, c[4] / 2, false, 12, 0.025); grp.add(new T.Mesh(g, rmat));
    });

    // aydınlatma direkleri (orta bariyer üzerinde, 48 m arayla) — tek InstancedMesh
    var poleG = new T.CylinderGeometry(0.12, 0.16, 9, 6); poleG.translate(0, 4.5, 0);
    var armG = new T.BoxGeometry(5.6, 0.14, 0.14); armG.translate(0, 9.0, 0);
    var lampG = new T.BoxGeometry(0.9, 0.12, 0.35); lampG.translate(-2.5, 8.9, 0); var lampG2 = lampG.clone(); lampG2.translate(5, 0, 0);
    var pm = new T.MeshStandardMaterial({ color: 0x8b9096, roughness: 0.5, metalness: 0.6 });
    var lm = new T.MeshBasicMaterial({ color: 0xfff1c9 });
    var nPole = Math.floor(pts.total / 48), im = new T.InstancedMesh(poleG, pm, nPole), ia = new T.InstancedMesh(armG, pm, nPole), il = new T.InstancedMesh(lampG, lm, nPole), il2 = new T.InstancedMesh(lampG2, lm, nPole);
    var mat4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), pv = new T.Vector3(), sc = new T.Vector3(1, 1, 1);
    for (i = 0; i < nPole; i++) {
      var tgt = i * 48, j = Math.min(pts.length - 1, Math.round(tgt / step)), pp = pts[j];
      q.setFromAxisAngle(up, Math.atan2(-pp.rz, pp.rx));   // kol, yola dik
      pv.set(pp.x, 0.0, pp.z); mat4.compose(pv, q, sc);
      im.setMatrixAt(i, mat4); ia.setMatrixAt(i, mat4); il.setMatrixAt(i, mat4); il2.setMatrixAt(i, mat4);
    }
    [im, ia, il, il2].forEach(function (m) { m.instanceMatrix.needsUpdate = true; grp.add(m); });
    for (i = 0; i < nPole; i++) { var j2 = Math.min(pts.length - 1, Math.round(i * 48 / step)), pq = pts[j2]; boxes.push([+pq.x.toFixed(2), +pq.z.toFixed(2), 0.3, 0.3, 0, 1]); }
    return res;
  }

  /* ---- ağaçlar: engel (rects: [cx, cz, hx, hz]) ve yol uzaklıklarına göre ---- */
  function addTrees(scene, city, rects, count, seed, extra) {
    var rnd = rng(seed || 7), list = (extra || []).slice(), tries = 0, boxes = [], want = list.length + count;
    var HX = RING.A + 140, HZ = RING.B + 120;
    function bad(x, z) {
      if (Math.abs(x) < 300 && Math.abs(z) < 135) return true;                       // şehir bölgesi
      if (city.ringDist(x, z) < 26) return true;
      for (var c = 0; c < CONN.length; c++) {
        var C = CONN[c], dx = C[2] - C[0], dz = C[3] - C[1], L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - C[0]) * dx + (z - C[1]) * dz) / L2));
        if (Math.hypot(x - (C[0] + dx * t), z - (C[1] + dz * t)) < 14) return true;
      }
      for (var r = 0; r < rects.length; r++) { var R = rects[r]; if (Math.abs(x - R[0]) < R[2] + 7 && Math.abs(z - R[1]) < R[3] + 7) return true; }
      return false;
    }
    while (list.length < want && tries < count * 20) {
      tries++; var x = (rnd() * 2 - 1) * HX, z = (rnd() * 2 - 1) * HZ;
      if (bad(x, z)) continue;
      list.push([x, z, 0.8 + rnd() * 0.9, rnd()]);
    }
    var trunkG = new T.CylinderGeometry(0.22, 0.32, 2.6, 6); trunkG.translate(0, 1.3, 0);
    var crownG = new T.ConeGeometry(2.1, 6.2, 8); crownG.translate(0, 5.0, 0);
    var crown2 = new T.ConeGeometry(1.5, 4.2, 8); crown2.translate(0, 7.4, 0);
    var tm = new T.InstancedMesh(trunkG, new T.MeshLambertMaterial({ color: 0x5a4330 }), list.length);
    var cm = new T.InstancedMesh(crownG, new T.MeshLambertMaterial({ color: 0xffffff }), list.length);
    var cm2 = new T.InstancedMesh(crown2, new T.MeshLambertMaterial({ color: 0xffffff }), list.length);
    var m4 = new T.Matrix4(), qq = new T.Quaternion(), upv = new T.Vector3(0, 1, 0), pv = new T.Vector3(), sv = new T.Vector3(), col = new T.Color();
    list.forEach(function (t, i) {
      qq.setFromAxisAngle(upv, t[3] * 6.28); pv.set(t[0], 0, t[1]); sv.set(t[2], t[2] * (0.9 + t[3] * 0.3), t[2]); m4.compose(pv, qq, sv);
      tm.setMatrixAt(i, m4); cm.setMatrixAt(i, m4); cm2.setMatrixAt(i, m4);
      col.setHSL(0.27 + (t[3] - 0.5) * 0.08, 0.45, 0.22 + t[3] * 0.1); cm.setColorAt(i, col); cm2.setColorAt(i, col);
      boxes.push([+t[0].toFixed(1), +t[1].toFixed(1), 0.45, 0.45, 0, 1]);
    });
    [tm, cm, cm2].forEach(function (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; scene.add(m); });
    return { boxes: boxes, meshes: [tm, cm, cm2], count: list.length };
  }

  window.City = { RING: RING, CONN: CONN, build: build, addTrees: addTrees, rng: rng, ringDist: ringDist, ringPoints: ringPoints, grassTexture: grassTexture, concreteTexture: concreteTexture };
})();
