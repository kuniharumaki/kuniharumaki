import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

let cachedFontCss: string | null = null;

/**
 * Loads the Latin WOFF2 subset of Patrick Hand and returns an inline @font-face
 * declaration so the hand-drawn font renders consistently inside GitHub README
 * <img> tags without external network requests.
 */
export function getEmbeddedFontCss(): string {
  if (cachedFontCss !== null) {
    return cachedFontCss;
  }

  const woff2Path = require.resolve(
    '@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2',
  );
  const base64 = fs.readFileSync(woff2Path).toString('base64');

  cachedFontCss = `@font-face {
  font-family: 'Patrick Hand';
  font-style: normal;
  font-weight: 400;
  src: url('data:font/woff2;base64,${base64}') format('woff2');
}`;

  return cachedFontCss;
}
