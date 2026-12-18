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
fs.copyFileSync(path.join(__dirname, 'src', 'style.css'), path.join(dist, 'style.css'));
fs.copyFileSync(path.join(__dirname, 'src', 'index.html'), path.join(dist, 'index.html'));
console.log('[activity] build ok');
