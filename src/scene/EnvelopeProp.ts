import * as THREE from 'three';
import type { EnvelopeSealSymbol, EnvelopeSettings } from '../types/project';
import type { CosmicPaletteConfig, GlowColorConfig } from './paletteConfig';
import { resolveEnvelopeSealSymbol } from './paletteConfig';

function createSealSymbolGeometry(symbol: EnvelopeSealSymbol): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();

  if (symbol === 'snowflake') {
    // Crisp 6-armed winter snowflake silhouette (12 vertices per arm around core)
    const arms = 6;
    const outerR = 0.225;
    const branchR = 0.165;
    const branchSideR = 0.145;
    const neckR = 0.072;
    const step = (Math.PI * 2) / arms;
    for (let i = 0; i < arms; i++) {
      const a = i * step - Math.PI / 2;
      const pts: Array<[number, number]> = [
        [a - 0.17, neckR],
        [a - 0.23, branchSideR],
        [a - 0.08, branchR],
        [a, outerR],
        [a + 0.08, branchR],
        [a + 0.23, branchSideR],
        [a + 0.17, neckR],
      ];
      pts.forEach(([ang, rad], idx) => {
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        if (i === 0 && idx === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
    }
    shape.closePath();
  } else if (symbol === 'tree') {
    // Symmetrical 3-tier Christmas fir tree centered cleanly on the seal
    shape.moveTo(0, 0.225);
    shape.lineTo(0.085, 0.095);
    shape.lineTo(0.042, 0.095);
    shape.lineTo(0.135, -0.025);
    shape.lineTo(0.068, -0.025);
    shape.lineTo(0.185, -0.145);
    shape.lineTo(0.042, -0.145);
    shape.lineTo(0.042, -0.215);
    shape.lineTo(-0.042, -0.215);
    shape.lineTo(-0.042, -0.145);
    shape.lineTo(-0.185, -0.145);
    shape.lineTo(-0.068, -0.025);
    shape.lineTo(-0.135, -0.025);
    shape.lineTo(-0.042, 0.095);
    shape.lineTo(-0.085, 0.095);
    shape.closePath();
  } else if (symbol === 'heart') {
    shape.moveTo(0, -0.185);
    shape.bezierCurveTo(0.16, -0.09, 0.23, 0.045, 0.2, 0.135);
    shape.bezierCurveTo(0.175, 0.205, 0.075, 0.22, 0, 0.135);
    shape.bezierCurveTo(-0.075, 0.22, -0.175, 0.205, -0.2, 0.135);
    shape.bezierCurveTo(-0.23, 0.045, -0.16, -0.09, 0, -0.185);
    shape.closePath();
  } else if (symbol === 'sparkle') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? 0.235 : 0.068;
      const sx = Math.cos(a) * rad;
      const sy = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    }
    shape.closePath();
  } else if (symbol === 'crown') {
    shape.moveTo(-0.185, -0.125);
    shape.lineTo(0.185, -0.125);
    shape.lineTo(0.205, 0.095);
    shape.lineTo(0.085, -0.01);
    shape.lineTo(0, 0.155);
    shape.lineTo(-0.085, -0.01);
    shape.lineTo(-0.205, 0.095);
    shape.closePath();
  } else {
    // Classic 5-point star (and radiant default)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const rad = i % 2 === 0 ? 0.225 : 0.096;
      const sx = Math.cos(a) * rad;
      const sy = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    }
    shape.closePath();
  }

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
}

function createPaperAlbedoTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f2f0ec';
    ctx.fillRect(0, 0, size, size);

    // Soft cotton fiber grain so light breaks naturally without flat plastic glare
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let y = 0; y < size; y += 2) {
      const alpha = 0.025 + rand() * 0.035;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(80,72,96,${alpha})`;
      ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 2) {
      const alpha = 0.02 + rand() * 0.03;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(76,68,90,${alpha})`;
      ctx.fillRect(x, 0, 1, size);
    }
    for (let i = 0; i < 420; i++) {
      const fx = rand() * size;
      const fy = rand() * size;
      const len = 3 + rand() * 9;
      const ang = (rand() - 0.5) * 0.9;
      ctx.strokeStyle =
        rand() > 0.45 ? 'rgba(70,62,82,0.055)' : 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 1.1);
  return tex;
}

function createPaperRoughnessTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(0, 0, size, size);
    let seed = 4242;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 1400; i++) {
      const v = Math.round(198 + rand() * 52);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * size, rand() * size, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.4);
  return tex;
}

function calibratePaperColor(input: THREE.Color, maxLum = 0.24): THREE.Color {
  const lum = 0.2126 * input.r + 0.7152 * input.g + 0.0722 * input.b;
  if (lum <= maxLum || lum <= 0.0001) {
    return input.clone();
  }
  // Softly compress very bright paper swatches so RoomEnvironment + keyLight keep folds crisp
  const targetLum = maxLum + (lum - maxLum) * 0.14;
  return input.clone().multiplyScalar(targetLum / lum);
}

function calibrateSealColor(input: THREE.Color, maxLum = 0.36): THREE.Color {
  const lum = 0.2126 * input.r + 0.7152 * input.g + 0.0722 * input.b;
  if (lum <= maxLum || lum <= 0.0001) {
    return input.clone();
  }
  const targetLum = maxLum + (lum - maxLum) * 0.2;
  return input.clone().multiplyScalar(targetLum / lum);
}

export class EnvelopeProp {
  public readonly group = new THREE.Group();

  private bodyGroup = new THREE.Group();
  private flapPivot = new THREE.Group();
  private sealGroup = new THREE.Group();

  private baseMesh: THREE.Mesh;
  private pocketMesh: THREE.Mesh;
  private flapMesh: THREE.Mesh;
  private pocketTrimLine: THREE.Line;
  private flapTrimLine: THREE.Line;
  private flapShadowLine: THREE.Line;
  private innerGlowSprite: THREE.Sprite;
  private sealDiscMesh: THREE.Mesh;
  private sealRimMesh: THREE.Mesh;
  private sealStarMesh: THREE.Mesh;
  private sealHaloSprite: THREE.Sprite;

  private burstPoints: THREE.Points;
  private burstGeo: THREE.BufferGeometry;
  private burstMat: THREE.PointsMaterial;
  private burstVelocities: Float32Array;
  private burstOrigins: Float32Array;
  private burstCount = 130;

  private baseGeo: THREE.ExtrudeGeometry;
  private pocketGeo: THREE.ExtrudeGeometry;
  private flapGeo: THREE.ExtrudeGeometry;
  private pocketTrimGeo: THREE.BufferGeometry;
  private flapTrimGeo: THREE.BufferGeometry;
  private flapShadowGeo: THREE.BufferGeometry;
  private sealDiscGeo: THREE.CylinderGeometry;
  private sealRimGeo: THREE.TorusGeometry;
  private sealStarGeo: THREE.ExtrudeGeometry;

  private paperAlbedoTex: THREE.CanvasTexture;
  private paperRoughTex: THREE.CanvasTexture;

  private bodyMat: THREE.MeshStandardMaterial;
  private pocketMat: THREE.MeshStandardMaterial;
  private flapMat: THREE.MeshStandardMaterial;
  private trimLineMat: THREE.LineBasicMaterial;
  private creaseShadowMat: THREE.LineBasicMaterial;
  private goldMat: THREE.MeshStandardMaterial;
  private sealStarMat: THREE.MeshStandardMaterial;
  private sealHaloMat: THREE.SpriteMaterial;
  private innerGlowMat: THREE.SpriteMaterial;

  private state: 'sealed' | 'opening' | 'finaleOpening' | 'hidden' = 'sealed';
  private openProgress = 0; // 0..1 during opening animation
  private isHovered = false;
  private sealedScale = 1;
  private sealedOffsetY = 0;
  private currentSealSymbol: EnvelopeSealSymbol = 'star';

