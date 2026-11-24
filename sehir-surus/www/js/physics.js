/* Araç fiziği — render'dan bağımsız (Node'da test edilebilir).
 * Koordinatlar: three.js ile aynı. Araç ileri yönü = (-sin(yaw), -cos(yaw)), sağ = (cos(yaw), -sin(yaw)).
 * yaw artarsa araç SOLA döner. steer girişi: -1 (sol) .. +1 (sağ).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Physics = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var G = 9.81, TAU = Math.PI * 2;
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function interp(tab, x) {
    if (x <= tab[0][0]) return tab[0][1];
    for (var i = 1; i < tab.length; i++) {
      if (x <= tab[i][0]) { var t = (x - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]); return tab[i - 1][1] + (tab[i][1] - tab[i - 1][1]) * t; }
    }
    return tab[tab.length - 1][1];
  }
  function tireShape(alpha, B, C) { return Math.sin(C * Math.atan(B * alpha)); }

  /* ---------------- Araç ayarları ---------------- */
  var CAR = {
    id: 'police', type: 'car', name: 'Polis Arabası',
    mass: 1850, Iz: 3300, L: 2.874, a: 1.30, h: 0.55,        // a: ağırlık merkezi - ön aks
    mu: 1.15, muRear: 1.15, B: 9.5, C: 1.5,
    steerLock: 0.55, steerGripK: 1.35, steerRate: 2.4,
    wheelR: 0.33, final: 3.55, gears: [3.6, 2.2, 1.55, 1.15, 0.88], reverse: 3.4, eff: 0.88,
    idle: 900, redline: 6300, launchRpm: 3200,
    torque: [[0, 0.5], [900, 0.58], [2000, 0.82], [3500, 1.0], [5000, 0.96], [6000, 0.85], [6300, 0.7], [6600, 0.0]], torqueMax: 520,
    shiftTime: 0.22, brakeForce: 1.05, brakeBias: 0.62, handbrake: 0.9,
    CdA: 0.80, Crr: 0.015, maxReverse: 9, maxSpeed: 60,
    hull: { hl: 2.55, hw: 0.88 }, cgToMid: 0.137, hullShift: 0,   // cgToMid = L/2 - a
    visual: { pitchK: 0.010, rollK: 0.0085 }
  };
  var BIKE = {
    id: 'yamaha', type: 'bike', name: 'Yamaha Tracer 9',
    mass: 310, Iz: 52, L: 1.44, a: 0.74, h: 0.68,
    mu: 1.25, muRear: 1.2, B: 10, C: 1.5,
    steerLock: 0.5, steerGripK: 0.75, steerRate: 4.0, inputRate: 3.2, wheelie: true,
    wheelR: 0.31, final: 5.2, gears: [2.65, 1.95, 1.6, 1.38, 1.2, 1.05], reverse: 2.8, eff: 0.9,
    idle: 1200, redline: 10500, launchRpm: 5500,
    torque: [[0, 0.5], [1200, 0.62], [3000, 0.8], [5500, 0.95], [7500, 1.0], [9500, 0.92], [10500, 0.8], [11000, 0.0]], torqueMax: 125,
    shiftTime: 0.12, brakeForce: 1.1, brakeBias: 0.62, handbrake: 0.9,
    CdA: 0.42, Crr: 0.02, maxReverse: 3, maxSpeed: 64,
    hull: { hl: 0.95, hw: 0.3 }, cgToMid: -0.02, hullShift: 0,
    visual: { pitchK: 0, rollK: 0 }
  };

  var CIVIC = Object.assign({}, CAR, {
    id: 'civic', name: 'Spor Hatchback', fwd: true,
    mass: 1400, Iz: 2300, L: 2.655, a: 1.06, h: 0.5, mu: 1.25, muRear: 1.2, B: 10, C: 1.5,
    steerLock: 0.55, steerGripK: 1.3, steerRate: 2.6, wheelR: 0.335, final: 4.11, gears: [3.63, 2.12, 1.45, 1.12, 0.88, 0.7], reverse: 3.5, eff: 0.9,
    idle: 800, redline: 7000, launchRpm: 3600,
    torque: [[0, 0.45], [800, 0.55], [1800, 0.85], [2500, 1.0], [4500, 1.0], [6000, 0.9], [7000, 0.75], [7300, 0.0]], torqueMax: 400,
    CdA: 0.62, Crr: 0.013, maxSpeed: 68, hull: { hl: 2.27, hw: 0.94 }, cgToMid: 0.27, visual: { pitchK: 0.012, rollK: 0.009 }
  });
  var PEUGEOT = Object.assign({}, CAR, {
    id: 'peugeot', name: 'Sedan', fwd: true,
    mass: 1150, Iz: 1900, L: 2.65, a: 1.06, h: 0.55, mu: 1.05, muRear: 1.05, B: 9, C: 1.5,
    steerLock: 0.6, steerGripK: 1.3, steerRate: 2.4, wheelR: 0.305, final: 4.2, gears: [3.58, 1.93, 1.28, 0.93, 0.72], reverse: 3.4, eff: 0.88,
    idle: 850, redline: 6300, launchRpm: 3000,
    torque: [[0, 0.5], [850, 0.6], [2000, 0.85], [3500, 1.0], [5000, 0.97], [6000, 0.85], [6300, 0.7], [6600, 0.0]], torqueMax: 160,
    CdA: 0.66, Crr: 0.014, maxSpeed: 50, hull: { hl: 2.2, hw: 0.88 }, cgToMid: 0.265, visual: { pitchK: 0.014, rollK: 0.011 }
  });
  var PCX = Object.assign({}, BIKE, {
    id: 'pcx', name: 'Scooter', wheelie: false,
    mass: 215, Iz: 38, L: 1.295, a: 0.62, h: 0.62, mu: 1.15, muRear: 1.1, B: 10, C: 1.5,
    steerLock: 0.45, steerGripK: 0.7, steerRate: 3.2, inputRate: 3.2,
    wheelR: 0.255, final: 10.5, gears: [1.0, 0.74, 0.58], reverse: 1.0, eff: 0.85,
    idle: 1500, redline: 9000, launchRpm: 5000,
    torque: [[0, 0.55], [1500, 0.7], [4000, 0.9], [6500, 1.0], [8000, 0.9], [9000, 0.7], [9500, 0.0]], torqueMax: 20,
    shiftTime: 0.08, CdA: 0.46, Crr: 0.02, maxReverse: 2, maxSpeed: 31, hull: { hl: 0.9, hw: 0.3 }, cgToMid: 0.0
  });
  var DUCATI = Object.assign({}, BIKE, {
    id: 'ducati', name: 'Cruiser', wheelie: true,
    mass: 335, Iz: 68, L: 1.614, a: 0.80, h: 0.62, mu: 1.3, muRear: 1.35, B: 10, C: 1.5,
    steerLock: 0.42, steerGripK: 0.75, steerRate: 3.0, inputRate: 3.0,
    wheelR: 0.315, final: 4.34, gears: [2.65, 1.95, 1.6, 1.38, 1.15, 0.95], reverse: 2.8, eff: 0.9,
    idle: 1200, redline: 9500, launchRpm: 5000,
    torque: [[0, 0.5], [1200, 0.65], [3000, 0.85], [5000, 1.0], [7000, 1.0], [8500, 0.9], [9500, 0.75], [10000, 0.0]], torqueMax: 135,
    shiftTime: 0.1, CdA: 0.5, Crr: 0.02, maxReverse: 2, maxSpeed: 72, hull: { hl: 1.05, hw: 0.32 }, cgToMid: 0.007
  });
  var VEHICLES = { ducati: DUCATI, police: CAR, civic: CIVIC, peugeot: PEUGEOT, pcx: PCX };

  /* ---------------- Dünya / çarpışma ---------------- */
  function World(boxes, half) {
    // boxes: [cx, cz, hx, hz, angle, kind]
    this.boxes = [];
    var hh = half || 200; this.hx = hh.length ? hh[0] : hh; this.hz = hh.length ? hh[1] : hh; this.half = Math.max(this.hx, this.hz); this.dyn = [];
    var HX = this.hx, HZ = this.hz, P = 60;
    var walls = [[0, -HZ - P, HX + 2 * P, P], [0, HZ + P, HX + 2 * P, P], [-HX - P, 0, P, HZ + 2 * P], [HX + P, 0, P, HZ + 2 * P]];
    var i;
    for (i = 0; i < boxes.length; i++) { var b = boxes[i]; this.boxes.push({ cx: b[0], cz: b[1], hx: b[2], hz: b[3], c: Math.cos(b[4]), s: Math.sin(b[4]), kind: b[5] || 0 }); }
    for (i = 0; i < walls.length; i++) this.boxes.push({ cx: walls[i][0], cz: walls[i][1], hx: walls[i][2], hz: walls[i][3], c: 1, s: 0, kind: 2 });
    // ızgara
    this.cell = 24; this.grid = {};
    for (i = 0; i < this.boxes.length; i++) {
      var q = this.boxes[i], r = Math.hypot(q.hx, q.hz);
      var x0 = Math.floor((q.cx - r) / this.cell), x1 = Math.floor((q.cx + r) / this.cell), z0 = Math.floor((q.cz - r) / this.cell), z1 = Math.floor((q.cz + r) / this.cell);
      if (x1 - x0 > 30 || z1 - z0 > 30) { (this.grid.big = this.grid.big || []).push(i); continue; }
      for (var gx = x0; gx <= x1; gx++) for (var gz = z0; gz <= z1; gz++) { var k = gx + ',' + gz; (this.grid[k] = this.grid[k] || []).push(i); }
    }
  }
  World.prototype.query = function (x, z, r, out) {
    out.length = 0; var seen = {}, cell = this.cell;
    var x0 = Math.floor((x - r) / cell), x1 = Math.floor((x + r) / cell), z0 = Math.floor((z - r) / cell), z1 = Math.floor((z + r) / cell);
    var big = this.grid.big, i, j, l;
    if (big) for (i = 0; i < big.length; i++) { seen[big[i]] = 1; out.push(this.boxes[big[i]]); }
    for (var gx = x0; gx <= x1; gx++) for (var gz = z0; gz <= z1; gz++) {
      l = this.grid[gx + ',' + gz]; if (!l) continue;
      for (j = 0; j < l.length; j++) if (!seen[l[j]]) { seen[l[j]] = 1; out.push(this.boxes[l[j]]); }
    }
    return out;
  };
  /** Araç gövdesini (OBB) statik kutuyla ayır; etki hızı döner (0 = çarpışma yok). */
  function collideBox(v, hcx, hcz, bx) {
    var hl = v.cfg.hull.hl, hw = v.cfg.hull.hw;
    var fx = v.fx, fz = v.fz, rx = v.rx, rz = v.rz;
    var a1x = bx.c, a1z = bx.s, a2x = -bx.s, a2z = bx.c;
    var dx = hcx - bx.cx, dz = hcz - bx.cz;
    var axes = [[fx, fz], [rx, rz], [a1x, a1z], [a2x, a2z]];
    var best = 1e9, nx = 0, nz = 0;
    for (var i = 0; i < 4; i++) {
      var ax = axes[i][0], az = axes[i][1];
      var rv = hl * Math.abs(fx * ax + fz * az) + hw * Math.abs(rx * ax + rz * az);
      var rb = bx.hx * Math.abs(a1x * ax + a1z * az) + bx.hz * Math.abs(a2x * ax + a2z * az);
      var d = dx * ax + dz * az, ov = rv + rb - Math.abs(d);
      if (ov <= 0) return 0;
      if (ov < best) { best = ov; if (d >= 0) { nx = ax; nz = az; } else { nx = -ax; nz = -az; } }
    }
    // ayır
    v.x += nx * best; v.z += nz * best; hcx += nx * best; hcz += nz * best;
    // temas noktası: n yönünde en derindeki gövde köşesi
    var bestDot = 1e9, cpx = hcx, cpz = hcz;
    for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2) {
      var px = hcx + fx * hl * sx + rx * hw * sz, pz = hcz + fz * hl * sx + rz * hw * sz;
      var dd = (px - bx.cx) * nx + (pz - bx.cz) * nz;
      if (dd < bestDot) { bestDot = dd; cpx = px; cpz = pz; }
    }
    var rrx = cpx - v.x, rrz = cpz - v.z;
    var vrx = v.vx + v.w * rrz, vrz = v.vz - v.w * rrx;
    var vn = vrx * nx + vrz * nz;
    if (vn >= 0) return 0;
    var m = v.cfg.mass, I = v.cfg.Iz, e = v.cfg.type === 'bike' ? 0.1 : 0.22;
    var rn = rrz * nx - rrx * nz;
    var j = -(1 + e) * vn / (1 / m + rn * rn / I);
    v.vx += j * nx / m; v.vz += j * nz / m; v.w += j * rn / I;
    // sürtünme
    var tx = -nz, tz = nx, vt = vrx * tx + vrz * tz, rt = rrz * tx - rrx * tz;
    var jt = clamp(-vt / (1 / m + rt * rt / I), -0.35 * j, 0.35 * j);
    v.vx += jt * tx / m; v.vz += jt * tz / m; v.w += jt * rt / I;
    v.w = clamp(v.w, -4, 4);
    return -vn;
  }

  /* ---------------- Araç ---------------- */
  function Vehicle(cfg) { this.cfg = cfg; this.reset(0, 0, 0); this._tmp = []; }
  Vehicle.prototype.reset = function (x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw || 0; this.vx = 0; this.vz = 0; this.w = 0;
    this.steerAngle = 0; this.gear = 1; this.reverse = false; this.shiftT = 0; this.rpm = this.cfg.idle;
    this.ax = 0; this.latAcc = 0; this.pitch = 0; this.pitchRate = 0; this.stoppie = 0; this.lean = 0;
    this.wheelRot = 0; this.wheelRotRear = 0; this.skid = 0; this.spinning = false; this.speed = 0; this.u = 0; this.vl = 0;
    this.impact = 0; this.throttle = 0; this.slipAngle = 0; this.bodyPitch = 0; this.bodyRoll = 0;
    this._upd();
  };
  Vehicle.prototype._upd = function () {
    var s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.fx = -s; this.fz = -c; this.rx = c; this.rz = -s;
  };
  /** Görsel modelin (orta aks) konumu */
  Vehicle.prototype.modelPos = function () { var d = this.cfg.cgToMid; return [this.x - this.fx * d, this.z - this.fz * d]; };

  Vehicle.prototype.step = function (dt, inp, world) {
    var c = this.cfg, i;
    this._upd();
    var fx = this.fx, fz = this.fz, rx = this.rx, rz = this.rz;
    var u = this.vx * fx + this.vz * fz;
    var vl = -(this.vx * rx + this.vz * rz);
    var speed = Math.hypot(this.vx, this.vz);
    var w = this.w, L = c.L, a = c.a, b = L - c.a, m = c.mass, isBike = c.type === 'bike';
    var steerIn = clamp(inp.steer || 0, -1, 1), gas = clamp(inp.throttle || 0, 0, 1), brk = clamp(inp.brake || 0, 0, 1), hb = clamp(inp.handbrake || 0, 0, 1);

    /* --- geri vites mantığı: dururken fren = geri --- */
    if (!this.reverse && brk > 0.1 && gas < 0.1 && u < 1.0) this.reverse = true;
    else if (this.reverse && gas > 0.1 && brk < 0.1 && u > -1.0) this.reverse = false;
    var drivePedal = this.reverse ? brk : gas, brakePedal = this.reverse ? gas : brk;
    this.throttle = drivePedal;

    /* --- direksiyon --- */
    var uAbs = Math.max(Math.abs(u), 1);
    var lim = Math.min(c.steerLock, c.steerGripK * c.mu * G * L / (uAbs * uAbs));
    var target = -steerIn * lim;
    var rate = c.steerRate * dt / (isBike ? 1 + uAbs * 0.12 : 1);
    this.steerAngle += clamp(target - this.steerAngle, -rate, rate);
    this.steerAngle = clamp(this.steerAngle, -lim, lim);
    var delta = this.steerAngle, sd = Math.sin(delta), cd = Math.cos(delta);

    /* --- ağırlık transferi --- */
    var ax = this.ax;
    var Nf0 = m * G * (L - a) / L, Nr0 = m * G * a / L;     // Nf0: ön, a CG-ön aks mesafesi => ön yük = m g b / L
    var Nf = m * G * b / L - m * ax * c.h / L, Nr = m * G * a / L + m * ax * c.h / L;
    var pitch = this.pitch;
    if (isBike && pitch > 0.02) { Nf = Math.max(0, Nf * (1 - clamp(pitch / 0.15, 0, 1))); Nr = m * G - Nf; }
    Nf = clamp(Nf, 0.04 * m * G, 0.96 * m * G); Nr = clamp(Nr, 0.04 * m * G, 0.98 * m * G);
    if (isBike && pitch > 0.02) { Nf = 0.03 * m * G; Nr = m * G; }

    /* --- vites + motor --- */
    var ratios = c.gears, nG = ratios.length;
    var rolling = Math.abs(u) / c.wheelR;                     // rad/s
    var ratio = this.reverse ? c.reverse : ratios[this.gear - 1];
    var rpmRoll = rolling * ratio * c.final * 60 / TAU;
    if (!this.reverse) {
      if (this.shiftT > 0) this.shiftT -= dt;
      else {
        var upRpm = c.redline * (drivePedal > 0.6 ? 0.9 : 0.68), downRpm = c.redline * 0.36;
        if (this.gear < nG && rpmRoll > upRpm) { this.gear++; this.shiftT = c.shiftTime; }
        else if (this.gear > 1 && rpmRoll < downRpm) { this.gear--; this.shiftT = 0.05; }
      }
      ratio = ratios[this.gear - 1];
      rpmRoll = rolling * ratio * c.final * 60 / TAU;
    } else { this.gear = 1; }
    var clutch = 1 - clamp(Math.abs(u) / 5, 0, 1);
    var rpmTarget = Math.max(rpmRoll, c.idle + drivePedal * (c.launchRpm - c.idle) * clutch);
    rpmTarget = Math.min(rpmTarget, c.redline + 300);
    if (this.spinning) rpmTarget = Math.min(c.redline, rpmTarget + 1800);
    this.rpm += (rpmTarget - this.rpm) * Math.min(1, dt * 14);
    var tq = interp(c.torque, this.rpm) * c.torqueMax;
    var Feng = this.shiftT > 0 ? 0 : tq * ratio * c.final * c.eff / c.wheelR * drivePedal;
    var dir = this.reverse ? -1 : 1;
    if (this.reverse && -u > c.maxReverse) Feng = 0;
    if (!this.reverse && u > c.maxSpeed) Feng = 0;
    if (isBike && pitch > 0.7) Feng *= clamp((0.95 - pitch) / 0.25, 0, 1);   // devrilmeyi önleyen ateşleme kesici
    var muR = c.muRear * (1 - 0.3 * hb), muF = c.mu;
    var tractionR = muR * Nr, Fdrive = 0, FdriveF = 0;
    if (c.fwd) {
      var tractionF = muF * Nf;
      this.spinning = Feng > tractionF * 0.98 && Math.abs(u) < 25;
      FdriveF = Math.min(Feng, tractionF * 0.98) * dir;
    } else {
      this.spinning = Feng > tractionR * 0.98 && Math.abs(u) < 25;
      Fdrive = Math.min(Feng, tractionR * 0.98) * dir;
    }

    /* --- fren --- */
    var sgnU = Math.tanh(u / 0.6);
    var FbTot = brakePedal * c.brakeForce * c.mu * m * G;
    var FbF = Math.min(FbTot * c.brakeBias, muF * Nf * 0.98), FbR = Math.min(FbTot * (1 - c.brakeBias), c.muRear * Nr * 0.98);
    var Fhb = hb * c.handbrake * c.muRear * Nr;
    var FxF = FdriveF - sgnU * FbF; FxF = clamp(FxF, -muF * Nf, muF * Nf);
    var FxR = Fdrive - sgnU * (FbR + Fhb);
    var FxRmax = muR * Nr; FxR = clamp(FxR, -FxRmax, FxRmax);

    /* --- lastik yanal kuvvetleri --- */
    var FxFlim = muF * Nf;
    var availF = muF * Nf * Math.sqrt(Math.max(0.03, 1 - Math.pow(FxF / (FxFlim + 1e-6), 2)));
    var availR = muR * Nr * Math.sqrt(Math.max(0.03, 1 - Math.pow(FxR / (FxRmax + 1e-6), 2)));
    var vfy = vl + a * w, vry = vl - b * w;
    var vlatW = -u * sd + vfy * cd, vlonW = u * cd + vfy * sd;
    var alF = Math.atan2(vlatW, Math.max(Math.abs(vlonW), 1.5));
    var alR = Math.atan2(vry, Math.max(Math.abs(u), 1.5));
    var FyfW = -availF * tireShape(alF, c.B, c.C);
    var Fyr = -availR * tireShape(alR, c.B, c.C);
    if (isBike && pitch > 0.02) FyfW *= Math.max(0.1, 1 - pitch / 0.12);

    /* --- direnç --- */
    var Fdrag = 0.5 * 1.2 * c.CdA * speed * u + c.Crr * m * G * Math.tanh(u / 0.3);

    var FxTot = FxR + FxF * cd - FyfW * sd - Fdrag;
    var FyTot = Fyr + FyfW * cd + FxF * sd;
    var Mz = a * (FyfW * cd + FxF * sd) - b * Fyr;

    var du = FxTot / m + vl * w;
    var dvl = FyTot / m - u * w;
    var dw = Mz / c.Iz;
    // düşük hız kararlılığı
    var low = 1 - clamp(Math.abs(u) / 3.5, 0, 1);
    dvl -= vl * 9 * low; dw -= w * (3 + 6 * low);
    // yüksek hızda küçük yaw sönümü
    dw -= w * 0.35;

    u += du * dt; vl += dvl * dt; w += dw * dt;
    // tamamen duruş
    if (drivePedal < 0.02 && brakePedal < 0.02 && hb < 0.02 && Math.abs(u) < 0.12 && Math.abs(vl) < 0.12 && Math.abs(w) < 0.05) { u = 0; vl = 0; w = 0; }
    this.ax += (du - vl * w - this.ax) * Math.min(1, dt * 7);
    this.latAcc += (u * w - this.latAcc) * Math.min(1, dt * 7);

    /* --- motosiklet: wheelie / stoppie / yatış --- */
    if (isBike) {
      var h = c.h, Ip = m * (b * b + h * h) * 1.1;
      var axE = (FxTot / m) + (inp.wheelie ? 5.5 : 0);
      var cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      var ycg = b * sp + h * cp, xcg = b * cp - h * sp;
      var tau = m * axE * ycg - m * G * xcg;
      if (inp.wheelie && this.pitch > 0.3 && drivePedal > 0.15) tau += -m * 55 * (this.pitch - 0.62) - m * 9 * this.pitchRate * 0.0;   // denge yardımı
      if (this.pitch > 0.75) tau = Math.min(tau, -m * 30 * (this.pitch - 0.7));   // sürücü dengeyi kaybettirmez (arkaya devrilmeyi engeller)
      if (this.pitch <= 0 && tau <= 0) { this.pitch = 0; this.pitchRate = 0; }
      else {
        this.pitchRate += tau / Ip * dt; this.pitchRate *= 1 - Math.min(1, 2.6 * dt);
        this.pitch += this.pitchRate * dt;
        if (this.pitch < 0) { this.pitch = 0; this.pitchRate = Math.max(0, this.pitchRate); }
        if (this.pitch > 1.2) { this.pitch = 1.2; this.pitchRate = Math.min(0, this.pitchRate); }
      }
      var stTarget = -clamp((-this.ax - 6) * 0.03, 0, 0.2) * (speed > 2 ? 1 : 0);
      this.stoppie += (stTarget - this.stoppie) * Math.min(1, dt * 8);
      var leanTarget = Math.atan(this.latAcc / G) + steerIn * 0.0;
      this.lean += (clamp(leanTarget, -1.05, 1.05) - this.lean) * Math.min(1, dt * 9);
      this.bodyPitch = this.pitch > 0.01 ? this.pitch : this.stoppie;
      this.bodyRoll = this.lean;
    } else {
      this.bodyPitch += (clamp(this.ax * c.visual.pitchK, -0.06, 0.06) - this.bodyPitch) * Math.min(1, dt * 6);
      this.bodyRoll += (clamp(-this.latAcc * c.visual.rollK, -0.07, 0.07) - this.bodyRoll) * Math.min(1, dt * 6);
    }

    /* --- konum güncelle --- */
    this.yaw += w * dt;
    this.w = w;
    this._upd();
    this.vx = u * this.fx - vl * this.rx;
    this.vz = u * this.fz - vl * this.rz;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.u = u; this.vl = vl; this.speed = Math.hypot(this.vx, this.vz);
    this.slipAngle = Math.abs(u) > 2 ? Math.atan2(Math.abs(vl), Math.abs(u)) : 0;

    /* --- tekerlek açıları / kayma göstergesi --- */
    this.wheelRot += u / c.wheelR * dt + (c.fwd && this.spinning ? 18 * dt * drivePedal * dir : 0);
    var rearSpin = this.spinning ? 1 + 0.6 : 1; if (hb > 0.5 && !isBike) rearSpin = 0.15; if (brakePedal > 0.95 && Math.abs(u) < 3) rearSpin = 0.3;
    this.wheelRotRear += u / c.wheelR * dt * rearSpin + ((this.spinning && !c.fwd) ? 18 * dt * drivePedal * dir : 0);
    var sk = clamp((Math.abs(alR) - 0.13) / 0.2, 0, 1) * clamp(speed / 6, 0, 1);
    sk = Math.max(sk, clamp((Math.abs(alF) - 0.2) / 0.25, 0, 1) * 0.6 * clamp(speed / 6, 0, 1));
    if (this.spinning) sk = Math.max(sk, 0.7);
    if (hb > 0.3 && speed > 4) sk = Math.max(sk, 0.9);
    if (brakePedal > 0.9 && speed > 14) sk = Math.max(sk, 0.4);
    this.skid = sk;

    /* --- çarpışma --- */
    this.impact = 0;
    if (world && world.dyn && world.dyn.length) {
      var rr = c.hull.hl + c.hull.hw;
      for (i = 0; i < world.dyn.length; i++) {
        var d = world.dyn[i];
        if (Math.abs(d.cx - this.x) > rr + d.r || Math.abs(d.cz - this.z) > rr + d.r) continue;
        var mp3 = this.modelPos();
        this.vx -= d.vx; this.vz -= d.vz;
        var hit2 = collideBox(this, mp3[0], mp3[1], d);
        this.vx += d.vx; this.vz += d.vz;
        if (hit2 > this.impact) this.impact = hit2;
      }
    }
    if (world) {
      var mp = this.modelPos(); var hs = c.hull;
      var list = world.query(this.x, this.z, hs.hl + hs.hw + 1, this._tmp);
      for (var pass = 0; pass < 2; pass++) {
        for (i = 0; i < list.length; i++) {
          var mp2 = this.modelPos();
          var hit = collideBox(this, mp2[0], mp2[1], list[i]);
          if (hit > this.impact) this.impact = hit;
        }
      }
    }
  };
  Vehicle.prototype.kmh = function () { return Math.abs(this.u) * 3.6; };

  return { CAR: CAR, BIKE: BIKE, CIVIC: CIVIC, PEUGEOT: PEUGEOT, PCX: PCX, DUCATI: DUCATI, VEHICLES: VEHICLES, Vehicle: Vehicle, World: World, G: G };
});
