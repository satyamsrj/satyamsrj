import * as si from 'simple-icons';

const STACK_SIMPLE_ICONS = {
  'python': si.siPython,
  'c++': si.siCplusplus,
  'c': si.siC,
  'embedded c': si.siC,
  'pytorch': si.siPytorch,
  'opencv': si.siOpencv,
  'numpy': si.siNumpy,
  'cmake': si.siCmake,
  'ros 2': si.siRos,
  'arduino': si.siArduino,
  'arduino ide': si.siArduino,
  'platformio': si.siPlatformio,
  'dvc': si.siDvc,
  'mlflow': si.siMlflow,
  'kubernetes': si.siKubernetes,
  'github actions': si.siGithubactions,
  'fastapi': si.siFastapi,
  'react': si.siReact,
  'tailwind css': si.siTailwindcss,
  'sqlite': si.siSqlite,
  'docker': si.siDocker,
  'ubuntu': si.siUbuntu,
  'nvidia jetson': si.siNvidia,
  'raspberry pi': si.siRaspberrypi,
  'n8n': si.siN8n,
  'github': si.siGithub,
  'orcid': si.siOrcid
};

const LINE_ICONS = {
  // Quadcopter / PX4 autopilot X-frame line icon (24x24 viewBox)
  'px4': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <line x1="6" y1="6" x2="18" y2="18"/>
      <line x1="18" y1="6" x2="6" y2="18"/>
      <rect x="9.5" y="9.5" width="5" height="5" rx="1"/>
      <circle cx="5.5" cy="5.5" r="3"/>
      <circle cx="18.5" cy="5.5" r="3"/>
      <circle cx="5.5" cy="18.5" r="3"/>
      <circle cx="18.5" cy="18.5" r="3"/>
    </g>
  `,
  // MAVLink telemetry link / waypoint signal line icon (24x24 viewBox)
  'mavlink': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3.5" y="14.5" width="5" height="5" rx="1"/>
      <rect x="15.5" y="4.5" width="5" height="5" rx="1"/>
      <path d="M8.5 15.5L15.5 8.5"/>
      <path d="M7 10a6.5 6.5 0 0 1 7-3"/>
      <path d="M4.5 7.5a10 10 0 0 1 10-4"/>
    </g>
  `,
  // LinkedIn rounded-square "in" line icon (24x24 viewBox)
  'linkedin': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3"/>
      <line x1="8" y1="11" x2="8" y2="16.5"/>
      <circle cx="8" cy="8" r="0.6" fill="${color}"/>
      <path d="M12 16.5v-5.5m0 2c0-1.5 1.2-2.2 2.4-2.2s2.1.8 2.1 2.3v3.4"/>
    </g>
  `,
  // Email envelope line icon (24x24 viewBox)
  'email': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2"/>
      <path d="M3.5 6.5L12 13l8.5-6.5"/>
    </g>
  `,
  // Fallback generic square-node tech icon
  'default': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="4" y="4" width="16" height="16" rx="2"/>
      <rect x="9" y="9" width="6" height="6" rx="1"/>
    </g>
  `
};

export function renderIconSvg(name, { x = 0, y = 0, size = 24, color }) {
  const key = String(name).trim().toLowerCase();
  const simple = STACK_SIMPLE_ICONS[key];
  const scale = size / 24;

  if (simple && simple.path) {
    return `<g transform="translate(${x}, ${y}) scale(${scale})"><path d="${simple.path}" fill="${color}"/></g>`;
  }

  const lineRenderer = LINE_ICONS[key] || LINE_ICONS.default;
  return `<g transform="translate(${x}, ${y}) scale(${scale})">${lineRenderer(color)}</g>`;
}
