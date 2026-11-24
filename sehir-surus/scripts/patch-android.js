// Android projesini düzenler: yatay ekran, tam ekran, sürüm numarası, SDK seviyesi ve (varsa) imzalama ayarı.
const fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..', 'android');
const man = path.join(A, 'app', 'src', 'main', 'AndroidManifest.xml');
if (!fs.existsSync(man)) { console.error('AndroidManifest.xml bulunamadı (npx cap add android çalıştı mı?)'); process.exit(1); }
let s = fs.readFileSync(man, 'utf8');
if (!/screenOrientation/.test(s)) s = s.replace('<activity', '<activity\n            android:screenOrientation="sensorLandscape"');
fs.writeFileSync(man, s);

// SDK seviyeleri (Play Store güncel hedef şartı)
const vf = path.join(A, 'variables.gradle');
if (fs.existsSync(vf)) {
  let v = fs.readFileSync(vf, 'utf8');
  v = v.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 35').replace(/compileSdkVersion\s*=\s*\d+/, 'compileSdkVersion = 35');
  fs.writeFileSync(vf, v);
}

// sürüm + imzalama
const gf = path.join(A, 'app', 'build.gradle');
let g = fs.readFileSync(gf, 'utf8');
const vc = process.env.VERSION_CODE || '1', vn = process.env.VERSION_NAME || '1.0.0';
g = g.replace(/versionCode\s+\d+/, 'versionCode ' + vc).replace(/versionName\s+"[^"]*"/, 'versionName "' + vn + '"');
if (!/signingConfigs/.test(g)) {
  g = g.replace(/android\s*\{/, `android {
    signingConfigs {
        release {
            if (System.getenv("KEYSTORE_FILE")) {
                storeFile file(System.getenv("KEYSTORE_FILE"))
                storePassword System.getenv("KEYSTORE_PASSWORD")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEYSTORE_PASSWORD")
            }
        }
    }`);
  g = g.replace(/buildTypes\s*\{\s*release\s*\{/, `buildTypes {
        release {
            if (System.getenv("KEYSTORE_FILE")) { signingConfig signingConfigs.release }`);
}
fs.writeFileSync(gf, g);
console.log('Android ayarları uygulandı.');
