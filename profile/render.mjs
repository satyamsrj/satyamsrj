import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { escXml, renderSvgDocument, sampleBadgeSvg } from './lib/svg.mjs';
import { buildSampleGithubData } from './lib/sample-data.mjs';

const CONFIG_PATH = path.resolve('profile/config.json');
const DATA_PATH = path.resolve('profile/data/github.json');
const CARDS_DIR = path.resolve('profile/cards');

const LANG_PALETTE = {
  light: ['#1F7A75', '#3B6EA5', '#6E5FA8', '#528F6E', '#C48A3A', '#7A9096'],
  dark: ['#56C8BC', '#6BA4E0', '#9A8CE0', '#77C298', '#E0AA58', '#8AA3A8']
};

async function loadGithubData(username) {
  if (!existsSync(DATA_PATH)) {
    return buildSampleGithubData(username);
  }
  const raw = JSON.parse(await readFile(DATA_PATH, 'utf8'));
  return { ...raw, isSample: false };
}

async function renderStatsCard(data, mode, theme) {
  const width = 630;
  const height = 340;
  const titleText = '// GITHUB STATS';
  let regularChars = '';
  let boldChars = titleText;
  const parts = [];

  parts.push(
    `  <rect x="28" y="24" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `  <text x="48" y="35" font-size="14" font-weight="700" fill="${theme.text}">${escXml(titleText)}</text>`
  );

  if (data.isSample) {
    const badge = sampleBadgeSvg(506, 19, theme);
    parts.push(badge.svg);
    regularChars += badge.chars;
  }

  const metrics = [
    { label: 'Commits', value: data.stats.commits },
    { label: 'PRs', value: data.stats.prs },
    { label: 'Issues', value: data.stats.issues },
    { label: 'Stars', value: data.stats.stars },
    { label: 'Repos', value: data.stats.repos }
  ];

  const maxRef = Math.max(500, ...metrics.map((m) => m.value));
  const maxBlocks = 10;
  const blockW = 48;
  const blockH = 15;
  const blockGap = 4;
  const baseY = 278;
  const colPitch = 108;
  const xStart = 75;

  metrics.forEach((m, mi) => {
    const bx = xStart + mi * colPitch;
    const count =
      m.value <= 0
        ? 0
        : Math.max(
            1,
            Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / Math.log10(maxRef + 1)) * maxBlocks))
          );

    const valStr = String(m.value);
    regularChars += m.label;
    boldChars += valStr;

    for (let b = 0; b < maxBlocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      parts.push(
        `  <rect x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="2.5" fill="${theme.squares[0]}" opacity="0.45"/>`
      );
    }

    for (let b = 0; b < count; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 4));
      const delay = (mi * 0.14 + b * 0.06).toFixed(2);
      parts.push(
        `  <rect class="drop-block" x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="2.5" fill="${theme.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`
      );
    }

    const labelTopY = baseY - count * (blockH + blockGap) - 10;
    const numDelay = (mi * 0.14 + count * 0.06).toFixed(2);
    parts.push(
      `  <text class="tower-num" x="${bx + blockW / 2}" y="${labelTopY}" font-size="14" font-weight="700" text-anchor="middle" fill="${theme.text}" style="animation-delay:${numDelay}s">${escXml(valStr)}</text>`,
      `  <text x="${bx + blockW / 2}" y="306" font-size="12.5" text-anchor="middle" fill="${theme.secondaryText}">${escXml(m.label)}</text>`
    );
  });

  const css = `
    .drop-block { animation: dropIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite backwards; }
    .tower-num { animation: popNum 12s ease-out infinite backwards; }
    @keyframes dropIn {
      0%, 3% { opacity: 0; transform: translateY(-22px); }
      10%, 86% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(-22px); }
    }
    @keyframes popNum {
      0%, 5% { opacity: 0; transform: translateY(-6px); }
      12%, 86% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(-6px); }
    }
  `;

  return renderSvgDocument({
    width,
    height,
    theme,
    regularChars,
    boldChars,
    css,
    body: parts.join('\n'),
    title: 'GitHub Stats'
  });
}

