import * as si from 'simple-icons';

const STACK_SIMPLE_ICONS = {
  'python': si.siPython,
  'c++': si.siCplusplus,
  'c': si.siC,
  'embedded c': si.siC,
  'pytorch': si.siPytorch,
  'tensorflow': si.siTensorflow,
  'onnx': si.siOnnx,
  'opencv': si.siOpencv,
  'ultralytics': si.siUltralytics,
  'numpy': si.siNumpy,
  'scipy': si.siScipy,
  'pandas': si.siPandas,
  'scikit-learn': si.siScikitlearn,
  'hugging face': si.siHuggingface,
  'langchain': si.siLangchain,
  'jupyter': si.siJupyter,
  'cmake': si.siCmake,
  'git': si.siGit,
  'linux': si.siLinux,
  'ros 2': si.siRos,
  'arduino': si.siArduino,
  'arduino ide': si.siArduino,
  'platformio': si.siPlatformio,
  'esp32': si.siEspressif,
  'stm32': si.siStmicroelectronics,
  'dvc': si.siDvc,
  'mlflow': si.siMlflow,
  'weights & biases': si.siWeightsandbiases,
  'kubernetes': si.siKubernetes,
  'github actions': si.siGithubactions,
  'prometheus': si.siPrometheus,
  'grafana': si.siGrafana,
  'postgresql': si.siPostgresql,
  'redis': si.siRedis,
  'fastapi': si.siFastapi,
  'react': si.siReact,
  'tailwind css': si.siTailwindcss,
  'vite': si.siVite,
  'electron': si.siElectron,
  'three.js': si.siThreedotjs,
  'leaflet': si.siLeaflet,
  'socket.io': si.siSocketdotio,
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
  // ArduPilot hexacopter/delta autopilot line icon (24x24 viewBox)
  'ardupilot': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="12,3 20,18 12,15 4,18"/>
      <circle cx="12" cy="11" r="1.5" fill="${color}"/>
    </g>
  `,
  // MAVROS ROS-MAVLink bridge line icon (24x24 viewBox)
  'mavros': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="6" cy="7" r="2.2"/>
      <circle cx="6" cy="17" r="2.2"/>
      <rect x="15" y="9.5" width="5.5" height="5" rx="1"/>
      <path d="M8.2 7.8L15 11"/>
      <path d="M8.2 16.2L15 13"/>
    </g>
  `,
  // Gazebo 3D cube simulator line icon (24x24 viewBox)
  'gazebo': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"/>
      <path d="M12 12L20 7.5M12 12L4 7.5M12 12v9"/>
    </g>
  `,
  // QGroundControl waypoint + HUD crosshair line icon (24x24 viewBox)
  'qgroundcontrol': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="12" cy="12" r="7.5"/>
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>
      <polygon points="12,8 15,15 12,13.5 9,15" fill="${color}"/>
    </g>
  `,
  // Eigen matrix brackets line icon (24x24 viewBox)
  'eigen': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M7 4H4.5v16H7"/>
      <path d="M17 4h2.5v16H17"/>
      <rect x="8.5" y="7.5" width="2.5" height="2.5" fill="${color}"/>
      <rect x="13" y="7.5" width="2.5" height="2.5" fill="${color}"/>
      <rect x="8.5" y="14" width="2.5" height="2.5" fill="${color}"/>
      <rect x="13" y="14" width="2.5" height="2.5" fill="${color}"/>
    </g>
  `,
  // FreeRTOS task scheduler timeline line icon (24x24 viewBox)
  'freertos': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2"/>
      <path d="M7 9h6M7 12.5h10M7 16h4"/>
      <circle cx="16.5" cy="9" r="1" fill="${color}"/>
    </g>
  `,
  // CUDA parallel compute grid line icon (24x24 viewBox)
  'cuda': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="4" y="4" width="4.2" height="4.2" rx="0.8"/>
      <rect x="9.9" y="4" width="4.2" height="4.2" rx="0.8"/>
      <rect x="15.8" y="4" width="4.2" height="4.2" rx="0.8"/>
      <rect x="4" y="9.9" width="4.2" height="4.2" rx="0.8"/>
      <rect x="9.9" y="9.9" width="4.2" height="4.2" rx="0.8" fill="${color}"/>
      <rect x="15.8" y="9.9" width="4.2" height="4.2" rx="0.8"/>
      <rect x="4" y="15.8" width="4.2" height="4.2" rx="0.8"/>
      <rect x="9.9" y="15.8" width="4.2" height="4.2" rx="0.8"/>
      <rect x="15.8" y="15.8" width="4.2" height="4.2" rx="0.8"/>
    </g>
  `,
  // TensorRT optimized inference pipeline line icon (24x24 viewBox)
  'tensorrt': (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3.5" y="7" width="4.5" height="10" rx="1"/>
      <rect x="10" y="5" width="4.5" height="14" rx="1"/>
      <path d="M16.5 8l4 4-4 4"/>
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
