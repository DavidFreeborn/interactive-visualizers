import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../../docs/gravitational-harp/', import.meta.url));
const output = resolve(process.argv[2] ?? 'dist/gravitational-harp.html');
const [source, css, javascript, favicon, pluckBank, fontLicences] = await Promise.all([
  readFile(join(root, 'index.html'), 'utf8'),
  readFile(join(root, 'styles.css'), 'utf8'),
  build({ absWorkingDir: root, entryPoints: ['./src/app.js'], bundle: true, format: 'iife', target: 'es2022',
    write: false, legalComments: 'none', charset: 'utf8' }),
  readFile(join(root, 'assets', 'harp.svg')),
  readFile(join(root, 'assets', 'pluck-bank.mp3')),
  Promise.all(['EB-Garamond-OFL.txt', 'Inter-OFL.txt'].map(name => readFile(join(root, 'assets', name), 'utf8'))),
]);
let style = css;
for (const font of ['garamond.woff2', 'garamond-italic.woff2', 'inter.woff2']) {
  const buffer = await readFile(join(root, 'assets', font));
  style = style.replace('./assets/' + font, 'data:font/woff2;base64,' + buffer.toString('base64'));
}
const script = javascript.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
  .replace('./assets/pluck-bank.mp3', 'data:audio/mpeg;base64,' + pluckBank.toString('base64'));
const bundled = source
  .replace('./assets/harp.svg', 'data:image/svg+xml;base64,' + favicon.toString('base64'))
  .replace(/  <link rel="preload"[^>]+>\n/, '')
  .replace('  <link rel="stylesheet" href="./styles.css">', () => '  <style>\n' + style + '\n  </style>')
  .replace('  <script type="module" src="./src/app.js"></script>', () =>
    '  <script>\n' + script + '\n  </script>\n  <script type="text/plain" id="font-licences">\n' +
    fontLicences.join('\n\n') + '\n  </script>');
if (bundled.includes('src="./src/') || bundled.includes('./assets/')) throw new Error('Standalone build contains local references.');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, bundled);
console.log(output + ' (' + Buffer.byteLength(bundled) + ' bytes)');
