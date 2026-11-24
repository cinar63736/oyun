/* Karakter: kodla üretilmiş insan figürü (eklem/IK ile yürüme, koşma, motosiklette oturma).
 * Gerçek bir kişinin taramasını kullanmaz; renkler değiştirilebilir. Koordinat: ileri = -z, sağ = +x, yer = y 0. */
(function () {
  'use strict';
  var T = window.THREE;
  var Y = new T.Vector3(0, 1, 0);
  var _d = new T.Vector3(), _m = new T.Vector3(), _p = new T.Vector3(), _n = new T.Vector3();
  var THIGH = 0.46, SHIN = 0.45, UARM = 0.29, FARM = 0.27;

  /** İki kemikli IK: kalça H, ayak/el A -> eklem (diz/dirsek) K. pole: eklemin bakacağı yön. */
  function ik(H, A, l1, l2, pole, out) {
    _d.subVectors(A, H); var d = _d.length(), max = l1 + l2 - 0.002;
    if (d > max) { _d.multiplyScalar(max / d); d = max; }
    if (d < 0.05) d = 0.05;
    _n.copy(_d).divideScalar(d);
    var a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _m.copy(H).addScaledVector(_n, a);
    _p.copy(pole).addScaledVector(_n, -pole.dot(_n));
    if (_p.lengthSq() < 1e-6) _p.set(0, 0, -1);
    _p.normalize();
    return out.copy(_m).addScaledVector(_p, h);
  }
  function placeSeg(m, a, b) {
    _d.subVectors(b, a); var len = _d.length() || 0.001;
    m.position.copy(a).addScaledVector(_d, 0.5);
    m.quaternion.setFromUnitVectors(Y, _d.divideScalar(len));
    m.scale.y = len / m.userData.h;
  }
  function capsule(r, mat) {
    var g = new T.CapsuleGeometry(r, 1, 3, 8), m = new T.Mesh(g, mat); m.userData.h = 1 + 2 * r; return m;
  }

  function Character() {
    var L = function (c, rough) { return new T.MeshStandardMaterial({ color: c, roughness: rough == null ? 0.85 : rough, metalness: 0.0 }); };
    var mats = {
      skin: L(0xc99a77), hair: L(0x1b1612), shirt: L(0xd9531e), pants: L(0x2a3140), shoe: L(0x1a1a1c), helmet: L(0xf0f0f2, 0.35), visor: L(0x0a0c10, 0.2)
    };
    this.mats = mats;
    var root = this.root = new T.Group();
    this.thigh = [capsule(0.066, mats.pants), capsule(0.066, mats.pants)];
    this.shin = [capsule(0.052, mats.pants), capsule(0.052, mats.pants)];
    this.uarm = [capsule(0.048, mats.shirt), capsule(0.048, mats.shirt)];
    this.farm = [capsule(0.04, mats.skin), capsule(0.04, mats.skin)];
    this.foot = [new T.Mesh(new T.BoxGeometry(0.1, 0.07, 0.27), mats.shoe), new T.Mesh(new T.BoxGeometry(0.1, 0.07, 0.27), mats.shoe)];
    this.hand = [new T.Mesh(new T.SphereGeometry(0.045, 8, 6), mats.skin), new T.Mesh(new T.SphereGeometry(0.045, 8, 6), mats.skin)];
    this.torso = new T.Mesh(new T.CapsuleGeometry(0.15, 0.3, 3, 10), mats.shirt); this.torso.scale.z = 0.68;
    this.pelvis = new T.Mesh(new T.CapsuleGeometry(0.13, 0.08, 3, 8), mats.pants); this.pelvis.scale.z = 0.7; this.pelvis.rotation.z = Math.PI / 2;
    this.neck = new T.Mesh(new T.CylinderGeometry(0.04, 0.045, 0.1, 8), mats.skin);
    this.head = new T.Mesh(new T.SphereGeometry(0.105, 12, 10), mats.skin); this.head.scale.set(0.92, 1.08, 1.0);
    this.hair = new T.Mesh(new T.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.hair); this.hair.scale.set(0.95, 1.05, 1.05);
    this.helmet = new T.Mesh(new T.SphereGeometry(0.135, 14, 10), mats.helmet); this.helmet.scale.set(0.95, 1.0, 1.1); this.helmet.visible = false;
    this.visor = new T.Mesh(new T.BoxGeometry(0.19, 0.06, 0.1), mats.visor); this.visor.visible = false;
    var self = this;
    [].concat(this.thigh, this.shin, this.uarm, this.farm, this.foot, this.hand, [this.torso, this.pelvis, this.neck, this.head, this.hair, this.helmet, this.visor]).forEach(function (m) { root.add(m); });
    this.phase = 0; this.t = 0;
    this.F = [new T.Vector3(), new T.Vector3()]; this.Hd = [new T.Vector3(), new T.Vector3()];
    this.K = new T.Vector3(); this.H = new T.Vector3(); this.A = new T.Vector3(); this.S = new T.Vector3(); this.pole = new T.Vector3();
    this.setHelmet = function (on) { self.helmet.visible = on; self.visor.visible = on; self.hair.visible = !on; };
    this.update(0, { mode: 'walk', speed: 0 });
  }

  function lerp(a, b, t) { return a + (b - a) * t; }

  /** o: {mode:'walk'|'ride', speed, run, hip:Vector3, lean, grips:[L,R], feet:[L,R]} */
  Character.prototype.update = function (dt, o) {
    var H = this.H, A = this.A, S = this.S, K = this.K, pole = this.pole, i, s, hipY, hipZ, lean, bob = 0;
    var sp = o.speed || 0, mode = o.mode, hipsX = [-0.09, 0.09];
    var feet = this.F, hands = this.Hd;
    this.t += dt;
    if (mode === 'ride') {
      hipY = o.hip.y; hipZ = o.hip.z; lean = o.lean == null ? 0.5 : o.lean;
      feet[0].copy(o.feet[0]); feet[1].copy(o.feet[1]); hands[0].copy(o.grips[0]); hands[1].copy(o.grips[1]);
    } else {
      var moving = Math.abs(sp) > 0.05;
      if (moving) this.phase += dt * Math.PI * 2 * Math.abs(sp) / (1.25 + 0.3 * Math.abs(sp));
      var amp = moving ? Math.min(0.55, 0.08 + 0.1 * Math.abs(sp)) : 0, run = Math.min(1, Math.max(0, (Math.abs(sp) - 2) / 3));
      bob = moving ? (0.018 + 0.035 * run) * Math.abs(Math.sin(this.phase)) : Math.sin(this.t * 1.6) * 0.003;
      hipY = 0.935 - bob - run * 0.03; hipZ = 0; lean = 0.03 + 0.05 * Math.abs(sp) * 0.5;
      var dir = sp < 0 ? -1 : 1;
      for (i = 0; i < 2; i++) {
        s = i === 0 ? -1 : 1; var ph = this.phase + (i === 0 ? 0 : Math.PI);
        var f = amp * Math.cos(ph) * dir, lift = moving ? Math.max(0, -Math.sin(ph)) * (0.08 + 0.12 * run) : 0;
        feet[i].set(s * 0.1, 0.075 + lift, -f);
        var fa = -amp * 0.9 * Math.cos(ph) * dir;                       // kol: karşı bacakla
        hands[i].set(s * (0.2 + 0.02), 1.46 - 0.52 + run * 0.1 + 0.02 * Math.abs(fa), -fa * 0.95);
      }
    }
    // gövde
    var cl = Math.cos(lean), sl = Math.sin(lean);
    var tx = function (x, y, out) { return out.set(x, hipY + y * cl, hipZ - y * sl); };
    this.pelvis.position.set(0, hipY, hipZ);
    tx(0, 0.28, _p); this.torso.position.copy(_p); this.torso.rotation.set(-lean, 0, 0);
    tx(0, 0.62, _p); this.neck.position.copy(_p); this.neck.rotation.set(-lean, 0, 0);
    // baş: eğimi bir miktar dengeler
    var hl = lean * 0.45, hc = Math.cos(hl), hs = Math.sin(hl);
    var hx = 0, hy = hipY + 0.62 * cl + 0.12 * hc, hz = hipZ - 0.62 * sl - 0.12 * hs;
    this.head.position.set(hx, hy, hz); this.head.rotation.set(-hl, 0, 0);
    this.hair.position.set(hx, hy + 0.012, hz + 0.012); this.hair.rotation.set(-hl, 0, 0);
    this.helmet.position.set(hx, hy + 0.02, hz + 0.005); this.helmet.rotation.set(-hl, 0, 0);
    this.visor.position.set(hx, hy + 0.01, hz - 0.115); this.visor.rotation.set(-hl, 0, 0);
    // bacaklar
    for (i = 0; i < 2; i++) {
      s = i === 0 ? -1 : 1;
      H.set(hipsX[i], hipY - 0.02, hipZ);
      A.copy(feet[i]);
      if (o.legPole) pole.set(s * o.legPole[0], o.legPole[1], o.legPole[2]); else pole.set(mode === 'ride' ? s * 0.7 : 0, mode === 'ride' ? 0.35 : 0, -1);
      ik(H, A, THIGH, SHIN, pole, K);
      placeSeg(this.thigh[i], H, K); placeSeg(this.shin[i], K, A);
      this.foot[i].position.set(A.x, A.y, A.z - 0.05);
      this.foot[i].rotation.set(mode === 'ride' ? 0.15 : 0, 0, 0);
      // omuz + kol
      tx(s * 0.2, 0.5, S);
      pole.set(s * 0.6, -0.2, 1);
      ik(S, hands[i], UARM, FARM, pole, K);
      placeSeg(this.uarm[i], S, K); placeSeg(this.farm[i], K, hands[i]);
      this.hand[i].position.copy(hands[i]);
    }
  };

  /** Oyuncu karakteri: fotoğraftaki kişiye benzeyen stilize figür (kıvırcık koyu saç, kalın kaşlar, koyu mont, turuncu şeritli sırt çantası).
   *  Fotoğraf dokusu kullanılmaz; yalnızca renk ve şekil eşleştirmesidir. */
  Character.prototype.makeHero = function () {
    var self = this, m = this.mats, M = function (c, r) { return new T.MeshStandardMaterial({ color: c, roughness: r == null ? 0.85 : r, metalness: 0 }); };
    m.skin.color.set(0xc78f6c); m.hair.color.set(0x15110e); m.shirt.color.set(0x2b313b); m.pants.color.set(0x24272e); m.shoe.color.set(0x17171a);
    var dark = M(0x0c0c0e), white = M(0xf2ece4, 0.4), brow = M(0x120e0b), orange = M(0xe8651a), pack = M(0x3a4048), tee = M(0x0f0f11), lip = M(0x9b5a4a);
    var h = this.head, add = function (mesh, par, x, y, z, sx, sy, sz) { mesh.position.set(x, y, z); if (sx) mesh.scale.set(sx, sy, sz); (par || h).add(mesh); return mesh; };
    // yüz (ön = -z); baş ölçeği 0.92/1.08/1.0 olduğundan değerler yaklaşık
    [-1, 1].forEach(function (s) {
      add(new T.Mesh(new T.SphereGeometry(0.02, 8, 6), white), h, s * 0.04, 0.018, -0.094, 1, 0.75, 0.5);
      add(new T.Mesh(new T.SphereGeometry(0.0125, 8, 6), dark), h, s * 0.04, 0.018, -0.098, 1, 1, 0.6);
      var b = add(new T.Mesh(new T.BoxGeometry(0.052, 0.014, 0.012), brow), h, s * 0.042, 0.058, -0.096); b.rotation.z = s * -0.12;
      add(new T.Mesh(new T.SphereGeometry(0.03, 8, 6), m.skin), h, s * 0.108, 0.0, 0.0, 0.5, 1, 0.9);   // kulak
    });
    add(new T.Mesh(new T.SphereGeometry(0.017, 8, 6), m.skin), h, 0, -0.012, -0.104, 1, 1.1, 0.9);       // burun
    var sm = add(new T.Mesh(new T.TorusGeometry(0.03, 0.005, 5, 10, Math.PI), lip), h, 0, -0.045, -0.096); sm.rotation.z = Math.PI;   // gülümseme
    // kıvırcık saç: üst yarımküreye küçük küreler
    var rnd = window.City && window.City.rng ? window.City.rng(11) : Math.random, hg = new T.SphereGeometry(0.038, 7, 6), n = 0;
    for (var i = 0; i < 46; i++) {
      var a = rnd() * 6.283, e = 0.15 + rnd() * 1.2, r = 0.098;
      var x = Math.cos(a) * Math.sin(e) * r * 0.95, y = Math.cos(e) * r * 1.05 + 0.005, z = Math.sin(a) * Math.sin(e) * r * 1.05;
      if (z < -0.045 && y < 0.07) continue;          // alın açık, kaşlar görünsün
      var c = new T.Mesh(hg, m.hair); c.position.set(x, y, z + 0.012); var k = 0.8 + rnd() * 0.5; c.scale.set(k, k, k); this.hair.add(c); n++;
    }
    var fr = new T.Mesh(hg, m.hair); fr.position.set(0.0, 0.085, -0.08); fr.scale.set(2.1, 0.9, 0.9); this.hair.add(fr);   // kahkül
    // yaka + tişört
    var collar = new T.Mesh(new T.CylinderGeometry(0.075, 0.085, 0.05, 10), m.shirt); collar.position.set(0, 0.275, 0); this.torso.add(collar);
    var tshirt = new T.Mesh(new T.CylinderGeometry(0.052, 0.058, 0.06, 10), tee); tshirt.position.set(0, 0.3, -0.01); this.torso.add(tshirt);
    // sırt çantası (arka = +z); gövde z ölçeği 0.68 olduğundan derinlik büyük verilir
    var bp = new T.Mesh(new T.BoxGeometry(0.27, 0.42, 0.2), pack); bp.position.set(0, 0.05, 0.19); this.torso.add(bp);
    var bt = new T.Mesh(new T.BoxGeometry(0.275, 0.025, 0.205), orange); bt.position.set(0, 0.255, 0.19); this.torso.add(bt);
    [-1, 1].forEach(function (s) { var st = new T.Mesh(new T.BoxGeometry(0.035, 0.44, 0.02), pack); st.position.set(s * 0.1, 0.06, -0.15); self.torso.add(st); var tr = new T.Mesh(new T.BoxGeometry(0.008, 0.44, 0.022), orange); tr.position.set(s * 0.1 + s * 0.018, 0.06, -0.15); self.torso.add(tr); });
    this.heroParts = { pack: [bp, bt] };
    var sh = this.setHelmet; this.setHelmet = function (on) { sh(on); bp.visible = bt.visible = !on; };
    this.isHero = true; return this;
  };

  /** Cami cemaati / imam görünümü: takke, sarık, sakal, cübbe rengi. o: {cap, turban, beard, robe} (renk ya da null) */
  Character.prototype.dress = function (o) {
    var M = function (c, r) { return new T.MeshStandardMaterial({ color: c, roughness: r == null ? 0.9 : r, metalness: 0 }); }, h = this.head;
    if (o.cap != null || o.turban != null) this.hair.visible = false;
    if (o.cap != null) { var cap = new T.Mesh(new T.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M(o.cap)); cap.position.set(0, 0.025, 0); cap.scale.set(1.02, 1.0, 1.05); h.add(cap); }
    if (o.turban != null) {
      var tm = M(o.turban), tb = new T.Mesh(new T.SphereGeometry(0.125, 12, 8), tm); tb.position.set(0, 0.06, 0); tb.scale.set(1.0, 0.62, 1.06); h.add(tb);
      var band = new T.Mesh(new T.TorusGeometry(0.115, 0.022, 6, 16), tm); band.position.set(0, 0.035, 0); band.rotation.x = Math.PI / 2; band.scale.set(1.0, 1.06, 1); h.add(band);
    }
    if (o.beard != null) { var bd = new T.Mesh(new T.SphereGeometry(0.078, 10, 8), M(o.beard)); bd.position.set(0, -0.07, -0.05); bd.scale.set(1.0, 0.85, 0.75); h.add(bd); }
    if (o.robe != null) { this.mats.shirt.color.set(o.robe); this.mats.pants.color.set(o.robe); }
    return this;
  };
  window.Walker = { Character: Character };
})();
