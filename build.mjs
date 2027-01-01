import { build } from 'esbuild';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => readFile(path.join(root, name), 'utf8');

const result = await build({
  entryPoints: [path.join(root, 'src/game.js')],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  legalComments: 'none'
});
const javascript = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = await read('src/style.css');
const template = await read('src/template.html');
const html = template
  .replace('/*__STYLE__*/', () => css)
  .replace('/*__GAME__*/', () => javascript);

await mkdir(path.join(root, 'web'), { recursive: true });
await mkdir(path.join(root, 'dist'), { recursive: true });
await writeFile(path.join(root, 'web/index.html'), html);
await writeFile(path.join(root, 'dist/index.html'), html);
await copyFile(path.join(root, 'dist/index.html'), path.join(root, 'dist/pereprava.html'));
console.log(`Готово: автономная браузерная версия (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} МБ)`);
