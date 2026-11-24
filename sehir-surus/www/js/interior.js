/* Cami iç mekânı: kodla üretilmiş ibadet salonu (halı, mihrap, minber, kubbe, pencereler, avizeler),
 * imam ve cemaat (namaz hareketlerini oyuncuyla birlikte yapar). Yerel koordinat: x doğu, z güney, kıble kuzeyde (-z).
 * Salon: x ∈ [-11, 11], z ∈ [-13.5, 13.5]. Grup (ox, 0, oz) noktasına yerleştirilir; çarpışma API'si mutlak koordinatla çalışır. */
(function () {
  'use strict';
  var T = window.THREE;
  var HX = 11, HZ = 13.5;
  var clamp = function (x, a, b) { return x < a ? a : (x > b ? b : x); };

  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, rx, ry) {
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = 4;
    if (T.sRGBEncoding) t.encoding = T.sRGBEncoding; return t;
  }
  function speckle(g, w, h, n, a) {
    for (var i = 0; i < n; i++) { var v = Math.random() < 0.5 ? 0 : 255; g.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (Math.random() * a) + ')'; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  }
  /* halı: 1.1 m × 1.8 m'lik seccade hücresi; üst = kuzey (kıble) */
  function carpetTexture() {
    var c = cv(110, 180), g = c.getContext('2d');
    g.fillStyle = '#1c5b43'; g.fillRect(0, 0, 110, 180);
    g.strokeStyle = '#8a1c2e'; g.lineWidth = 10; g.strokeRect(5, 5, 100, 170);
    g.strokeStyle = '#d9b86a'; g.lineWidth = 2; g.strokeRect(13, 13, 84, 154);
    g.fillStyle = '#2b7556'; g.beginPath(); g.moveTo(26, 150); g.lineTo(26, 88); g.quadraticCurveTo(55, 18, 84, 88); g.lineTo(84, 150); g.closePath(); g.fill();
    g.strokeStyle = '#d9b86a'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#d9b86a'; g.beginPath(); g.arc(55, 66, 5, 0, 6.3); g.fill();
    speckle(g, 110, 180, 500, 0.12);
    return tex(c, HX * 2 / 1.1, HZ * 2 / 1.8);
  }
  function wallTexture(rx) {      // 4 m × 15 m (64 px/m): alt 4 m çini panel, üstü sıva
    var c = cv(256, 960), g = c.getContext('2d');
    g.fillStyle = '#e8e0cc'; g.fillRect(0, 0, 256, 960); speckle(g, 256, 960, 2500, 0.08);
    g.fillStyle = '#d6b45c'; g.fillRect(0, 698, 256, 6); g.fillRect(0, 690, 256, 2);
    for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) {
      var X = x * 64, Y = 704 + y * 64;
      g.fillStyle = '#eef3f4'; g.fillRect(X + 1, Y + 1, 62, 62);
      g.strokeStyle = '#1f5f9a'; g.lineWidth = 2; g.strokeRect(X + 5, Y + 5, 54, 54);
      g.fillStyle = '#1f9aa8'; g.beginPath(); g.arc(X + 32, Y + 32, 13, 0, 6.3); g.fill();
      g.fillStyle = '#c0392b'; for (var k = 0; k < 4; k++) { g.beginPath(); g.arc(X + 32 + Math.cos(k * 1.5708) * 18, Y + 32 + Math.sin(k * 1.5708) * 18, 4.5, 0, 6.3); g.fill(); }
      g.fillStyle = '#1f5f9a'; g.beginPath(); g.arc(X + 32, Y + 32, 5, 0, 6.3); g.fill();
    }
    return tex(c, rx, 1);
  }
  function domeTexture() {
    var c = cv(1024, 512), g = c.getContext('2d'), i;
    for (i = 0; i < 24; i++) { g.fillStyle = i % 2 ? '#17406e' : '#1f5a93'; g.fillRect(i * 1024 / 24, 0, 1024 / 24 + 1, 512); }
    var gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, 'rgba(10,20,50,.55)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(255,230,160,.18)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#d8b45a'; [70, 150, 240, 340, 450].forEach(function (y) { g.fillRect(0, y, 1024, 5); });
    for (i = 0; i < 48; i++) { g.beginPath(); g.arc(i * 1024 / 48 + 10, 395, 14, Math.PI, 0); g.lineWidth = 3; g.strokeStyle = '#d8b45a'; g.stroke(); }
    g.fillStyle = '#d8b45a'; for (i = 0; i < 96; i++) g.fillRect(i * 1024 / 96, 258, 3, 24);
    speckle(g, 1024, 512, 4000, 0.07);
    var t = tex(c, 1, 1); t.wrapS = T.RepeatWrapping; return t;
  }
  function woodTexture() {
    var c = cv(128, 128), g = c.getContext('2d'); g.fillStyle = '#6e4423'; g.fillRect(0, 0, 128, 128);
    for (var i = 0; i < 60; i++) { g.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '40,22,8' : '150,100,55') + ',' + (0.1 + Math.random() * 0.15) + ')'; g.fillRect(0, Math.random() * 128, 128, 1 + Math.random() * 2); }
    return tex(c, 1, 1);
  }
  function archShape(w, h) { var s = new T.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return s; }
  function std(c, r, m) { return new T.MeshStandardMaterial({ color: c, roughness: r == null ? 0.9 : r, metalness: m || 0 }); }

  var SHIRTS = [0xe8e4da, 0xf0efe8, 0x2e3a4f, 0x4a4a4a, 0x5d8aa8, 0x8a7a5a, 0x3b5a3b, 0xb8b8b2, 0x6a5a4a, 0x1f2430];
  var PANTS = [0x2a3140, 0x30343c, 0x4a4f5c, 0x5a4a3a, 0x232a38];
  var SKINS = [0xc99a77, 0xe0b090, 0xa87855, 0x8d5b3d, 0xf0c8a8];
  var CAPS = [0xf4f1ea, 0xf4f1ea, 0xe6dfcf, 0x2a2a2e];
  var ROW_Z = [-9, -7.2, -5.4];

  function Pose() {
    var V = function () { return new T.Vector3(0, 0, 0); };
    this.o = { mode: 'ride', hip: V(), feet: [V(), V()], grips: [V(), V()], lean: 0, legPole: [0, 0, -1] };
    this.pp = { hy: 0, hz: 0, lean: 0, f: [[0, 0, 0], [0, 0, 0]], h: [[0, 0, 0], [0, 0, 0]], pole: [0, 0, -1], label: '' };
  }
  Pose.prototype.apply = function (ch, dt, t) {
    var po = window.Life.prayerPose(t, this.pp), o = this.o;
    o.hip.set(0, po.hy, po.hz); o.lean = po.lean; o.legPole = po.pole;
    for (var i = 0; i < 2; i++) { o.feet[i].set(po.f[i][0], po.f[i][1], po.f[i][2]); o.grips[i].set(po.h[i][0], po.h[i][1], po.h[i][2]); }
    ch.update(dt, o);
  };

  function build(o) {
    var ox = o.ox, oz = o.oz, rnd = o.rnd || Math.random, Character = o.Character, quality = o.quality == null ? 1 : o.quality;
    var group = new T.Group(); group.position.set(ox, 0, oz); group.visible = false;
    var boxes = [], i, j;

    // zemin
    var floor = new T.Mesh(new T.PlaneGeometry(HX * 2, HZ * 2), new T.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.95, metalness: 0 }));
    floor.rotation.x = -Math.PI / 2; group.add(floor);

    // duvarlar (iç yüzeyler görünür)
    var WH = 15;
    function wall(w, x, z, ry) {
      var m = new T.Mesh(new T.PlaneGeometry(w, WH), new T.MeshStandardMaterial({ map: wallTexture(w / 4), roughness: 0.92, metalness: 0, side: T.DoubleSide }));
      m.position.set(x, WH / 2, z); m.rotation.y = ry; group.add(m);
    }
    wall(HX * 2, 0, -HZ, 0); wall(HX * 2, 0, HZ, Math.PI); wall(HZ * 2, -HX, 0, Math.PI / 2); wall(HZ * 2, HX, 0, -Math.PI / 2);

    // kubbe (iç yüz)
    var dome = new T.Mesh(new T.SphereGeometry(18, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ map: domeTexture(), roughness: 0.85, metalness: 0, side: T.BackSide }));
    group.add(dome);

    // sütun payandaları (pilaster) + pencereler
    var pil = std(0xd9d0b8, 0.85), gold = std(0xd6b45c, 0.35, 0.6);
    [-9, -4.5, 0, 4.5, 9].forEach(function (z) {
      [-1, 1].forEach(function (s) {
        var p = new T.Mesh(new T.BoxGeometry(0.7, 10, 1.0), pil); p.position.set(s * (HX - 0.35), 5, z); group.add(p);
        var cap = new T.Mesh(new T.BoxGeometry(0.85, 0.35, 1.15), gold); cap.position.set(s * (HX - 0.4), 9.9, z); group.add(cap);
      });
    });
    var glass = new T.MeshBasicMaterial({ color: 0xffe3a8, side: T.DoubleSide, fog: false });
    var frame = new T.MeshBasicMaterial({ color: 0x2a5b8a, side: T.DoubleSide });
    [-6.75, -2.25, 2.25, 6.75].forEach(function (z) {
      [-1, 1].forEach(function (s) {
        var fo = new T.Mesh(new T.ShapeGeometry(archShape(2.1, 4.6)), frame); fo.position.set(s * (HX - 0.04), 3.6, z); fo.rotation.y = -s * Math.PI / 2; group.add(fo);
        var gl = new T.Mesh(new T.ShapeGeometry(archShape(1.7, 4.2)), glass); gl.position.set(s * (HX - 0.06), 3.8, z); gl.rotation.y = -s * Math.PI / 2; group.add(gl);
      });
    });

    // mihrap (kuzey duvar)
    var outer = new T.Mesh(new T.ShapeGeometry(archShape(4.4, 6.8)), gold); outer.position.set(0, 0, -HZ + 0.03); group.add(outer);
    var niche = new T.Mesh(new T.ShapeGeometry(archShape(3.6, 6.0)), new T.MeshStandardMaterial({ color: 0x0f4a46, roughness: 0.7, metalness: 0.1, emissive: 0x06201f }));
    niche.position.set(0, 0, -HZ + 0.06); group.add(niche);
    var hood = new T.Mesh(new T.ShapeGeometry(archShape(2.6, 4.6)), new T.MeshStandardMaterial({ color: 0x15605a, roughness: 0.6, metalness: 0.1, emissive: 0x082a28 }));
    hood.position.set(0, 0, -HZ + 0.09); group.add(hood);
    [-1, 1].forEach(function (s) { var col = new T.Mesh(new T.CylinderGeometry(0.18, 0.2, 5.4, 10), gold); col.position.set(s * 2.35, 2.7, -HZ + 0.4); group.add(col); });
    [-3.4, 3.4].forEach(function (x) {   // mihrabın yanındaki pencereler
      var gl = new T.Mesh(new T.ShapeGeometry(archShape(1.6, 4.4)), glass); gl.position.set(x * 1.45, 3.6, -HZ + 0.05); group.add(gl);
    });

    // minber (mihrabın sağında)
    var wood = new T.MeshStandardMaterial({ map: woodTexture(), roughness: 0.75, metalness: 0 });
    for (i = 0; i < 6; i++) {
      var h = 0.5 * (i + 1), st = new T.Mesh(new T.BoxGeometry(1.3, h, 0.8), wood); st.position.set(5.4, h / 2, -8.8 - 0.8 * i); group.add(st);
      [-1, 1].forEach(function (s) { var sd = new T.Mesh(new T.BoxGeometry(0.1, h + 0.7, 0.8), wood); sd.position.set(5.4 + s * 0.7, (h + 0.7) / 2, -8.8 - 0.8 * i); group.add(sd); });
    }
    var plat = new T.Mesh(new T.BoxGeometry(1.5, 0.2, 1.4), wood); plat.position.set(5.4, 3.0, -13.0); group.add(plat);
    [[-0.65, -12.4], [0.65, -12.4], [-0.65, -13.35], [0.65, -13.35]].forEach(function (p) { var po = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 2.4, 6), wood); po.position.set(5.4 + p[0], 4.3, p[1]); group.add(po); });
    var can = new T.Mesh(new T.ConeGeometry(1.2, 1.6, 4), wood); can.position.set(5.4, 6.2, -12.9); can.rotation.y = Math.PI / 4; group.add(can);
    boxes.push({ cx: 5.4, cz: -11.0, hx: 0.8, hz: 2.8 });

    // avizeler + ışıklar
    var bulb = new T.MeshBasicMaterial({ color: 0xffdca0, fog: false }), chain = std(0x333338, 0.6, 0.5);
    [[0, -6], [0, 2.5], [0, 10]].forEach(function (p) {
      var ring = new T.Mesh(new T.TorusGeometry(1.1, 0.05, 6, 28), gold); ring.rotation.x = Math.PI / 2; ring.position.set(p[0], 6.6, p[1]); group.add(ring);
      for (var k = 0; k < 10; k++) { var b = new T.Mesh(new T.SphereGeometry(0.13, 8, 6), bulb); b.position.set(p[0] + Math.cos(k * 0.6283) * 1.1, 6.6, p[1] + Math.sin(k * 0.6283) * 1.1); group.add(b); }
      var cl = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 9, 4), chain); cl.position.set(p[0], 11.1, p[1]); group.add(cl);
    });
    var L1 = new T.PointLight(0xffe0b0, 1.25, 55, 1); L1.position.set(0, 6.2, -5); group.add(L1);
    var L2 = new T.PointLight(0xffe0b0, 1.0, 55, 1); L2.position.set(0, 6.2, 7); group.add(L2);

    // giriş kapısı (güney duvar, içeriden görünüm) + zemin işareti
    var doorF = new T.Mesh(new T.ShapeGeometry(archShape(3.8, 5.0)), gold); doorF.position.set(0, 0, HZ - 0.03); doorF.rotation.y = Math.PI; group.add(doorF);
    var doorP = new T.Mesh(new T.ShapeGeometry(archShape(3.3, 4.7)), wood); doorP.position.set(0, 0, HZ - 0.05); doorP.rotation.y = Math.PI; group.add(doorP);
    var seam = new T.Mesh(new T.BoxGeometry(0.06, 3.4, 0.04), gold); seam.position.set(0, 1.7, HZ - 0.08); group.add(seam);
    var exitRing = new T.Mesh(new T.RingGeometry(0.9, 1.05, 28), new T.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false }));
    exitRing.rotation.x = -Math.PI / 2; exitRing.position.set(0, 0.03, HZ - 1.2); group.add(exitRing);
    var slot = { x: 0.55, z: ROW_Z[2] };
    var slotRing = new T.Mesh(new T.RingGeometry(0.5, 0.62, 28), new T.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, opacity: 0.7, side: T.DoubleSide, depthWrite: false }));
    slotRing.rotation.x = -Math.PI / 2; slotRing.position.set(slot.x, 0.04, slot.z); group.add(slotRing);

    // imam + cemaat
    var people = [], poses = [];
    function person(x, z, d, lag) {
      var ch = new Character();
      ch.mats.skin.color.set(SKINS[Math.floor(rnd() * SKINS.length)]);
      ch.mats.shirt.color.set(d.robe != null ? d.robe : SHIRTS[Math.floor(rnd() * SHIRTS.length)]); ch.mats.pants.color.set(d.robe != null ? d.robe : PANTS[Math.floor(rnd() * PANTS.length)]);
      ch.mats.hair.color.set(d.hair != null ? d.hair : 0x1b1612); ch.mats.shoe.color.set(0x1a1a1c);
      ch.dress(d); ch.root.position.set(x, 0, z); group.add(ch.root);
      var p = new Pose(); poses.push(p); people.push({ ch: ch, pose: p, lag: lag, x: x, z: z });
      boxes.push({ cx: x, cz: z, hx: 0.4, hz: 0.4 });
      return people[people.length - 1];
    }
    var imam = person(0, -12.4, { robe: 0xeee7d4, turban: 0xf6f3ea, beard: 0x3a3632, hair: 0x2a2622 }, 0);
    var rowsUsed = quality === 0 ? 2 : 3, xs = [-3.85, -2.75, -1.65, -0.55, 0.55, 1.65, 2.75, 3.85];
    for (i = 3 - rowsUsed; i < 3; i++) for (j = 0; j < xs.length; j++) {
      if (i === 2 && xs[j] === slot.x) continue;
      var r = rnd(), d = { cap: r < 0.6 ? CAPS[Math.floor(rnd() * CAPS.length)] : null, beard: rnd() < 0.35 ? 0x2c2824 : null, hair: [0x1b1612, 0x2a2118, 0x4a3a2a, 0x6e6a66][Math.floor(rnd() * 4)] };
      if (rnd() < 0.12) d.robe = 0xe9e4d6;
      person(xs[j] + (rnd() - 0.5) * 0.12, ROW_Z[i] + (rnd() - 0.5) * 0.12, d, 0.15 + rnd() * 0.45);
    }
    // pose t < 0: bekleme duruşu (eller bağlı)
    function update(dt, t, tNow) {
      for (var k = 0; k < people.length; k++) {
        var P = people[k], tt = t < 0 ? 0.1 : Math.max(0, t - P.lag);
        P.pose.apply(P.ch, dt, tt);
      }
      slotRing.material.opacity = 0.45 + 0.3 * Math.sin(tNow * 3); exitRing.material.opacity = 0.35 + 0.25 * Math.sin(tNow * 2);
    }

    /* çarpışma (mutlak koordinat) */
    function push(x, z, r, out) {
      var any = false, px = 0, pz = 0;
      for (var k = 0; k < boxes.length; k++) {
        var b = boxes[k], dx = x + px - ox - b.cx, dz = z + pz - oz - b.cz, cu = clamp(dx, -b.hx, b.hx), cv2 = clamp(dz, -b.hz, b.hz), du = dx - cu, dv = dz - cv2, d2 = du * du + dv * dv;
        if (d2 >= r * r) continue;
        any = true;
        if (d2 > 1e-8) { var dd = Math.sqrt(d2), pen = r - dd; px += du / dd * pen; pz += dv / dd * pen; }
        else { var pu = b.hx - Math.abs(dx), pv = b.hz - Math.abs(dz); if (pu < pv) px += (dx >= 0 ? 1 : -1) * (pu + r); else pz += (dz >= 0 ? 1 : -1) * (pv + r); }
      }
      out.x = px; out.z = pz; return any;
    }
    function bounds(p) { p.x = clamp(p.x, ox - (HX - 0.9), ox + (HX - 0.9)); p.z = clamp(p.z, oz - (HZ - 0.6), oz + (HZ - 0.5)); }
    return {
      group: group, ox: ox, oz: oz, HX: HX, HZ: HZ, update: update, push: push, bounds: bounds, imam: imam.ch, imamPos: { x: ox, z: oz - 12.4 },
      spawn: { x: ox, z: oz + 10.8, yaw: 0 }, exit: { x: ox, z: oz + HZ - 1.2 }, slot: { x: ox + slot.x, z: oz + slot.z }, count: people.length, boxes: boxes,
      faceImam: function (yaw) { imam.ch.root.rotation.y = yaw; }
    };
  }
  window.Interior = { build: build, HX: HX, HZ: HZ };
})();
