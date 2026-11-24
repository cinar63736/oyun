const P = require('../www/js/physics.js');
const fs = require('fs');
let fails = 0;
function ok(name, cond, info) { console.log((cond ? 'OK   ' : 'FAIL ') + name + (info !== undefined ? '  -> ' + info : '')); if (!cond) fails++; }
const DT = 1 / 180;
function run(v, secs, inpFn, world, onStep) {
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) { const t = i * DT; v.step(DT, inpFn(t, v), world); if (onStep) onStep(t, v); if (!isFinite(v.x + v.z + v.yaw + v.w)) throw new Error('NaN at t=' + t); }
}

/* 1. Araba: 0-100 km/h ve maksimum hız */
{
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, 0);
  let t100 = null, vmax = 0, gears = new Set();
  run(v, 60, () => ({ throttle: 1 }), null, (t, v) => { if (t100 === null && v.kmh() >= 100) t100 = t; vmax = Math.max(vmax, v.kmh()); gears.add(v.gear); });
  ok('Araba 0-100 km/h 5-9 sn', t100 !== null && t100 > 5 && t100 < 9, t100 && t100.toFixed(2) + ' sn');
  ok('Araba max hız 170-230 km/h', vmax > 170 && vmax < 230, vmax.toFixed(0) + ' km/h');
  ok('Araba tüm viteslere geçiyor', gears.size === 5, [...gears].join(','));
  ok('Araba düz gidiyor (yanal kayma yok)', Math.abs(v.x) < 0.05, 'x=' + v.x.toFixed(3));
}
/* 2. Frenleme */
{
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, 0);
  run(v, 20, () => ({ throttle: 1 }));
  { let g = 0; while (v.kmh() > 100 && g++ < 2000) run(v, 0.05, () => ({ brake: 0.4 })); run(v, 0.5, () => ({ throttle: 0.5 })); while (v.kmh() > 100 && g++ < 4000) run(v, 0.02, () => ({})); }
  const z0 = v.z; let t = 0;
  while (v.kmh() > 1 && t < 10) { run(v, DT, () => ({ brake: 1 })); t += DT; if (v.reverse) break; }
  const dist = Math.abs(v.z - z0);
  ok('Araba 100->0 fren mesafesi 30-50 m', dist > 30 && dist < 50, dist.toFixed(1) + ' m, ' + t.toFixed(2) + ' sn');
}
/* 3. Duran araç hareket etmiyor */
{
  const v = new P.Vehicle(P.CAR); v.reset(5, 5, 1);
  run(v, 5, () => ({}));
  ok('Duran araç sabit', Math.hypot(v.x - 5, v.z - 5) < 0.01 && v.speed < 0.01, v.speed.toFixed(4));
}
/* 4. Geri vites */
{
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, 0);
  run(v, 4, () => ({ brake: 1 }));
  ok('Dururken fren = geri', v.u < -2 && v.reverse, 'u=' + v.u.toFixed(2));
  ok('Geri hız sınırı', Math.abs(v.u) <= P.CAR.maxReverse + 1, v.u.toFixed(2));
}
/* 5. Viraj kararlılığı */
{
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, 0);
  run(v, 12, (t, v) => ({ throttle: v.kmh() < 60 ? 0.7 : 0.25 }));
  const k0 = v.kmh(); let maxLat = 0, maxSlip = 0;
  run(v, 6, () => ({ steer: 1, throttle: 0.25 }), null, (t, v) => { maxLat = Math.max(maxLat, Math.abs(v.latAcc)); maxSlip = Math.max(maxSlip, v.slipAngle); });
  ok('60 km/h tam direksiyon: yanal ivme 5-12 m/s2', maxLat > 5 && maxLat < 12, maxLat.toFixed(2));
  ok('60 km/h tam direksiyon: savrulma yok (<15 derece)', maxSlip < 0.26, (maxSlip * 57.3).toFixed(1) + ' derece');
  ok('Sağa dönüş yaw azalıyor', v.yaw < -0.5, 'yaw=' + v.yaw.toFixed(2));
}
{
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, 0);
  run(v, 25, (t, v) => ({ throttle: v.kmh() < 130 ? 1 : 0.3 }));
  let maxW = 0, maxSlip = 0;
  run(v, 4, () => ({ steer: -1, throttle: 0.3 }), null, (t, v) => { maxW = Math.max(maxW, Math.abs(v.w)); maxSlip = Math.max(maxSlip, v.slipAngle); });
  ok('130 km/h tam direksiyon: araç dönmüyor (savrulma < 30 derece)', maxSlip < 0.52, (maxSlip * 57.3).toFixed(1) + ' derece');
}
/* 6. El freni ile drift */
{
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, 0);
  run(v, 12, (t, v) => ({ throttle: v.kmh() < 80 ? 0.8 : 0.3 }));
  let maxSlip = 0;
  run(v, 1.0, () => ({ steer: 1, handbrake: 1, throttle: 0.5 }), null, (t, v) => { maxSlip = Math.max(maxSlip, v.slipAngle); });
  ok('El freni drift: kayma açısı > 20 derece', maxSlip > 0.35, (maxSlip * 57.3).toFixed(1) + ' derece');
  // kontrol edilebilirlik: gaz kes, düz tut -> toparlanıyor
  run(v, 6, () => ({ steer: 0, throttle: 0 }));
  ok('Drift sonrası toparlanma', v.slipAngle < 0.2 || v.speed < 2, (v.slipAngle * 57.3).toFixed(1) + ' derece, ' + v.kmh().toFixed(0) + ' km/h');
}
/* 7. Gaz ile arka patinaj (düşük viteste) */
{
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, 0);
  let spin = false; run(v, 1.2, () => ({ throttle: 1 }), null, (t, v) => { if (v.spinning) spin = true; });
  ok('Kalkışta tekerlek patinajı var', spin);
}
/* 8. Motosiklet */
{
  const v = new P.Vehicle(P.BIKE); v.reset(0, 0, 0);
  let t100 = null, vmax = 0, maxPitch = 0, gears = new Set();
  run(v, 4, () => ({ throttle: 1 }), null, (t, v) => { maxPitch = Math.max(maxPitch, v.pitch); });
  ok('Motor tam gazda kalkışta ön tekerlek kalkıyor (wheelie > 0.15 rad)', maxPitch > 0.15, maxPitch.toFixed(2) + ' rad');
  const w = new P.Vehicle(P.BIKE); w.reset(0, 0, 0);
  run(w, 60, () => ({ throttle: 1 }), null, (t, v) => { if (t100 === null && v.kmh() >= 100) t100 = t; vmax = Math.max(vmax, v.kmh()); gears.add(v.gear); });
  ok('Motor 0-100 km/h 2.5-5 sn', t100 > 2.5 && t100 < 5, t100 && t100.toFixed(2));
  ok('Motor max hız 170-240 km/h', vmax > 170 && vmax < 240, vmax.toFixed(0));
  ok('Motor 6 vites', gears.size === 6, [...gears].join(','));
  ok('Motor hız yüksekken wheelie yok', w.pitch < 0.05, w.pitch.toFixed(3));
}
{
  const v = new P.Vehicle(P.BIKE); v.reset(0, 0, 0);
  run(v, 12, (t, v) => ({ throttle: v.kmh() < 80 ? 0.6 : 0.2 }));
  let maxLean = 0, maxSlip = 0; run(v, 4, () => ({ steer: 1, throttle: 0.2 }), null, (t, v) => { maxLean = Math.max(maxLean, Math.abs(v.lean)); maxSlip = Math.max(maxSlip, v.slipAngle); });
  ok('Motor 80 km/h viraj: yatış 20-60 derece', maxLean > 0.35 && maxLean < 1.05, (maxLean * 57.3).toFixed(0) + ' derece');
  ok('Motor viraj kararlı', maxSlip < 0.3, (maxSlip * 57.3).toFixed(1));
}
{
  // wheelie dengede kalıyor mu, gaz kesince iniyor mu
  const v = new P.Vehicle(P.BIKE); v.reset(0, 0, 0);
  run(v, 3, () => ({ throttle: 1, wheelie: 1 }));
  const p1 = v.pitch;
  run(v, 3, () => ({ throttle: 0.6, wheelie: 0 }));
  const p2 = v.pitch;
  run(v, 3, () => ({ throttle: 0 }));
  ok('Wheelie dengede tutulabiliyor (0.3-1.2 rad)', p1 > 0.3 && p1 <= 1.2 && p2 > 0.3, p1.toFixed(2) + ' / ' + p2.toFixed(2));
  ok('Gaz kesince ön tekerlek iniyor', v.pitch < 0.02, v.pitch.toFixed(3));
}
{
  const v = new P.Vehicle(P.BIKE); v.reset(0, 0, 0);
  run(v, 15, (t, v) => ({ throttle: v.kmh() < 120 ? 0.8 : 0.2 }));
  let minSt = 0; run(v, 3, () => ({ brake: 1 }), null, (t, v) => { minSt = Math.min(minSt, v.stoppie); });
  ok('Sert frende stoppie (ön çökme) var', minSt < -0.05, minSt.toFixed(3));
}
/* 9. Çarpışma */
{
  const world = new P.World([[0, -30, 20, 5, 0, 0]], 200);   // z=-30'da duvar (yüzü z=-25)
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, 0);
  let maxImp = 0, minZ = 0;
  run(v, 10, () => ({ throttle: 1 }), world, (t, v) => { maxImp = Math.max(maxImp, v.impact); minZ = Math.min(minZ, v.z - P.CAR.hull.hl); });
  ok('Duvara çarpma algılanıyor', maxImp > 5, maxImp.toFixed(1) + ' m/s');
  ok('Duvarın içinden geçmiyor', minZ > -25.5, 'en ileri nokta z=' + minZ.toFixed(2));
  ok('Çarpmadan sonra araç yavaşlamış', v.kmh() < 60, v.kmh().toFixed(0));
}
{
  const world = new P.World([], 200);
  const v = new P.Vehicle(P.CAR); v.reset(0, 0, Math.PI / 2);     // -x yönüne bak
  run(v, 25, () => ({ throttle: 1 }), world);
  ok('Harita sınırında tutuluyor', v.x > -205 && v.x < -150, 'x=' + v.x.toFixed(1));
}
{
  const world = new P.World([[0, -30, 20, 5, 0, 0]], 200);
  const v = new P.Vehicle(P.BIKE); v.reset(0, 0, 0);
  let minZ = 0; run(v, 10, () => ({ throttle: 1 }), world, (t, v) => { minZ = Math.min(minZ, v.z - P.BIKE.hull.hl); });
  ok('Motor duvardan geçmiyor', minZ > -25.5, minZ.toFixed(2));
}
/* 10. Şehir: park yeri boş mu, tüm araçlarla 300 sn rastgele sürüş NaN/kaçış üretmiyor mu */
{
  const mj = JSON.parse(fs.readFileSync(__dirname + '/../www/models/district.json'));
  const boxes = mj.boxes.concat([[153, 70, 5.8, 3.6, 0, 1], [-224, 71, 12.3, 12, 0, 1]]);
  const world = new P.World(boxes, [640, 385]);
  const PX = 146, PZ = 57.5, PY = Math.PI / 2;
  for (const id of Object.keys(P.VEHICLES)) {
    const cfg = P.VEHICLES[id];
    const v = new P.Vehicle(cfg); v.reset(PX, PZ, PY);
    run(v, 0.5, () => ({}), world);
    ok('Park yeri boş (' + id + ')', v.impact === 0 && Math.hypot(v.x - PX, v.z - PZ) < 0.05);
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    const w = new P.Vehicle(cfg); w.reset(PX, PZ, PY); let inp = {}; let nextChange = 0, maxV = 0;
    run(w, 300, (t) => { if (t >= nextChange) { inp = { steer: rnd() * 2 - 1, throttle: rnd() < 0.7 ? rnd() : 0, brake: rnd() < 0.2 ? 1 : 0, handbrake: rnd() < 0.1 ? 1 : 0, wheelie: rnd() < 0.2 ? 1 : 0 }; nextChange = t + 0.2 + rnd() * 1.5; } return inp; }, world, (t, v) => { maxV = Math.max(maxV, v.speed); });
    ok('Rastgele sürüş 300 sn sağlam (' + id + ')', isFinite(w.x) && isFinite(w.z) && Math.abs(w.x) < 700 && Math.abs(w.z) < 440 && maxV < 80, 'x=' + w.x.toFixed(0) + ' z=' + w.z.toFixed(0) + ' vmax=' + (maxV * 3.6).toFixed(0));
  }
  // hareketli (trafik) kutu: araç içinden geçmemeli
  const w2 = new P.World([], 200); w2.dyn = [{ cx: 0, cz: -20, hx: 1, hz: 2.2, c: 1, s: 0, vx: 0, vz: 0, r: 2.4 }];
  const v = new P.Vehicle(P.CIVIC); v.reset(0, 0, 0);
  let minZ = 0; run(v, 8, () => ({ throttle: 1 }), w2, (t, v) => { minZ = Math.min(minZ, v.z - P.CIVIC.hull.hl); });
  ok('Trafik aracının içinden geçmiyor', minZ > -20 - 2.2 - 0.3, minZ.toFixed(2));
}
console.log(fails ? '\n' + fails + ' TEST BAŞARISIZ' : '\nTüm testler geçti');
process.exit(fails ? 1 : 0);
