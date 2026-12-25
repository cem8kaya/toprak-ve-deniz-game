// CREDITS dizilerinden LICENSES.md üretir: node dev/licenses.mjs
import { writeFileSync } from 'node:fs';
const mods = ['sky', 'sea', 'terrain', 'flora', 'crops', 'buildings', 'weather', 'post', 'fishing'];
const rows = [{ name: 'three.js r180', author: 'three.js authors', license: 'MIT', url: 'https://threejs.org', use: { tr: '3B motoru', en: '3D engine' }, m: '-' },
  { name: 'Hash without Sine', author: 'Dave Hoskins', license: 'MIT', url: 'https://www.shadertoy.com/view/4djSRW', use: { tr: 'Shader gürültüsü', en: 'Shader noise' }, m: 'shared/env' },
  { name: 'Better Fog', author: 'Inigo Quilez', license: 'teknik / technique', url: 'https://iquilezles.org/articles/fog/', use: { tr: 'Mesafe ve yükseklik sisi', en: 'Distance and height fog' }, m: 'shared/env' }];
for (const m of mods) { const x = await import(`../src/assets/${m}.js`); for (const c of x.CREDITS || []) rows.push({ ...c, m: 'assets/' + m }); }
writeFileSync('LICENSES.md', `# Üçüncü taraf kaynaklar / Third-party sources\n\n| Kaynak | Yazar | Lisans | Modül | Kullanım / Use |\n|---|---|---|---|---|\n${rows.map((r) => `| [${r.name}](${r.url}) | ${r.author} | ${r.license} | ${r.m} | ${r.use.tr} / ${r.use.en} |`).join('\n')}\n\nCC BY-NC-SA kaynaklardan uyarlanan modüller aynı lisansla paylaşılır ve ticari kullanılamaz.\nModules adapted from CC BY-NC-SA sources are shared under the same license and may not be used commercially.\n`);
console.log(rows.map((r) => `${r.m}: ${r.name} | ${r.author} | ${r.license}`).join('\n'));
