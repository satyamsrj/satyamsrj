import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import subsetFont from 'subset-font';

const REGULAR_FONT_PATH = path.resolve('profile/fonts/JetBrainsMono-Regular.ttf');
const BOLD_FONT_PATH = path.resolve('profile/fonts/JetBrainsMono-Bold.ttf');

let fontBuffersPromise = null;

async function getFontBuffers() {
  if (!fontBuffersPromise) {
    fontBuffersPromise = Promise.all([
      readFile(REGULAR_FONT_PATH),
      readFile(BOLD_FONT_PATH)
    ]).then(([regular, bold]) => ({ regular, bold }));
  }
  return fontBuffersPromise;
}

export function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

export function createRng(seedStr) {
  let h = crypto.createHash('sha256').update(String(seedStr)).digest().readUInt32LE(0);
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
}

export function wrapText(text, maxChars) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function buildFontCss({ regularChars = '', boldChars = '' }) {
  const { regular, bold } = await getFontBuffers();
  const blocks = [];

  const uniqueReg = [...new Set((regularChars + ' ').split(''))].join('');
  if (uniqueReg.trim().length > 0) {
    const subReg = await subsetFont(regular, uniqueReg, { targetFormat: 'woff2' });
    blocks.push(
      `@font-face { font-family: 'JetBrains Mono'; font-style: normal; font-weight: 400; src: url("data:font/woff2;base64,${subReg.toString('base64')}") format('woff2'); }`
    );
  }

  const uniqueBold = [...new Set((boldChars || '').split(''))].join('');
  if (uniqueBold.trim().length > 0) {
    const subBold = await subsetFont(bold, uniqueBold, { targetFormat: 'woff2' });
    blocks.push(
      `@font-face { font-family: 'JetBrains Mono'; font-style: normal; font-weight: 700; src: url("data:font/woff2;base64,${subBold.toString('base64')}") format('woff2'); }`
    );
  }

  return blocks.join('\n');
}

export async function renderSvgDocument({
  width,
  height,
  theme,
  regularChars,
  boldChars = '',
  css,
  body,
  title
}) {
  const fontCss = await buildFontCss({ regularChars, boldChars });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escXml(title)}">`,
    `  <title>${escXml(title)}</title>`,
    `  <style>`,
    `    ${fontCss}`,
    `    text { font-family: 'JetBrains Mono', monospace; }`,
    css,
    `    @media (prefers-reduced-motion: reduce) {`,
    `      * { animation: none !important; transition: none !important; opacity: 1 !important; transform: none !important; stroke-dashoffset: 0 !important; }`,
    `    }`,
    `  </style>`,
    `  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="8" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>`,
    body,
    `</svg>`
  ].join('\n') + '\n';
}

export function sampleBadgeSvg(x, y, theme) {
  const label = 'Sample data';
  return {
    chars: label,
    svg: [
      `  <g class="sample-badge" transform="translate(${x}, ${y})">`,
      `    <rect x="0" y="0" width="96" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>`,
      `    <rect x="7" y="7" width="8" height="8" rx="1.5" fill="${theme.squares[3]}"/>`,
      `    <text x="20" y="15" font-size="10.5" fill="${theme.secondaryText}">${label}</text>`,
      `  </g>`
    ].join('\n')
  };
}