  constructor(
    palette: CosmicPaletteConfig,
    glow: GlowColorConfig,
    glowTex: THREE.Texture,
    envelopeSettings?: EnvelopeSettings,
  ) {
    // 1. Primary beveled envelope body
    const bodyShape = new THREE.Shape();
    const w = 1.55;
    const h = 1.02;
    const r = 0.08;
    bodyShape.moveTo(-w + r, -h);
    bodyShape.lineTo(w - r, -h);
    bodyShape.quadraticCurveTo(w, -h, w, -h + r);
    bodyShape.lineTo(w, h - r);
    bodyShape.quadraticCurveTo(w, h, w - r, h);
    bodyShape.lineTo(-w + r, h);
    bodyShape.quadraticCurveTo(-w, h, -w, h - r);
    bodyShape.lineTo(-w, -h + r);
    bodyShape.quadraticCurveTo(-w, -h, -w + r, -h);

    this.baseGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    this.baseGeo.center();

    this.paperAlbedoTex = createPaperAlbedoTexture();
    this.paperRoughTex = createPaperRoughnessTexture();

    // Matte cardstock keeps RoomEnvironment HDR panels from blowing out light paper swatches
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: palette.midColor,
      map: this.paperAlbedoTex,
      roughnessMap: this.paperRoughTex,
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.9,
      metalness: 0.03,
      envMapIntensity: 0.12,
      transparent: true,
      opacity: 1,
    });
    this.baseMesh = new THREE.Mesh(this.baseGeo, this.bodyMat);
    this.bodyGroup.add(this.baseMesh);

    // 2. Front lower folded pocket V-trim
    const pocketShape = new THREE.Shape();
    pocketShape.moveTo(-1.52, -0.98);
    pocketShape.lineTo(1.52, -0.98);
    pocketShape.lineTo(1.52, 0.32);
    pocketShape.lineTo(0, -0.22);
    pocketShape.lineTo(-1.52, 0.32);
    pocketShape.closePath();

    this.pocketGeo = new THREE.ExtrudeGeometry(pocketShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    this.pocketMat = new THREE.MeshStandardMaterial({
      color: palette.deepColor,
      map: this.paperAlbedoTex,
      roughnessMap: this.paperRoughTex,
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.1,
      transparent: true,
      opacity: 1,
    });
    this.pocketMesh = new THREE.Mesh(this.pocketGeo, this.pocketMat);
    this.pocketMesh.position.z = 0.05;
    this.bodyGroup.add(this.pocketMesh);

    // Delicate foil seam along lower pocket V-fold
    this.pocketTrimGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1.5, 0.305, 0.098),
      new THREE.Vector3(0, -0.23, 0.098),
      new THREE.Vector3(1.5, 0.305, 0.098),
    ]);
    this.trimLineMat = new THREE.LineBasicMaterial({
      color: '#c9a66b',
      transparent: true,
      opacity: 0.58,
    });
    this.pocketTrimLine = new THREE.Line(this.pocketTrimGeo, this.trimLineMat);
    this.bodyGroup.add(this.pocketTrimLine);

    // Soft dark crease directly beneath the top flap for crisp physical separation
    this.flapShadowGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1.5, 0.94, 0.096),
      new THREE.Vector3(-0.14, -0.175, 0.096),
      new THREE.Vector3(0, -0.235, 0.096),
      new THREE.Vector3(0.14, -0.175, 0.096),
      new THREE.Vector3(1.5, 0.94, 0.096),
    ]);
    this.creaseShadowMat = new THREE.LineBasicMaterial({
      color: '#1b1626',
      transparent: true,
      opacity: 0.28,
    });
    this.flapShadowLine = new THREE.Line(this.flapShadowGeo, this.creaseShadowMat);
    this.bodyGroup.add(this.flapShadowLine);

    // 3. Inner celestial light glow peeking from inside the envelope
    this.innerGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: glow.coreHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.innerGlowSprite = new THREE.Sprite(this.innerGlowMat);
    this.innerGlowSprite.position.set(0, 0.25, 0.14);
    this.innerGlowSprite.scale.set(2.4, 1.9, 1);
    this.bodyGroup.add(this.innerGlowSprite);

    // 4. Articulated top flap pivoted along the top edge (y = +0.98)
    const flapShape = new THREE.Shape();
    flapShape.moveTo(-1.52, 0);
    flapShape.lineTo(1.52, 0);
    flapShape.lineTo(0.14, -1.12);
    flapShape.quadraticCurveTo(0, -1.24, -0.14, -1.12);
    flapShape.closePath();

    this.flapGeo = new THREE.ExtrudeGeometry(flapShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    this.flapMat = new THREE.MeshStandardMaterial({
      color: palette.midColor,
      map: this.paperAlbedoTex,
      roughnessMap: this.paperRoughTex,
      emissive: '#000000',
      emissiveIntensity: 0,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.13,
      transparent: true,
      opacity: 1,
    });
    this.flapMesh = new THREE.Mesh(this.flapGeo, this.flapMat);
    this.flapPivot.position.set(0, 0.98, 0.085);
    this.flapPivot.add(this.flapMesh);

    this.flapTrimGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1.5, -0.01, 0.046),
      new THREE.Vector3(-0.14, -1.11, 0.046),
      new THREE.Vector3(0, -1.18, 0.046),
      new THREE.Vector3(0.14, -1.11, 0.046),
      new THREE.Vector3(1.5, -0.01, 0.046),
    ]);
    this.flapTrimLine = new THREE.Line(this.flapTrimGeo, this.trimLineMat);
    this.flapPivot.add(this.flapTrimLine);

    this.bodyGroup.add(this.flapPivot);

    // 5. Satin sculpted wax-gold seal on flap tip
    this.goldMat = new THREE.MeshStandardMaterial({
      color: '#c99738',
      emissive: '#3d2806',
      emissiveIntensity: 0.08,
      metalness: 0.52,
      roughness: 0.42,
      envMapIntensity: 0.24,
      transparent: true,
      opacity: 1,
    });
    this.sealDiscGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.06, 28);
    this.sealDiscMesh = new THREE.Mesh(this.sealDiscGeo, this.goldMat);
    this.sealDiscMesh.rotation.x = Math.PI / 2;
    this.sealGroup.add(this.sealDiscMesh);

    this.sealRimGeo = new THREE.TorusGeometry(0.33, 0.026, 10, 32);
    this.sealRimMesh = new THREE.Mesh(this.sealRimGeo, this.goldMat);
    this.sealRimMesh.position.z = 0.025;
    this.sealGroup.add(this.sealRimMesh);

    // 6. Raised crisp emblem on the seal (star, snowflake, tree, heart, sparkle, crown)
    this.currentSealSymbol = resolveEnvelopeSealSymbol(envelopeSettings?.sealSymbol);
    this.sealStarGeo = createSealSymbolGeometry(this.currentSealSymbol);
    this.sealStarMat = new THREE.MeshStandardMaterial({
      color: '#fff4cf',
      emissive: glow.haloHex,
      emissiveIntensity: 0.14,
      metalness: 0.3,
      roughness: 0.32,
      envMapIntensity: 0.2,
      transparent: true,
      opacity: 1,
    });
    this.sealStarMesh = new THREE.Mesh(this.sealStarGeo, this.sealStarMat);
    this.sealStarMesh.position.z = 0.032;
    this.sealGroup.add(this.sealStarMesh);

    // Restrained warm halo behind the seal only (prevents white blowout across the paper)
    this.sealHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: glow.haloHex,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sealHaloSprite = new THREE.Sprite(this.sealHaloMat);
    this.sealHaloSprite.position.z = 0.048;
    this.sealHaloSprite.scale.set(0.95, 0.95, 1);
    this.sealGroup.add(this.sealHaloSprite);

    this.sealGroup.position.set(0, -0.14, 0.16);
    this.bodyGroup.add(this.sealGroup);

    this.group.add(this.bodyGroup);

    // 7. Dissolve burst particles
    this.burstOrigins = new Float32Array(this.burstCount * 3);
    this.burstVelocities = new Float32Array(this.burstCount * 3);
    const burstPos = new Float32Array(this.burstCount * 3);

    for (let i = 0; i < this.burstCount; i++) {
      const i3 = i * 3;
      const ox = (Math.random() - 0.5) * 2.8;
      const oy = (Math.random() - 0.5) * 1.8;
      const oz = (Math.random() - 0.5) * 0.25;
      this.burstOrigins[i3] = ox;
      this.burstOrigins[i3 + 1] = oy;
      this.burstOrigins[i3 + 2] = oz;
      burstPos[i3] = ox;
      burstPos[i3 + 1] = oy;
      burstPos[i3 + 2] = oz;

      const angle = Math.atan2(oy, ox) + (Math.random() - 0.5) * 0.7;
      const speed = 1.2 + Math.random() * 2.4;
      this.burstVelocities[i3] = Math.cos(angle) * speed;
      this.burstVelocities[i3 + 1] = Math.sin(angle) * speed + 0.45;
      this.burstVelocities[i3 + 2] = (Math.random() - 0.5) * 2.2;
    }

    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
    this.burstMat = new THREE.PointsMaterial({
      color: glow.hex,
      size: 0.28,
      map: glowTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    this.burstPoints.visible = false;
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);
    if (envelopeSettings) {
      this.setPaletteAndGlow(palette, glow, envelopeSettings);
    }
  }

  public setPaletteAndGlow(
    palette: CosmicPaletteConfig,
    glow: GlowColorConfig,
    envelopeSettings?: EnvelopeSettings,
  ): void {
    const customEnv = envelopeSettings?.envelopeColor;
    const rawBase = new THREE.Color(customEnv || palette.midColor);
    const baseLum = 0.2126 * rawBase.r + 0.7152 * rawBase.g + 0.0722 * rawBase.b;
    const calibratedFlap = calibratePaperColor(rawBase, 0.24);
    const calibratedBody = calibratedFlap.clone().multiplyScalar(0.86);
    const calibratedPocket = calibratedFlap.clone().multiplyScalar(0.72);

    // Give only dark velvet envelopes a subtle glow lift so folds stay readable at night
    const isDarkPaper = baseLum < 0.09;
    const darkLift = isDarkPaper ? calibratedFlap.clone().multiplyScalar(0.42) : new THREE.Color('#000000');

    this.bodyMat.color.copy(calibratedBody);
    this.bodyMat.emissive.copy(darkLift);
    this.bodyMat.emissiveIntensity = isDarkPaper ? 0.1 : 0;

    this.pocketMat.color.copy(calibratedPocket);
    this.pocketMat.emissive.copy(darkLift);
    this.pocketMat.emissiveIntensity = isDarkPaper ? 0.08 : 0;

    this.flapMat.color.copy(calibratedFlap);
    this.flapMat.emissive.copy(darkLift);
    this.flapMat.emissiveIntensity = isDarkPaper ? 0.12 : 0;

    const customSeal = envelopeSettings?.sealColor;
    const rawSeal = new THREE.Color(customSeal || '#EAB308');
    const calibratedSeal = calibrateSealColor(rawSeal, 0.34);
    const sealEmissive = calibratedSeal.clone().multiplyScalar(0.32);

    // High-contrast raised emblem (brighter warm/pearl highlight over deep satin wax seal)
    const sealLum = 0.2126 * calibratedSeal.r + 0.7152 * calibratedSeal.g + 0.0722 * calibratedSeal.b;
    const emblemColor =
      sealLum > 0.2
        ? calibratedSeal.clone().lerp(new THREE.Color('#2a1d14'), 0.62)
        : calibratedSeal.clone().lerp(new THREE.Color('#fff7dc'), 0.72);

    this.goldMat.color.copy(calibratedSeal);
    this.goldMat.emissive.copy(sealEmissive);
    this.goldMat.emissiveIntensity = 0.08;

    this.sealStarMat.color.copy(emblemColor);
    this.sealStarMat.emissive.copy(sealLum > 0.2 ? emblemColor : calibratedSeal);
    this.sealStarMat.emissiveIntensity = sealLum > 0.2 ? 0.05 : 0.14;

    this.trimLineMat.color.copy(
      baseLum > 0.35
        ? calibratedSeal.clone().multiplyScalar(0.62)
        : calibratedSeal.clone().lerp(new THREE.Color('#e8d39e'), 0.35),
    );
    this.creaseShadowMat.opacity = baseLum > 0.35 ? 0.34 : 0.42;

    this.sealHaloMat.color.copy(customSeal ? calibratedSeal : new THREE.Color(glow.haloHex));
    this.innerGlowMat.color.copy(customSeal ? calibratedSeal.clone().lerp(new THREE.Color('#ffffff'), 0.35) : new THREE.Color(glow.coreHex));
    this.burstMat.color.copy(customSeal ? rawSeal : new THREE.Color(glow.hex));

    const nextSymbol = resolveEnvelopeSealSymbol(envelopeSettings?.sealSymbol);
    if (nextSymbol !== this.currentSealSymbol) {
      this.currentSealSymbol = nextSymbol;
      const oldGeo = this.sealStarGeo;
      this.sealStarGeo = createSealSymbolGeometry(nextSymbol);
      this.sealStarMesh.geometry = this.sealStarGeo;
      oldGeo.dispose();
    }
  }

  public setHovered(hovered: boolean): void {
    this.isHovered = hovered;
  }

  public setSealedScale(scale: number): void {
    this.sealedScale = Math.max(0.22, Math.min(1.5, scale));
    if (this.state === 'sealed') {
      this.group.scale.setScalar(this.sealedScale);
    }
  }

  public setSealedOffsetY(offsetY: number): void {
    this.sealedOffsetY = Math.max(-1.2, Math.min(1.2, offsetY));
    if (this.state === 'sealed') {
      this.group.position.y = this.sealedOffsetY;
    }
  }

  public getHitMeshes(): THREE.Object3D[] {
    return [this.baseMesh, this.pocketMesh, this.flapMesh, this.sealDiscMesh];
  }

  public resetSealed(): void {
    this.state = 'sealed';
    this.openProgress = 0;
    this.group.visible = true;
    this.group.position.set(0, this.sealedOffsetY, 0);
    this.group.rotation.set(0, 0, 0);
    this.group.scale.setScalar(this.sealedScale);
    this.bodyGroup.visible = true;
    this.bodyGroup.scale.setScalar(1);
    this.flapPivot.rotation.x = 0;
    this.sealGroup.position.set(0, -0.14, 0.16);
    this.sealGroup.scale.setScalar(1);
    this.sealGroup.rotation.z = 0;
    this.bodyMat.opacity = 1;
    this.pocketMat.opacity = 1;
    this.flapMat.opacity = 1;
    this.trimLineMat.opacity = 0.58;
    this.creaseShadowMat.opacity = 0.32;
    this.goldMat.opacity = 1;
    this.sealStarMat.opacity = 1;
    this.sealHaloMat.opacity = 0.18;
    this.innerGlowMat.opacity = 0;
    this.burstPoints.visible = false;
    this.burstMat.opacity = 0;
  }

  public startOpening(): void {
    if (this.state === 'sealed') {
      this.state = 'opening';
      this.openProgress = 0;
      this.burstPoints.visible = true;
    }
  }

  public startFinaleAppear(): void {
    this.state = 'finaleOpening';
    this.openProgress = 0;
    this.group.visible = false;
    this.group.position.set(0, -2.55, 4.9);
    this.group.rotation.set(0.08, 0, 0);
    this.group.scale.setScalar(0.56);
    this.bodyGroup.visible = true;
    this.bodyGroup.scale.setScalar(1);
    this.flapPivot.rotation.x = 0;
    this.sealGroup.position.set(0, -0.14, 0.16);
    this.sealGroup.scale.setScalar(1);
    this.sealGroup.rotation.z = 0;
    this.bodyMat.opacity = 0;
    this.pocketMat.opacity = 0;
    this.flapMat.opacity = 0;
    this.trimLineMat.opacity = 0;
    this.creaseShadowMat.opacity = 0;
    this.goldMat.opacity = 0;
    this.sealStarMat.opacity = 0;
    this.sealHaloMat.opacity = 0;
    this.innerGlowMat.opacity = 0;
    this.burstPoints.visible = true;
    this.burstMat.opacity = 0;
  }

  public hideImmediately(): void {
    this.state = 'hidden';
    this.group.visible = false;
  }

  /**
   * Drives envelope animation from sealed idle -> seal ignition -> flap open -> dissolve into particles,
   * or during finale reveal -> smooth reappearance in lower-center foreground -> flap opening for the paper letter.
   */
  public update(
    elapsed: number,
    dt: number,
    choreographySec: number,
    reducedMotion: boolean,
  ): void {
    if (this.state === 'hidden') return;

    if (this.state === 'finaleOpening') {
      // Appears at 0..0.75s, opens flap at 0.75..1.85s, softly dissolves into emerging paper letter at 1.9..2.6s
      if (choreographySec <= 0.02) {
        this.group.visible = false;
        return;
      }
      this.group.visible = true;
      const enterP = THREE.MathUtils.clamp(choreographySec / 0.75, 0, 1);
      const enterEase = 1 - Math.pow(1 - enterP, 3);
      const sealP = THREE.MathUtils.clamp((choreographySec - 0.35) / 0.75, 0, 1);
      const flapP = THREE.MathUtils.clamp((choreographySec - 0.75) / 1.05, 0, 1);
      const handoffFadeP = THREE.MathUtils.clamp((choreographySec - 2.05) / 0.65, 0, 1);

      this.group.position.set(
        0,
        THREE.MathUtils.lerp(-2.6, -1.35, enterEase),
        THREE.MathUtils.lerp(4.2, 5.4, enterEase),
      );
      this.group.rotation.set(0.12, Math.sin(elapsed * 0.9) * 0.05, 0);
      this.group.scale.setScalar(0.56 * (0.85 + enterEase * 0.15 + handoffFadeP * 0.08));

      const baseOpacity = enterEase * (1 - handoffFadeP);
      this.bodyMat.opacity = baseOpacity;
      this.pocketMat.opacity = baseOpacity;
      this.flapMat.opacity = baseOpacity;
      this.trimLineMat.opacity = baseOpacity * 0.58;
      this.creaseShadowMat.opacity = baseOpacity * 0.32;
      this.goldMat.opacity = baseOpacity;
      this.sealStarMat.opacity = baseOpacity;

      const sealEase = 1 - Math.pow(1 - sealP, 3);
      this.sealGroup.rotation.z = sealEase * Math.PI * 0.65;
      this.sealGroup.position.z = 0.16 + sealEase * 0.36;
      this.sealGroup.scale.setScalar(1 + sealEase * 0.2);
      this.sealStarMat.emissiveIntensity = 0.14 + sealEase * 0.85;
      this.sealHaloMat.opacity = Math.max(0, baseOpacity * (0.2 + sealEase * 0.26));

      const flapEase = 1 - Math.pow(1 - flapP, 3);
      this.flapPivot.rotation.x = -flapEase * Math.PI * 0.85;

      const glowBell = Math.sin(
        THREE.MathUtils.clamp((choreographySec - 0.75) / 1.8, 0, 1) * Math.PI,
      );
      this.innerGlowMat.opacity = glowBell * 0.58 * (1 - handoffFadeP * 0.7);
      this.innerGlowSprite.scale.setScalar(2.2 + glowBell * 1.8);

      if (choreographySec >= 2.75) {
        this.state = 'hidden';
        this.group.visible = false;
      }
      return;
    }

    if (this.state === 'sealed') {
      if (!reducedMotion) {
        this.group.position.y = this.sealedOffsetY + Math.sin(elapsed * 1.45) * 0.08;
        this.group.rotation.y = Math.sin(elapsed * 0.7) * 0.12;
        this.group.rotation.x = Math.cos(elapsed * 0.85) * 0.05;
        this.sealStarMesh.rotation.z = Math.sin(elapsed * 0.9) * 0.04;
      } else {
        this.group.position.y = this.sealedOffsetY;
        this.sealStarMesh.rotation.z = 0;
      }

      const targetScale = this.isHovered ? 1.05 : 1.0;
      const nextScale = THREE.MathUtils.lerp(
        this.bodyGroup.scale.x,
        targetScale,
        1 - Math.exp(-8 * dt),
      );
      this.bodyGroup.scale.setScalar(nextScale);

      const pulse = reducedMotion ? 1 : 0.88 + 0.12 * Math.sin(elapsed * 2.2);
      this.sealHaloMat.opacity = (this.isHovered ? 0.3 : 0.18) * pulse;
      const hSize = (this.isHovered ? 1.18 : 0.95) * pulse;
      this.sealHaloSprite.scale.set(hSize, hSize, 1);
      return;
    }

    // State === 'opening':
    const sealP = THREE.MathUtils.clamp(choreographySec / 1.25, 0, 1);
    const flapP = THREE.MathUtils.clamp((choreographySec - 0.9) / 1.2, 0, 1);
    const dissolveP = THREE.MathUtils.clamp((choreographySec - 1.55) / 1.65, 0, 1);

    this.group.position.y = THREE.MathUtils.lerp(this.group.position.y, 0, 1 - Math.exp(-6 * dt));
    this.group.rotation.x = THREE.MathUtils.lerp(this.group.rotation.x, 0.08, 1 - Math.exp(-5 * dt));
    this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, 0, 1 - Math.exp(-5 * dt));

    // Seal ignition & lift
    const sealEase = 1 - Math.pow(1 - sealP, 3);
    this.sealGroup.rotation.z = sealEase * Math.PI * 0.75;
    this.sealGroup.position.z = 0.16 + sealEase * 0.42;
    this.sealGroup.scale.setScalar(1 + sealEase * 0.25);
    this.sealStarMat.emissiveIntensity = 0.14 + sealEase * 0.95;
    this.sealHaloMat.opacity = Math.max(0, (1 - dissolveP) * (0.22 + sealEase * 0.3));
    this.sealHaloSprite.scale.setScalar(1.0 + sealEase * 0.9);

    // Flap opening
    const flapEase = 1 - Math.pow(1 - flapP, 3);
    this.flapPivot.rotation.x = -flapEase * Math.PI * 0.82;

    // Inner light swell
    const glowBell = Math.sin(THREE.MathUtils.clamp((choreographySec - 0.8) / 2.2, 0, 1) * Math.PI);
    this.innerGlowMat.opacity = glowBell * 0.62;
    this.innerGlowSprite.scale.setScalar(2.3 + glowBell * 1.9);

    // Body fade & particle burst
    const bodyFade = 1 - dissolveP;
    this.bodyMat.opacity = bodyFade;
    this.pocketMat.opacity = bodyFade;
    this.flapMat.opacity = bodyFade;
    this.trimLineMat.opacity = bodyFade * 0.58;
    this.creaseShadowMat.opacity = bodyFade * 0.32;
    this.goldMat.opacity = bodyFade;
    this.sealStarMat.opacity = bodyFade;
    this.bodyGroup.scale.setScalar(1 + dissolveP * 0.14);

    if (dissolveP > 0) {
      const posAttr = this.burstGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < this.burstCount; i++) {
        const i3 = i * 3;
        const t = dissolveP * 1.9;
        arr[i3] = this.burstOrigins[i3] + this.burstVelocities[i3] * t;
        arr[i3 + 1] = this.burstOrigins[i3 + 1] + this.burstVelocities[i3 + 1] * t;
        arr[i3 + 2] = this.burstOrigins[i3 + 2] + this.burstVelocities[i3 + 2] * t;
      }
      posAttr.needsUpdate = true;
      this.burstMat.opacity = Math.sin(dissolveP * Math.PI) * 0.95;
    }

    if (choreographySec >= 3.35) {
      this.state = 'hidden';
      this.group.visible = false;
    }
  }

  public dispose(): void {
    this.baseGeo.dispose();
    this.pocketGeo.dispose();
    this.flapGeo.dispose();
    this.pocketTrimGeo.dispose();
    this.flapTrimGeo.dispose();
    this.flapShadowGeo.dispose();
    this.sealDiscGeo.dispose();
    this.sealRimGeo.dispose();
    this.sealStarGeo.dispose();
    this.burstGeo.dispose();

    this.paperAlbedoTex.dispose();
    this.paperRoughTex.dispose();

    this.bodyMat.dispose();
    this.pocketMat.dispose();
    this.flapMat.dispose();
    this.trimLineMat.dispose();
    this.creaseShadowMat.dispose();
    this.goldMat.dispose();
    this.sealStarMat.dispose();
    this.sealHaloMat.dispose();
    this.innerGlowMat.dispose();
    this.burstMat.dispose();
  }
}