function allocateHundredSquares(languages) {
  const total = languages.reduce((s, l) => s + (l.size || 0), 0);
  if (total <= 0) {
    return [{ name: 'No data', pct: 100 }];
  }

  const top = languages.slice(0, 5);
  const restSize = languages.slice(5).reduce((s, l) => s + (l.size || 0), 0);
  const buckets = [...top.map((l) => ({ name: l.name, size: l.size }))];
  if (restSize > 0) buckets.push({ name: 'Other', size: restSize });

  const exact = buckets.map((b) => (b.size / total) * 100);
  const floors = exact.map((v) => Math.floor(v));
  const remainder = 100 - floors.reduce((a, b) => a + b, 0);

  const order = exact
    .map((v, i) => ({ i, frac: v - floors[i] }))
    .sort((a, b) => b.frac - a.frac);

  for (let k = 0; k < remainder; k++) {
    floors[order[k % order.length].i] += 1;
  }

  return buckets
    .map((b, i) => ({ name: b.name, pct: floors[i] }))
    .filter((b) => b.pct > 0);
}

async function renderLanguagesCard(data, mode, theme) {
  const width = 630;
  const height = 340;
  const titleText = '// LANGUAGES (1 sq = 1%)';
  let regularChars = '';
  const boldCharsList = [titleText];
  const parts = [];
  const palette = LANG_PALETTE[mode];

  parts.push(
    `  <rect x="28" y="24" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `  <text x="48" y="35" font-size="14" font-weight="700" fill="${theme.text}">${escXml(titleText)}</text>`
  );

  if (data.isSample) {
    const badge = sampleBadgeSvg(506, 19, theme);
    parts.push(badge.svg);
    regularChars += badge.chars;
  }

  const slices = allocateHundredSquares(data.languages || []);
  const cellColors = [];
  slices.forEach((sl, si) => {
    const color = palette[si % palette.length];
    for (let k = 0; k < sl.pct; k++) cellColors.push(color);
  });

  const gx0 = 38;
  const gy0 = 76;
  const cell = 22;
  const sq = 18;
  for (let idx = 0; idx < 100; idx++) {
    const r = Math.floor(idx / 10);
    const c = idx % 10;
    const x = gx0 + c * cell;
    const y = gy0 + r * cell;
    const delay = (idx * 0.016).toFixed(2);
    const fill = cellColors[idx] || theme.squares[0];
    parts.push(
      `  <rect class="lang-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${fill}" style="animation-delay:${delay}s"/>`
    );
  }

  const lx = 304;
  const ly0 = 92;
  slices.forEach((sl, si) => {
    const y = ly0 + si * 36;
    const color = palette[si % palette.length];
    const pctStr = `${sl.pct}%`;
    const delay = (0.3 + si * 0.12).toFixed(2);
    regularChars += sl.name;
    boldCharsList.push(pctStr);
    parts.push(
      `  <g class="legend-row" style="animation-delay:${delay}s">`,
      `    <rect x="${lx}" y="${y}" width="16" height="16" rx="2.5" fill="${color}"/>`,
      `    <text x="${lx + 26}" y="${y + 13}" font-size="13.5" fill="${theme.text}">${escXml(sl.name)}</text>`,
      `    <text x="594" y="${y + 13}" font-size="13.5" font-weight="700" text-anchor="end" fill="${theme.secondaryText}">${escXml(pctStr)}</text>`,
      `  </g>`
    );
  });

  const css = `
    .lang-sq { transform-box: fill-box; transform-origin: center; animation: popSq 12s ease-out infinite backwards; }
    .legend-row { animation: fadeLegend 12s ease-out infinite backwards; }
    @keyframes popSq {
      0%, 2% { opacity: 0; transform: scale(0.3); }
      8%, 86% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.3); }
    }
    @keyframes fadeLegend {
      0%, 4% { opacity: 0; transform: translateX(8px); }
      12%, 86% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(8px); }
    }
  `;

  return renderSvgDocument({
    width,
    height,
    theme,
    regularChars,
    boldChars: boldCharsList.join(''),
    css,
    body: parts.join('\n'),
    title: 'Languages Breakdown'
  });
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGithubData(config.username);

  await mkdir(CARDS_DIR, { recursive: true });

  const renderTasks = [];
  for (const mode of ['light', 'dark']) {
    const theme = config.colors[mode];
    const writeCard = async (name, svgPromise) => {
      const svg = await svgPromise;
      await writeFile(path.join(CARDS_DIR, `${name}-${mode}.svg`), svg, 'utf8');
    };

    renderTasks.push(
      writeCard('stats', renderStatsCard(data, mode, theme)),
      writeCard('languages', renderLanguagesCard(data, mode, theme))
    );
  }

  await Promise.all(renderTasks);

  console.log(
    `Rendered ${renderTasks.length} SVG cards into profile/cards/ (${data.isSample ? 'sample data' : 'live GitHub data'}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
