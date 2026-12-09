// Builds everything the Worker serves as a static file, and the manifest of their hashes.
//
//   public/assets/map.js, admin.js   the browser code, bundled and minified by esbuild
//   public/assets/site.css           the colour tokens (src/shared/tokens.ts) + src/styles/site.css, minified
//   public/fonts/*.woff2             the two self-hosted faces, latin subset, copied from their npm packages
//   public/*.png                     the icons and the share picture, rendered from SVG by sharp
//   src/generated/manifest.ts        file name -> first 10 hex of its sha256, written into every address as ?v=
//
// Run by `npm run build`; CI runs it before the type check because the Worker imports the manifest.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import sharp from 'sharp';
import { TOKENS, tokensCss } from '../src/shared/tokens.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'assets');
mkdirSync(out, { recursive: true });
mkdirSync(join(root, 'public', 'fonts'), { recursive: true });
mkdirSync(join(root, 'src', 'generated'), { recursive: true });

await esbuild.build({
  entryPoints: { map: join(root, 'src/client/map.ts'), admin: join(root, 'src/client/admin.ts') },
  outdir: out,
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
});

const css = tokensCss() + readFileSync(join(root, 'src/styles/site.css'), 'utf8');
const minified = await esbuild.transform(css, { loader: 'css', minify: true });
writeFileSync(join(out, 'site.css'), minified.code);

const fonts = [
  ['@fontsource-variable/archivo/files/archivo-latin-wght-normal.woff2', 'archivo-latin-wght-normal.woff2'],
  ['@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2', 'ibm-plex-mono-latin-400-normal.woff2'],
  ['@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', 'ibm-plex-mono-latin-500-normal.woff2'],
];
for (const [from, to] of fonts) copyFileSync(join(root, 'node_modules', from), join(root, 'public', 'fonts', to));

// The icons are the mark on its ground; the share picture adds the name. Drawn here so they follow the tokens.
const markPaths = (scale, x, y) =>
  `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M16 2.5 29.5 16 16 29.5 2.5 16Z" fill="none" stroke="${TOKENS.paper}" stroke-width="2.6" stroke-linejoin="round"/><path d="M16 11.5 20.5 16 16 20.5 11.5 16Z" fill="${TOKENS['almagre-soft']}"/></g>`;
const icon = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 48 48"><rect width="48" height="48" fill="${TOKENS.ink}"/>${markPaths(1.125, 6, 6)}</svg>`;
writeFileSync(join(root, 'public', 'favicon.svg'), icon(48));
await sharp(Buffer.from(icon(48))).png().toFile(join(root, 'public', 'favicon-48.png'));
await sharp(Buffer.from(icon(180))).resize(180, 180).png().toFile(join(root, 'public', 'apple-touch-icon.png'));
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="${TOKENS.ink}"/>
<rect x="36" y="36" width="1128" height="558" fill="none" stroke="${TOKENS.paper}" stroke-width="2"/>
${markPaths(5, 96, 235)}
<text x="320" y="300" font-family="Arial, Helvetica, sans-serif" font-size="92" font-weight="700" fill="${TOKENS.paper}">Cerro Almagre</text>
<text x="324" y="372" font-family="Arial, Helvetica, sans-serif" font-size="38" fill="${TOKENS['almagre-soft']}">60 lots, one live plan</text>
</svg>`;
await sharp(Buffer.from(og)).png().toFile(join(root, 'public', 'og.png'));

const manifest = {};
for (const name of ['map.js', 'admin.js', 'site.css']) {
  manifest[name] = createHash('sha256').update(readFileSync(join(out, name))).digest('hex').slice(0, 10);
}
writeFileSync(
  join(root, 'src', 'generated', 'manifest.ts'),
  `// Written by scripts/build.mjs. Not edited by hand and not committed.\nexport const ASSET_VERSION: Record<string, string> = ${JSON.stringify(manifest, null, 2)};\n`,
);
console.log('built', manifest);
