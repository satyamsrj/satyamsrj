import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import {
  escXml,
  shortHash,
  createRng,
  wrapText,
  renderSvgDocument,
  sampleBadgeSvg
} from './lib/svg.mjs';
import { renderIconSvg } from './lib/icons.mjs';
import { buildSampleGithubData } from './lib/sample-data.mjs';
import { textToPixelMask } from './lib/pixel-font.mjs';

const CONFIG_PATH = path.resolve('profile/config.json');
const DATA_PATH = path.resolve('profile/data/github.json');
const PHOTO_GRID_PATH = path.resolve('profile/photo-grid.json');
const CARDS_DIR = path.resolve('profile/cards');
const README_PATH = path.resolve('README.md');

const PHOTO_SHADES = {
  light: ['#0A3336', '#114A4D', '#1B6666', '#2A8580', '#4DA39D', '#80C2BC', '#B5DFDA'],
  dark: ['#12363A', '#1A5256', '#237072', '#30908C', '#4AB3AB', '#7FD4CA', '#B8ECE4']
};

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

async function computePhotoGrid(photoConfig) {
  const photoPath = path.resolve(photoConfig.path);
  if (!existsSync(photoPath)) {
    if (existsSync(PHOTO_GRID_PATH)) {
      return JSON.parse(await readFile(PHOTO_GRID_PATH, 'utf8'));
    }
    throw new Error(`Missing both ${photoConfig.path} and profile/photo-grid.json`);
  }

  const crop = photoConfig.crop;
  const threshold = photoConfig.bgThreshold ?? 14;
  const fit = photoConfig.fit || 'cover';
  const gridSize = 40;

  let pipeline = sharp(photoPath);
  if (crop) {
    pipeline = pipeline.extract({
      left: crop.left,
      top: crop.top,
      width: crop.width,
      height: crop.height
    });
  }

  let data;
  const isBg = new Uint8Array(gridSize * gridSize);

  if (fit === 'contain') {
    const meta = await pipeline.metadata();
    const srcW = crop ? crop.width : meta.width;
    const srcH = crop ? crop.height : meta.height;
    const scale = Math.min(gridSize / srcW, gridSize / srcH);
    const drawW = Math.max(1, Math.round(srcW * scale));
    const drawH = Math.max(1, Math.round(srcH * scale));
    const offX = Math.floor((gridSize - drawW) / 2);
    const offY = Math.floor((gridSize - drawH) / 2);

    const { data: resized } = await pipeline
      .resize(drawW, drawH, { kernel: 'lanczos3' })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    data = new Uint8Array(gridSize * gridSize);
    isBg.fill(1);
    for (let y = 0; y < drawH; y++) {
      for (let x = 0; x < drawW; x++) {
        const dstIdx = (offY + y) * gridSize + (offX + x);
        data[dstIdx] = resized[y * drawW + x];
        isBg[dstIdx] = 0;
      }
    }
  } else {
    const res = await pipeline
      .resize(gridSize, gridSize, { kernel: 'lanczos3' })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    data = res.data;

    if (threshold >= 0) {
      // Flood-fill background from the outer perimeter so dark interior facial features stay foreground
      const queue = [];
      for (let i = 0; i < gridSize; i++) {
        queue.push([i, 0], [i, gridSize - 1], [0, i], [gridSize - 1, i]);
      }
      while (queue.length > 0) {
        const [x, y] = queue.pop();
        if (x < 0 || x >= gridSize || y < 0 || y >= gridSize) continue;
        const idx = y * gridSize + x;
        if (isBg[idx] || data[idx] > threshold) continue;
        isBg[idx] = 1;
        queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
      }
    }
  }

  const fgValues = [];
  for (let i = 0; i < data.length; i++) {
    if (!isBg[i]) fgValues.push(data[i]);
  }
  fgValues.sort((a, b) => a - b);
  const pLow = fgValues[Math.floor(fgValues.length * 0.04)] ?? 0;
  const pHigh = fgValues[Math.floor(fgValues.length * 0.96)] ?? 255;
  const span = Math.max(1, pHigh - pLow);

  // Returns -1 for empty background, or 0..6 shade index (0 = darkest pixel, 6 = brightest pixel)
  const grid = [];
  for (let y = 0; y < gridSize; y++) {
    const row = [];
    for (let x = 0; x < gridSize; x++) {
      const idx = y * gridSize + x;
      if (isBg[idx]) {
        row.push(-1);
      } else {
        const norm = Math.max(0, Math.min(1, (data[idx] - pLow) / span));
        const shadeIdx = Math.min(6, Math.floor(norm * 7));
        row.push(shadeIdx);
      }
    }
    grid.push(row);
  }
  await writeFile(PHOTO_GRID_PATH, JSON.stringify(grid) + '\n', 'utf8');
  return grid;
}

