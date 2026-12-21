import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const PORT = Number(process.env.PORT || 4173);
const CARDS_DIR = path.resolve('profile/cards');
const CONFIG_PATH = path.resolve('profile/config.json');

function buildPreviewSection(mode, config) {
  const bg = mode === 'dark' ? '#0d1117' : '#ffffff';
  const border = mode === 'dark' ? '#30363d' : '#d0d7de';
  const labelColor = mode === 'dark' ? '#c9d1d9' : '#1f2328';

  const img = (name, alt, width) =>
    `<img src="/cards/${name}-${mode}.svg" alt="${alt}" style="width:${width};height:auto;display:inline-block;vertical-align:top;" />`;

  const row = (inner, gap = '1%') =>
    `<div style="display:flex;justify-content:center;align-items:flex-start;gap:${gap};margin-bottom:14px;">${inner}</div>`;

  return `
    <section style="background:${bg};border:1px solid ${border};border-radius:12px;padding:24px;width:100%;max-width:912px;box-sizing:border-box;">
      <div style="font-family:ui-monospace,monospace;font-size:13px;font-weight:700;color:${labelColor};margin-bottom:14px;text-transform:uppercase;letter-spacing:0.06em;">
        ${mode} mode · GitHub README width (896px)
      </div>
      ${row(img('header', `${config.name} header`, '100%'))}
      ${row(img('about', 'About git log', '100%'))}
      ${row(img('stack', 'Tech stack', '100%'))}
      ${row(img('stats', 'GitHub stats', '49.5%') + img('languages', 'Languages', '49.5%'))}
      ${row(img('streak', 'Contribution streak', '100%'))}
      ${row(img('projects-heading', 'Featured projects', '100%'))}
      ${row(
        `<a href="${config.projects[0].url}" target="_blank" style="width:49.5%;display:block;">${img('project-0', config.projects[0].name, '100%')}</a>` +
        `<a href="${config.projects[1].url}" target="_blank" style="width:49.5%;display:block;">${img('project-1', config.projects[1].name, '100%')}</a>`
      )}
      ${row(
        `<a href="${config.projects[2].url}" target="_blank" style="width:49.5%;display:block;">${img('project-2', config.projects[2].name, '100%')}</a>` +
        `<a href="${config.projects[3].url}" target="_blank" style="width:49.5%;display:block;">${img('project-3', config.projects[3].name, '100%')}</a>`
      )}
      ${row(
        config.links
          .map(
            (lnk, i) =>
              `<a href="${lnk.url}" target="_blank" style="width:23.5%;display:block;">${img(`link-${i}`, lnk.label, '100%')}</a>`
          )
          .join(''),
        '2%'
      )}
      ${row(img('footer', 'Footer', '100%'), '0')}
    </section>
  `;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${config.username} — GitHub Profile Cards Preview</title>
  <style>
    body { margin: 0; padding: 24px; background: #161b22; color: #e6edf3; font-family: system-ui, -apple-system, sans-serif; }
    .toolbar { max-width: 1850px; margin: 0 auto 18px; display: flex; gap: 10px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
    .grid { max-width: 1850px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 24px; justify-content: center; }
    button { background: #21262d; color: #e6edf3; border: 1px solid #30363d; border-radius: 6px; padding: 7px 14px; cursor: pointer; font-size: 13px; }
    button.active { background: #2A8580; border-color: #6ED4C8; color: #ffffff; }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><strong>@${config.username}</strong> — Local SVG Cards Preview (loaded via &lt;img&gt;, same as GitHub)</div>
    <div>
      <button id="btn-both" class="active" onclick="setView('both')">Side by Side</button>
      <button id="btn-light" onclick="setView('light')">Light Only</button>
      <button id="btn-dark" onclick="setView('dark')">Dark Only</button>
    </div>
  </div>
  <div class="grid">
    <div id="wrap-light" style="width:100%;max-width:912px;">${buildPreviewSection('light', config)}</div>
    <div id="wrap-dark" style="width:100%;max-width:912px;">${buildPreviewSection('dark', config)}</div>
  </div>
  <script>
    function setView(v) {
      document.getElementById('wrap-light').style.display = (v === 'both' || v === 'light') ? 'block' : 'none';
      document.getElementById('wrap-dark').style.display = (v === 'both' || v === 'dark') ? 'block' : 'none';
      for (const id of ['both', 'light', 'dark']) {
        document.getElementById('btn-' + id).classList.toggle('active', id === v);
      }
    }
  </script>
</body>
</html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (urlPath.startsWith('/cards/') && urlPath.endsWith('.svg')) {
      const safeName = path.basename(urlPath);
      const svg = await readFile(path.join(CARDS_DIR, safeName));
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store'
      });
      res.end(svg);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}/`);
});
