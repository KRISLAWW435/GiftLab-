import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function hasWebGL2Support(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  pmremGenerator.dispose();
  return envTex;
}

export function createGlowSpriteTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.82)');
  grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.28)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.06)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createStarFlareTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Draw crisp 4-point celestial diffraction spike
  const drawSpike = (angle: number, length: number, width: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(-length, 0, length, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.38, `rgba(255,255,255,${alpha * 0.35})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(0.62, `rgba(255,255,255,${alpha * 0.35})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, length, width, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawSpike(0, 122, 5.5, 0.92);
  drawSpike(Math.PI / 2, 122, 5.5, 0.92);
  drawSpike(Math.PI / 4, 72, 2.8, 0.48);
  drawSpike(-Math.PI / 4, 72, 2.8, 0.48);

  const coreGrad = ctx.createRadialGradient(cx, cx, 0, cx, cx, 36);
  coreGrad.addColorStop(0, 'rgba(255,255,255,1)');
  coreGrad.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createNebulaCloudTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const blobs = [
    { x: 128, y: 128, r: 112, a: 0.32 },
    { x: 96, y: 112, r: 78, a: 0.24 },
    { x: 158, y: 138, r: 84, a: 0.24 },
    { x: 128, y: 152, r: 66, a: 0.18 },
  ];

  for (const b of blobs) {
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, `rgba(255,255,255,${b.a})`);
    g.addColorStop(0.5, `rgba(255,255,255,${b.a * 0.42})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Crisp 8-point golden sparkle sprite for decorative spiral tree stars */
export function createGoldenSparkleTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft outer golden bloom
  const halo = ctx.createRadialGradient(cx, cx, 0, cx, cx, 92);
  halo.addColorStop(0.0, 'rgba(255, 252, 232, 0.95)');
  halo.addColorStop(0.22, 'rgba(255, 224, 130, 0.45)');
  halo.addColorStop(0.55, 'rgba(245, 180, 65, 0.12)');
  halo.addColorStop(1.0, 'rgba(245, 180, 65, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const drawRay = (angle: number, length: number, halfWidth: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(-length, 0, length, 0);
    grad.addColorStop(0.0, 'rgba(255, 210, 90, 0)');
    grad.addColorStop(0.32, `rgba(255, 225, 128, ${alpha * 0.42})`);
    grad.addColorStop(0.5, `rgba(255, 255, 245, ${alpha})`);
    grad.addColorStop(0.68, `rgba(255, 225, 128, ${alpha * 0.42})`);
    grad.addColorStop(1.0, 'rgba(255, 210, 90, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.quadraticCurveTo(0, -halfWidth, length, 0);
    ctx.quadraticCurveTo(0, halfWidth, -length, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Sharp primary cross spikes
  drawRay(0, 122, 11, 0.98);
  drawRay(Math.PI / 2, 122, 11, 0.98);
  // Crisp shorter diagonal rays (8-point sparkle like the reference)
  drawRay(Math.PI / 4, 72, 6, 0.72);
  drawRay(-Math.PI / 4, 72, 6, 0.72);

  // Hot white-gold center core
  const core = ctx.createRadialGradient(cx, cx, 0, cx, cx, 24);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.5, 'rgba(255, 244, 196, 0.9)');
  core.addColorStop(1.0, 'rgba(255, 210, 100, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cx, 24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Radiant multi-ray starburst flare texture for the Christmas tree crown topper */
export function createCrownStarburstTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Wide warm golden ambient aura
  const aura = ctx.createRadialGradient(cx, cx, 0, cx, cx, 210);
  aura.addColorStop(0.0, 'rgba(255, 252, 230, 0.98)');
  aura.addColorStop(0.16, 'rgba(255, 218, 102, 0.56)');
  aura.addColorStop(0.42, 'rgba(245, 165, 36, 0.18)');
  aura.addColorStop(0.75, 'rgba(217, 119, 6, 0.04)');
  aura.addColorStop(1.0, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, size, size);

  const drawSpoke = (angle: number, length: number, halfWidth: number, alpha: number, tint = '255, 212, 82') => {
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(0, 0, length, 0);
    grad.addColorStop(0.0, `rgba(255, 255, 245, ${alpha})`);
    grad.addColorStop(0.24, `rgba(${tint}, ${alpha * 0.85})`);
    grad.addColorStop(0.62, `rgba(245, 166, 35, ${alpha * 0.34})`);
    grad.addColorStop(1.0, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -halfWidth);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, halfWidth);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Primary cardinal long rays (matching reference image top starburst)
  drawSpoke(0, 242, 13, 0.98, '255, 224, 102');
  drawSpoke(Math.PI, 242, 13, 0.98, '255, 224, 102');
  drawSpoke(-Math.PI / 2, 248, 14, 1.0, '255, 232, 130');
  drawSpoke(Math.PI / 2, 248, 14, 1.0, '255, 232, 130');

  // Strong diagonal rays
  const diagAngles = [Math.PI / 4, (3 * Math.PI) / 4, -Math.PI / 4, (-3 * Math.PI) / 4];
  for (const a of diagAngles) {
    drawSpoke(a, 178, 9, 0.86, '255, 200, 74');
  }

  // Fine secondary needles for crystalline richness
  const fineAngles = [
    Math.PI / 8, (3 * Math.PI) / 8, (5 * Math.PI) / 8, (7 * Math.PI) / 8,
    -Math.PI / 8, (-3 * Math.PI) / 8, (-5 * Math.PI) / 8, (-7 * Math.PI) / 8,
  ];
  for (const a of fineAngles) {
    drawSpoke(a, 128, 4.5, 0.56, '255, 220, 110');
  }

  // Incandescent center core
  const core = ctx.createRadialGradient(cx, cx, 0, cx, cx, 48);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.38, 'rgba(255, 248, 210, 0.92)');
  core.addColorStop(1.0, 'rgba(255, 200, 70, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cx, 48, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Crisp 6-branch crystalline snowflake sprite for decorative spiral tree particles */
export function createSnowflakeSpriteTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft icy glow behind the snowflake
  const halo = ctx.createRadialGradient(cx, cx, 0, cx, cx, 108);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  halo.addColorStop(0.32, 'rgba(186, 230, 253, 0.36)');
  halo.addColorStop(1.0, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cx);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);

    // Main branch
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -102);
    ctx.stroke();

    // Inner chevron pair
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.lineTo(-22, -64);
    ctx.moveTo(0, -46);
    ctx.lineTo(22, -64);
    ctx.stroke();

    // Outer chevron pair
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(0, -74);
    ctx.lineTo(-20, -90);
    ctx.moveTo(0, -74);
    ctx.lineTo(20, -90);
    ctx.stroke();

    // Crystal tip dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
    ctx.beginPath();
    ctx.arc(0, -104, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Center ice hexagon
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = Math.cos(a) * 18;
    const py = Math.sin(a) * 18;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Crisp 4-point faceted diamond crystal charm sprite for decorative spiral tree particles */
export function createDiamondSparkleTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  ctx.clearRect(0, 0, size, size);

  const halo = ctx.createRadialGradient(cx, cx, 0, cx, cx, 96);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  halo.addColorStop(0.35, 'rgba(255, 255, 255, 0.32)');
  halo.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Clean faceted diamond ring/crystal
  ctx.save();
  ctx.translate(cx, cx);
  ctx.beginPath();
  ctx.moveTo(0, -82);
  ctx.lineTo(54, 0);
  ctx.lineTo(0, 82);
  ctx.lineTo(-54, 0);
  ctx.closePath();
  const body = ctx.createLinearGradient(-54, -82, 54, 82);
  body.addColorStop(0, 'rgba(255,255,255,0.98)');
  body.addColorStop(0.5, 'rgba(255,255,255,0.68)');
  body.addColorStop(1, 'rgba(255,255,255,0.95)');
  ctx.fillStyle = body;
  ctx.fill();

  // Inner facet highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -82);
  ctx.lineTo(0, 82);
  ctx.moveTo(-54, 0);
  ctx.lineTo(54, 0);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Soft cinematic out-of-focus holiday light orb texture for the Warm Golden Bokeh backdrop */
export function createBokehOrbTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, 118);
  grad.addColorStop(0.0, 'rgba(255, 252, 235, 0.42)');
  grad.addColorStop(0.55, 'rgba(255, 232, 165, 0.28)');
  grad.addColorStop(0.76, 'rgba(255, 218, 130, 0.56)');
  grad.addColorStop(0.86, 'rgba(255, 200, 96, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 190, 80, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cx, 118, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Soft fluffy circular snow dot with faint frosty halo for multi-layer Snowfall & Blizzard backdrops */
export function createSoftFlakeTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, 58);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(240, 249, 255, 0.85)');
  grad.addColorStop(0.62, 'rgba(186, 230, 253, 0.28)');
  grad.addColorStop(1.0, 'rgba(186, 230, 253, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}