async function renderHeaderCard(config, photoGrid, mode, theme) {
  const width = 1280;
  const height = 420;
  const shades = PHOTO_SHADES[mode];
  const parts = [];

  // Left: 40x40 portrait mosaic (x=36, y=31 -> 358x358)
  const cell = 9;
  const sq = 7;
  const px0 = 36;
  const py0 = 31;
  parts.push(`  <g aria-label="Portrait mosaic">`);
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const shadeIdx = photoGrid[y][x];
      const fill = shadeIdx === -1 ? theme.squares[0] : shades[shadeIdx];
      const delay = ((x * 0.02 + y * 0.015)).toFixed(2);
      const cls = shadeIdx === -1 ? 'sq-bg' : 'sq-fg';
      parts.push(
        `    <rect class="${cls}" x="${px0 + x * cell}" y="${py0 + y * cell}" width="${sq}" height="${sq}" rx="1.5" fill="${fill}" style="animation-delay:${delay}s"/>`
      );
    }
  }
  parts.push(`  </g>`);

  // Right: 5x7 pixel font name on contribution grid
  const { grid: mask, rows: mRows, cols: mCols } = textToPixelMask(config.name);
  const padX = 2;
  const padY = 2;
  const totalCols = mCols + padX * 2;
  const totalRows = mRows + padY * 2;
  const nCell = Math.min(20, Math.floor(780 / totalCols));
  const nSq = Math.max(10, nCell - 4);
  const nx0 = 446 + Math.floor((798 - totalCols * nCell) / 2);
  const ny0 = 56;
  const rng = createRng(`header-name-${config.name}`);
  const litColor = theme.squares[4];
  const sweepColor = mode === 'dark' ? '#CCF6F0' : '#43A39C';

  parts.push(`  <g aria-label="${escXml(config.name)} pixel matrix">`);
  for (let r = 0; r < totalRows; r++) {
    for (let c = 0; c < totalCols; c++) {
      const inMask =
        r >= padY &&
        r < padY + mRows &&
        c >= padX &&
        c < padX + mCols &&
        mask[r - padY][c - padX];

      const randLevel = Math.floor(rng() * 3); // 0..2 random contribution graph start
      const startFill = theme.squares[randLevel];
      const rxPos = nx0 + c * nCell;
      const ryPos = ny0 + r * nCell;
      const delay = (c * 0.045 + r * 0.015).toFixed(2);

      if (inMask) {
        parts.push(
          `    <rect class="name-sq" x="${rxPos}" y="${ryPos}" width="${nSq}" height="${nSq}" rx="2.5" fill="${litColor}" style="--start-fill:${startFill};--lit-fill:${litColor};--sweep-fill:${sweepColor};animation-delay:${delay}s"/>`
        );
      } else {
        parts.push(
          `    <rect class="matrix-bg" x="${rxPos}" y="${ryPos}" width="${nSq}" height="${nSq}" rx="2.5" fill="${startFill}" style="animation-delay:${(c * 0.02).toFixed(2)}s"/>`
        );
      }
    }
  }
  parts.push(`  </g>`);

  // Role and Location underneath
  const metaX = 446;
  const roleText = config.role;
  const locText = config.location;
  const handleText = `@${config.username}`;
  parts.push(
    `  <text class="meta-line" x="${metaX}" y="316" font-size="18.5" font-weight="700" fill="${theme.text}">${escXml(roleText)}</text>`
  );
  // Square location pin + location + handle
  parts.push(
    `  <g class="meta-line" transform="translate(${metaX}, 344)">`,
    `    <rect x="0" y="3" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `    <rect x="4" y="7" width="4" height="4" rx="0.5" fill="${theme.card}"/>`,
    `    <text x="20" y="14" font-size="14" fill="${theme.secondaryText}">${escXml(locText)}</text>`,
    `    <rect x="190" y="0" width="112" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>`,
    `    <text x="246" y="15" font-size="13" text-anchor="middle" fill="${theme.text}">${escXml(handleText)}</text>`,
    `  </g>`
  );

  const css = `
    .sq-fg { transform-box: fill-box; transform-origin: center; animation: popTile 12s ease-out infinite backwards; }
    .sq-bg { animation: fadeBg 12s ease-out infinite backwards; }
    .matrix-bg { animation: fadeBg 12s ease-out infinite backwards; }
    .name-sq { transform-box: fill-box; transform-origin: center; animation: nameSweep 12s ease-in-out infinite backwards; }
    .meta-line { animation: fadeUp 12s ease-out infinite backwards; }
    @keyframes popTile {
      0%, 3% { opacity: 0; transform: scale(0.35); }
      10%, 86% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes fadeBg {
      0%, 2% { opacity: 0; }
      9%, 86% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
    @keyframes nameSweep {
      0%, 4% { opacity: 0; fill: var(--start-fill); transform: scale(0.6); }
      10% { opacity: 1; fill: var(--start-fill); transform: scale(1); }
      18% { opacity: 1; fill: var(--lit-fill); transform: scale(1.08); }
      24%, 42% { opacity: 1; fill: var(--lit-fill); transform: scale(1); }
      48% { opacity: 1; fill: var(--sweep-fill); transform: scale(1.1); }
      55%, 86% { opacity: 1; fill: var(--lit-fill); transform: scale(1); }
      92%, 100% { opacity: 0; fill: var(--start-fill); transform: scale(0.6); }
    }
    @keyframes fadeUp {
      0%, 8% { opacity: 0; transform: translateY(6px); }
      16%, 86% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(6px); }
    }
  `;

  return renderSvgDocument({
    width,
    height,
    theme,
    regularChars: locText + handleText,
    boldChars: roleText,
    css,
    body: parts.join('\n'),
    title: `${config.name} — ${config.role}`
  });
}

function formatRelativeDate(isoDate, refIso) {
  if (!isoDate) return '';
  const commitMs = new Date(isoDate).getTime();
  const refMs = refIso ? new Date(refIso).getTime() : Date.now();
  if (Number.isNaN(commitMs) || Number.isNaN(refMs)) return String(isoDate).slice(0, 10);
  const diffDays = Math.max(0, Math.floor((refMs - commitMs) / 86400000));
  if (diffDays === 0) return 'today';
  if (diffDays === 1) return '1d ago';
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return String(isoDate).slice(0, 10);
}

async function renderAboutCard(config, data, mode, theme) {
  const width = 1280;
  const height = 272;
  const hasLiveCommits = Array.isArray(data?.recentCommits) && data.recentCommits.length > 0;
  const items = hasLiveCommits
    ? data.recentCommits.slice(0, 4).map((c) => ({
        hash: c.sha.slice(0, 7),
        message: `[${c.repo}] ${c.message}`,
        date: formatRelativeDate(c.date, data.fetchedAt)
      }))
    : config.about.slice(0, 4).map((item) => ({
        hash: shortHash(`${item.message}|${item.date}`),
        message: item.message,
        date: item.date
      }));

  const titleText = hasLiveCommits
    ? '// ABOUT — git log --graph (live)'
    : '// ABOUT — git log --graph';
  const branchText = '(HEAD -> main)';
  const parts = [];
  let regularChars = titleText + branchText;
  let boldChars = titleText;

  parts.push(
    `  <rect x="34" y="26" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `  <text x="54" y="37" font-size="14" font-weight="700" fill="${theme.text}">${escXml(titleText)}</text>`
  );

  const lineX = 56;
  const startY = 78;
  const rowStep = 46;
  const endY = startY + Math.max(0, items.length - 1) * rowStep;
  const lineLen = Math.max(1, endY - startY);

  parts.push(
    `  <line class="branch-line" x1="${lineX}" y1="${startY}" x2="${lineX}" y2="${endY}" stroke="${theme.squares[2]}" stroke-width="3" stroke-dasharray="${lineLen}" stroke-dashoffset="0"/>`
  );

  items.forEach((item, i) => {
    const y = startY + i * rowStep;
    const hash = item.hash;
    const delay = (i * 0.28).toFixed(2);
    const nodeFill = i === 0 ? theme.squares[4] : theme.squares[2];
    const hashColor = theme.squares[mode === 'dark' ? 4 : 3];
    const msgX = i === 0 ? 278 : 152;
    const maxMsgChars = i === 0 ? 84 : 98;
    const msg = item.message.length > maxMsgChars ? item.message.slice(0, maxMsgChars - 1) + '…' : item.message;

    regularChars += hash + msg + item.date;
    if (i === 0) boldChars += branchText;

    parts.push(`  <g class="commit-row" style="animation-delay:${delay}s">`);
    parts.push(
      `    <rect x="${lineX - 7}" y="${y - 7}" width="14" height="14" rx="2.5" fill="${nodeFill}" stroke="${theme.card}" stroke-width="2"/>`,
      `    <text x="84" y="${y + 5}" font-size="13.5" fill="${hashColor}">${escXml(hash)}</text>`
    );
    if (i === 0) {
      parts.push(
        `    <text x="150" y="${y + 5}" font-size="13" font-weight="700" fill="${theme.squares[3]}">${escXml(branchText)}</text>`
      );
    }
    parts.push(
      `    <text x="${msgX}" y="${y + 5}" font-size="13.5" fill="${theme.text}">${escXml(msg)}</text>`,
      `    <text x="1244" y="${y + 5}" font-size="12.5" text-anchor="end" fill="${theme.secondaryText}">${escXml(item.date)}</text>`
    );
    parts.push(`  </g>`);
  });

  const css = `
    .branch-line { animation: drawBranch 12s ease-out infinite backwards; }
    .commit-row { animation: slideCommit 12s ease-out infinite backwards; }
    @keyframes drawBranch {
      0%, 2% { stroke-dashoffset: ${lineLen}; opacity: 0; }
      18%, 86% { stroke-dashoffset: 0; opacity: 1; }
      93%, 100% { stroke-dashoffset: ${lineLen}; opacity: 0; }
    }
    @keyframes slideCommit {
      0%, 4% { opacity: 0; transform: translateX(-10px); }
      12%, 86% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(-10px); }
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
    title: `About ${config.name} — git log`
  });
}

async function renderStackCard(config, mode, theme) {
  const width = 1280;
  const cols = 8;
  const rows = Math.ceil(config.stack.length / cols);
  const tile = 132;
  const gap = 16;
  const xStart = 56;
  const yStart = 68;
  const height = yStart + rows * tile + (rows - 1) * gap + 28;

  const titleText = '// TECH STACK';
  const countText = `${config.stack.length} tools`;
  let regularChars = countText;
  const boldChars = titleText;
  const parts = [];

  parts.push(
    `  <rect x="34" y="26" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `  <text x="54" y="37" font-size="14" font-weight="700" fill="${theme.text}">${escXml(titleText)}</text>`,
    `  <rect x="1156" y="21" width="90" height="22" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>`,
    `  <text x="1201" y="36" font-size="11.5" text-anchor="middle" fill="${theme.secondaryText}">${escXml(countText)}</text>`
  );

  const iconColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];

  const totalTools = config.stack.length;
  config.stack.forEach((tool, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const x = xStart + c * (tile + gap);
    const y = yStart + r * (tile + gap);
    const delay = (idx * (1.8 / Math.max(1, totalTools - 1))).toFixed(2);
    const labelSize = tool.length > 13 ? 10.8 : 12;
    regularChars += tool;

    parts.push(`  <g class="stack-tile" style="animation-delay:${delay}s">`);
    parts.push(
      `    <rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.5"/>`,
      `    <rect x="${x + 10}" y="${y + 10}" width="6" height="6" rx="1" fill="${theme.squares[2]}"/>`,
      renderIconSvg(tool, { x: x + (tile - 40) / 2, y: y + 26, size: 40, color: iconColor }),
      `    <text x="${x + tile / 2}" y="${y + 102}" font-size="${labelSize}" text-anchor="middle" fill="${theme.text}">${escXml(tool)}</text>`
    );
    parts.push(`  </g>`);
  });

  const css = `
    .stack-tile { transform-box: fill-box; transform-origin: center; animation: flipTile 12s cubic-bezier(0.22, 1, 0.36, 1) infinite backwards; }
    @keyframes flipTile {
      0%, 3% { opacity: 0; transform: scaleX(0.05); }
      11%, 86% { opacity: 1; transform: scaleX(1); }
      92%, 100% { opacity: 0; transform: scaleX(0.05); }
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
    title: 'Tech Stack'
  });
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
    const cx = xStart + mi * colPitch;
    const bx = cx;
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

    // Guide slots (subtle empty blocks behind tower)
    for (let b = 0; b < maxBlocks; b++) {
      const by = baseY - (b + 1) * (blockH + blockGap);
      parts.push(
        `  <rect x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="2.5" fill="${theme.squares[0]}" opacity="0.45"/>`
      );
    }

    // Active blocks dropping in from bottom up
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
  let remainder = 100 - floors.reduce((a, b) => a + b, 0);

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
  let boldChars = titleText;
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

  // 10x10 grid on the left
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

  // Legend on the right
  const lx = 304;
  const ly0 = 92;
  slices.forEach((sl, si) => {
    const y = ly0 + si * 36;
    const color = palette[si % palette.length];
    const pctStr = `${sl.pct}%`;
    const delay = (0.3 + si * 0.12).toFixed(2);
    regularChars += sl.name;
    boldChars += pctStr;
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
    boldChars,
    css,
    body: parts.join('\n'),
    title: 'Languages Breakdown'
  });
}

function levelToIndex(level) {
  switch (level) {
    case 'FIRST_QUARTILE':
      return 1;
    case 'SECOND_QUARTILE':
      return 2;
    case 'THIRD_QUARTILE':
      return 3;
    case 'FOURTH_QUARTILE':
      return 4;
    default:
      return 0;
  }
}

async function renderStreakCard(data, mode, theme) {
  const width = 1280;
  const height = 296;
  const titleText = '// CONTRIBUTION STREAK';
  let regularChars = '';
  let boldChars = titleText;
  const parts = [];

  parts.push(
    `  <rect x="34" y="26" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `  <text x="54" y="37" font-size="14" font-weight="700" fill="${theme.text}">${escXml(titleText)}</text>`
  );

  if (data.isSample) {
    const badge = sampleBadgeSvg(1150, 21, theme);
    parts.push(badge.svg);
    regularChars += badge.chars;
  }

  const cal = data.calendar;
  const weeks = (cal.weeks || []).slice(-53);
  const gx0 = 36;
  const gy0 = 78;
  const pitch = 15.5;
  const sq = 12;
  const longest = cal.longestStreak || { count: 0, start: null, end: null };
  const streakGlow = mode === 'dark' ? '#CCF6F0' : '#0D4747';
  const streakCore = mode === 'dark' ? '#6ED4C8' : '#2A8580';

  let streakDayIndex = 0;
  weeks.forEach((week, wi) => {
    const days = week.contributionDays || [];
    days.forEach((day, di) => {
      const x = (gx0 + wi * pitch).toFixed(1);
      const y = (gy0 + di * pitch).toFixed(1);
      const lvl = levelToIndex(day.contributionLevel);
      const baseFill = theme.squares[lvl];
      const inLongest =
        longest.start &&
        longest.end &&
        day.date >= longest.start &&
        day.date <= longest.end &&
        day.contributionCount > 0;

      if (inLongest) {
        const delay = (1.1 + streakDayIndex * 0.065).toFixed(2);
        streakDayIndex += 1;
        parts.push(
          `  <rect class="streak-day" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2" fill="${streakCore}" style="--base-fill:${baseFill};--glow-fill:${streakGlow};--core-fill:${streakCore};animation-delay:${delay}s"/>`
        );
      } else {
        const delay = (wi * 0.018).toFixed(2);
        parts.push(
          `  <rect class="cal-day" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2" fill="${baseFill}" style="animation-delay:${delay}s"/>`
        );
      }
    });
  });

  // Legend below graph
  const lessText = 'Less';
  const moreText = 'More';
  const streakTag = `Longest streak (${longest.count}d)`;
  regularChars += lessText + moreText + streakTag;
  parts.push(`  <text x="36" y="210" font-size="11" fill="${theme.secondaryText}">${lessText}</text>`);
  theme.squares.forEach((sqCol, idx) => {
    parts.push(
      `  <rect x="${70 + idx * 16}" y="200" width="12" height="12" rx="2" fill="${sqCol}"/>`
    );
  });
  parts.push(
    `  <text x="156" y="210" font-size="11" fill="${theme.secondaryText}">${moreText}</text>`,
    `  <rect x="210" y="200" width="12" height="12" rx="2" fill="${streakCore}" stroke="${streakGlow}" stroke-width="1.5"/>`,
    `  <text x="228" y="210" font-size="11" fill="${theme.secondaryText}">${escXml(streakTag)}</text>`
  );

  // Right stats panel (3 stacked square-bordered summary boxes)
  const firstDate = weeks[0]?.contributionDays?.[0]?.date || '';
  const lastWeekDays = weeks[weeks.length - 1]?.contributionDays || [];
  const lastDate = lastWeekDays[lastWeekDays.length - 1]?.date || '';
  const fmtRange = (s, e) => (s && e ? `${s} → ${e}` : 'No active days');

  const boxes = [
    {
      label: 'Total Contributions',
      value: `${cal.totalContributions}`,
      range: fmtRange(firstDate, lastDate)
    },
    {
      label: 'Current Streak',
      value: `${cal.currentStreak?.count || 0} days`,
      range: fmtRange(cal.currentStreak?.start, cal.currentStreak?.end)
    },
    {
      label: 'Longest Streak',
      value: `${longest.count || 0} days`,
      range: fmtRange(longest.start, longest.end)
    }
  ];

  boxes.forEach((box, bi) => {
    const bx = 886;
    const by = 66 + bi * 70;
    const delay = (0.2 + bi * 0.15).toFixed(2);
    regularChars += box.label + box.range;
    boldChars += box.value;
    parts.push(
      `  <g class="streak-box" style="animation-delay:${delay}s">`,
      `    <rect x="${bx}" y="${by}" width="358" height="58" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.5"/>`,
      `    <rect x="${bx + 12}" y="${by + 16}" width="8" height="26" rx="2" fill="${theme.squares[bi === 2 ? 4 : 3]}"/>`,
      `    <text x="${bx + 30}" y="${by + 24}" font-size="12" fill="${theme.secondaryText}">${escXml(box.label)}</text>`,
      `    <text x="${bx + 30}" y="${by + 45}" font-size="11" fill="${theme.secondaryText}">${escXml(box.range)}</text>`,
      `    <text x="${bx + 342}" y="${by + 36}" font-size="19" font-weight="700" text-anchor="end" fill="${theme.text}">${escXml(box.value)}</text>`,
      `  </g>`
    );
  });

  const css = `
    .cal-day { animation: fadeCal 12s ease-out infinite backwards; }
    .streak-day { transform-box: fill-box; transform-origin: center; animation: lightStreak 12s ease-out infinite backwards; }
    .streak-box { animation: slideBox 12s ease-out infinite backwards; }
    @keyframes fadeCal {
      0%, 2% { opacity: 0; }
      9%, 86% { opacity: 1; }
      92%, 100% { opacity: 0; }
    }
    @keyframes lightStreak {
      0%, 2% { opacity: 0; fill: var(--base-fill); transform: scale(0.8); }
      9% { opacity: 1; fill: var(--base-fill); transform: scale(1); }
      18% { opacity: 1; fill: var(--glow-fill); transform: scale(1.18); }
      24%, 86% { opacity: 1; fill: var(--core-fill); transform: scale(1); }
      92%, 100% { opacity: 0; fill: var(--base-fill); transform: scale(0.8); }
    }
    @keyframes slideBox {
      0%, 4% { opacity: 0; transform: translateX(10px); }
      13%, 86% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(10px); }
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
    title: 'Contribution Streak'
  });
}

async function renderProjectsHeadingCard(config, theme) {
  const width = 1280;
  const height = 74;
  const titleText = '// FEATURED PROJECTS';
  const countText = `${config.projects.length} repositories`;
  const parts = [];

  parts.push(
    `  <rect x="34" y="31" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `  <text x="54" y="42" font-size="14" font-weight="700" fill="${theme.text}">${escXml(titleText)}</text>`
  );

  for (let i = 0; i < 8; i++) {
    const x = 1000 + i * 16;
    const fill = theme.squares[i % 5];
    parts.push(
      `  <rect class="hd-sq" x="${x}" y="31" width="11" height="11" rx="2" fill="${fill}" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`
    );
  }
  parts.push(
    `  <text x="1244" y="42" font-size="12" text-anchor="end" fill="${theme.secondaryText}">${escXml(countText)}</text>`
  );

  const css = `
    .hd-sq { transform-box: fill-box; transform-origin: center; animation: pulseSq 12s ease-out infinite backwards; }
    @keyframes pulseSq {
      0%, 2% { opacity: 0; transform: scale(0.4); }
      10%, 86% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.4); }
    }
  `;

  return renderSvgDocument({
    width,
    height,
    theme,
    regularChars: countText,
    boldChars: titleText,
    css,
    body: parts.join('\n'),
    title: 'Featured Projects'
  });
}

