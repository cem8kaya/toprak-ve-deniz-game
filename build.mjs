// node build.mjs [--dev]  -> dist/toprak-ve-deniz.html (tek dosya; dış istek yok)
import { build } from 'esbuild';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
const dev = process.argv.includes('--dev');
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: !dev, format: 'iife', target: 'es2021', write: false, legalComments: 'none', logLevel: 'warning', loader: { '.glsl': 'text' }, define: { 'process.env.NODE_ENV': '"production"' } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const html = readFileSync('src/index.html', 'utf8').replace('/*__BUNDLE__*/', () => js);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/toprak-ve-deniz.html', html.replace(/<meta name="claude:search"[^>]*>\n/, ''));   // site sürümü
mkdirSync('dist/artifact', { recursive: true }); writeFileSync('dist/artifact/index.html', html);          // claude.ai sürümü
console.log('dist/toprak-ve-deniz.html', (html.length / 1024).toFixed(0) + ' KB', existsSync('LICENSES.md') ? '' : '(LICENSES.md yok)');
