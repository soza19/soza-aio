// Bundle halaman Activity jadi dist/app.js + index.html + style.css (dilayani oleh activity/api.js)
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const dist = path.join(__dirname, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

esbuild.buildSync({
    entryPoints: [path.join(__dirname, 'src', 'main.js')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2020'],
    outfile: path.join(dist, 'app.js')
});
fs.writeFileSync(path.join(dist, 'style.css'), fs.readFileSync(path.join(__dirname, 'src', 'style.css'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'src', 'ludo.css'), 'utf8'));
// Tambahkan kode versi (hash isi file) ke alamat file, supaya perubahan baru tidak tertahan cache
const hash = (file) => require('crypto').createHash('md5').update(fs.readFileSync(path.join(dist, file))).digest('hex').slice(0, 10);
const html = fs.readFileSync(path.join(__dirname, 'src', 'index.html'), 'utf8')
    .replace('/activity-assets/style.css', `/activity-assets/style.css?v=${hash('style.css')}`)
    .replace('/activity-assets/app.js', `/activity-assets/app.js?v=${hash('app.js')}`);
fs.writeFileSync(path.join(dist, 'index.html'), html);
console.log('[activity] build ok');