async function renderProjectCard(project, index, mode, theme) {
  const width = 630;
  const height = 224;
  const parts = [];
  let regularChars = project.language + '↗';
  let boldChars = project.name;

  // Decorative animated square bar at top-right
  for (let i = 0; i < 5; i++) {
    const sx = 524 + i * 16;
    const delay = (index * 0.1 + i * 0.06).toFixed(2);
    parts.push(
      `  <rect class="proj-sq" x="${sx}" y="26" width="11" height="11" rx="2" fill="${theme.squares[i]}" style="animation-delay:${delay}s"/>`
    );
  }

  // Title (auto-size slightly for long repo names)
  const titleFontSize = project.name.length > 26 ? 15.5 : 17.5;
  parts.push(
    `  <rect x="28" y="25" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `  <text x="48" y="37" font-size="${titleFontSize}" font-weight="700" fill="${theme.text}">${escXml(project.name)}</text>`
  );

  // Description wrapped across up to 3 lines
  const descLines = wrapText(project.description, 58).slice(0, 3);
  descLines.forEach((line, li) => {
    regularChars += line;
    parts.push(
      `  <text class="proj-body" x="28" y="${74 + li * 23}" font-size="13" fill="${theme.secondaryText}">${escXml(line)}</text>`
    );
  });

  // Language square dot + tags at bottom
  const langColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];
  parts.push(
    `  <g class="proj-body" transform="translate(28, 174)">`,
    `    <rect x="0" y="-10" width="11" height="11" rx="2" fill="${langColor}"/>`,
    `    <text x="18" y="0" font-size="12.5" fill="${theme.text}">${escXml(project.language)}</text>`
  );

  let tagX = 112;
  (project.tags || []).forEach((tag, ti) => {
    const tagW = Math.max(54, tag.length * 7.8 + 18);
    const delay = (0.15 + ti * 0.08).toFixed(2);
    regularChars += tag;
    parts.push(
      `    <g class="proj-sq" style="animation-delay:${delay}s">`,
      `      <rect x="${tagX}" y="-16" width="${tagW}" height="24" rx="4" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>`,
      `      <text x="${tagX + tagW / 2}" y="0" font-size="11.5" text-anchor="middle" fill="${theme.secondaryText}">${escXml(tag)}</text>`,
      `    </g>`
    );
    tagX += tagW + 10;
  });

  parts.push(
    `    <text x="574" y="0" font-size="14" fill="${theme.squares[3]}" text-anchor="end">↗</text>`,
    `  </g>`
  );

  const css = `
    .proj-sq { transform-box: fill-box; transform-origin: center; animation: popProj 12s ease-out infinite backwards; }
    .proj-body { animation: fadeProj 12s ease-out infinite backwards; }
    @keyframes popProj {
      0%, 2% { opacity: 0; transform: scale(0.4); }
      10%, 86% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes fadeProj {
      0%, 4% { opacity: 0; transform: translateY(4px); }
      12%, 86% { opacity: 1; transform: translateY(0); }
      92%, 100% { opacity: 0; transform: translateY(4px); }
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
    title: `Project: ${project.name}`
  });
}

async function renderLinkCard(link, index, mode, theme) {
  const width = 296;
  const height = 84;
  const iconColor = mode === 'dark' ? theme.squares[4] : theme.squares[3];
  const delay = (index * 0.1).toFixed(2);
  const arrow = '↗';

  const body = [
    `  <g class="link-inner" style="animation-delay:${delay}s">`,
    `    <rect x="18" y="18" width="48" height="48" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.5"/>`,
    renderIconSvg(link.icon || link.label, { x: 29, y: 29, size: 26, color: iconColor }),
    `    <text x="82" y="48" font-size="16" font-weight="700" fill="${theme.text}">${escXml(link.label)}</text>`,
    `    <rect x="252" y="34" width="16" height="16" rx="3" fill="${theme.squares[1]}"/>`,
    `    <text x="260" y="46" font-size="12" text-anchor="middle" fill="${theme.text}">${arrow}</text>`,
    `  </g>`
  ].join('\n');

  const css = `
    .link-inner { transform-box: fill-box; transform-origin: center; animation: popLink 12s ease-out infinite backwards; }
    @keyframes popLink {
      0%, 2% { opacity: 0; transform: scale(0.9); }
      10%, 86% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.9); }
    }
  `;

  return renderSvgDocument({
    width,
    height,
    theme,
    regularChars: arrow,
    boldChars: link.label,
    css,
    body,
    title: `Link: ${link.label}`
  });
}

async function renderFooterCard(theme) {
  const width = 1280;
  const height = 106;
  const cmdText = '$ git push origin main';
  const doneText = 'Everything up-to-date';
  const parts = [];

  parts.push(
    `  <rect x="34" y="46" width="12" height="12" rx="2" fill="${theme.squares[3]}"/>`,
    `  <text x="56" y="57" font-size="14" font-weight="700" fill="${theme.text}">${escXml(cmdText)}</text>`
  );

  // 24-square progress bar filling up sequentially
  const barCount = 24;
  const barX0 = 330;
  const barPitch = 25;
  for (let i = 0; i < barCount; i++) {
    const x = barX0 + i * barPitch;
    const shade = theme.squares[1 + Math.floor((i / barCount) * 4)];
    const delay = (0.1 + i * 0.055).toFixed(2);
    parts.push(
      `  <rect x="${x}" y="44" width="18" height="18" rx="3" fill="${theme.squares[0]}"/>`,
      `  <rect class="bar-sq" x="${x}" y="44" width="18" height="18" rx="3" fill="${shade}" style="animation-delay:${delay}s"/>`
    );
  }

  parts.push(
    `  <text class="done-msg" x="1244" y="57" font-size="14" font-weight="700" text-anchor="end" fill="${theme.squares[3]}">${escXml(doneText)}</text>`
  );

  const css = `
    .bar-sq { transform-box: fill-box; transform-origin: center; animation: fillBar 12s ease-out infinite backwards; }
    .done-msg { animation: showDone 12s ease-out infinite backwards; }
    @keyframes fillBar {
      0%, 4% { opacity: 0; transform: scale(0.4); }
      10%, 86% { opacity: 1; transform: scale(1); }
      92%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes showDone {
      0%, 16% { opacity: 0; transform: translateX(8px); }
      24%, 86% { opacity: 1; transform: translateX(0); }
      92%, 100% { opacity: 0; transform: translateX(8px); }
    }
  `;

  return renderSvgDocument({
    width,
    height,
    theme,
    regularChars: ' ',
    boldChars: cmdText + doneText,
    css,
    body: parts.join('\n'),
    title: 'git push origin main — Everything up-to-date'
  });
}

function pictureTag(name, alt, widthAttr) {
  return [
    `<picture>`,
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />`,
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />`,
    `  <img alt="${escXml(alt)}" src="profile/cards/${name}-light.svg" width="${widthAttr}" />`,
    `</picture>`
  ].join('\n');
}

function buildReadme(config) {
  const projectPair = (a, b) => {
    const pA = config.projects[a];
    const pB = config.projects[b];
    return [
      `<p align="center">`,
      `  <a href="${escXml(pA.url)}">${pictureTag(`project-${a}`, `${pA.name} — ${pA.description}`, '49%')}</a>`,
      `  <a href="${escXml(pB.url)}">${pictureTag(`project-${b}`, `${pB.name} — ${pB.description}`, '49%')}</a>`,
      `</p>`
    ].join('\n');
  };

  const linksRow = [
    `<p align="center">`,
    ...config.links.map(
      (lnk, i) => `  <a href="${escXml(lnk.url)}">${pictureTag(`link-${i}`, `${lnk.label} — ${config.name}`, '23%')}</a>`
    ),
    `</p>`
  ].join('\n');

  return [
    `<p align="center">`,
    `  ${pictureTag('header', `${config.name} — ${config.role} (${config.location})`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('about', `About ${config.name} — git log history`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('stack', `Tech Stack: ${config.stack.join(', ')}`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('stats', `${config.username} GitHub statistics`, '49%')}`,
    `  ${pictureTag('languages', `${config.username} programming languages breakdown`, '49%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('streak', `${config.username} GitHub contribution streak and yearly calendar`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('projects-heading', `Featured Projects by ${config.username}`, '100%')}`,
    `</p>`,
    ``,
    projectPair(0, 1),
    ``,
    projectPair(2, 3),
    ``,
    linksRow,
    ``,
    `<p align="center">`,
    `  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}`,
    `</p>`,
    ``
  ].join('\n');
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGithubData(config.username);
  const photoGrid = await computePhotoGrid(config.photo);

  await mkdir(CARDS_DIR, { recursive: true });

  const renderTasks = [];
  for (const mode of ['light', 'dark']) {
    const theme = config.colors[mode];
    const writeCard = async (name, svgPromise) => {
      const svg = await svgPromise;
      await writeFile(path.join(CARDS_DIR, `${name}-${mode}.svg`), svg, 'utf8');
    };

    renderTasks.push(
      writeCard('header', renderHeaderCard(config, photoGrid, mode, theme)),
      writeCard('about', renderAboutCard(config, data, mode, theme)),
      writeCard('stack', renderStackCard(config, mode, theme)),
      writeCard('stats', renderStatsCard(data, mode, theme)),
      writeCard('languages', renderLanguagesCard(data, mode, theme)),
      writeCard('streak', renderStreakCard(data, mode, theme)),
      writeCard('projects-heading', renderProjectsHeadingCard(config, theme)),
      writeCard('footer', renderFooterCard(theme)),
      ...config.projects.map((proj, i) =>
        writeCard(`project-${i}`, renderProjectCard(proj, i, mode, theme))
      ),
      ...config.links.map((lnk, i) =>
        writeCard(`link-${i}`, renderLinkCard(lnk, i, mode, theme))
      )
    );
  }

  await Promise.all(renderTasks);
  if (process.argv.includes('--write-readme')) {
    await writeFile(README_PATH, buildReadme(config), 'utf8');
  }

  console.log(
    `Rendered ${renderTasks.length} SVG cards into profile/cards/ (${data.isSample ? 'sample data' : 'live GitHub data'}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
