// three.js dosyalarını node_modules'tan www/lib içine kopyalar (uygulama internetsiz çalışsın diye)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'www', 'lib');
fs.mkdirSync(out, { recursive: true });
const files = [['node_modules/three/build/three.min.js', 'three.min.js'], ['node_modules/three/examples/js/loaders/GLTFLoader.js', 'GLTFLoader.js']];
for (const [src, dst] of files) {
  const s = path.join(root, src);
  if (!fs.existsSync(s)) { console.error('Bulunamadı: ' + src + ' — önce "npm install" çalıştır.'); process.exit(1); }
  fs.copyFileSync(s, path.join(out, dst)); console.log('Kopyalandı: www/lib/' + dst);
}
