import * as THREE from 'three';
import type { HolidayBackdropId } from '../types/project';

export interface HolidayBackdropTextures {
  glow: THREE.Texture;
  cloud: THREE.Texture;
  snowflake: THREE.Texture;
  softFlake: THREE.Texture;
  diamond: THREE.Texture;
  bokehOrb: THREE.Texture;
}

interface DriftingParticleLayer {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.PointsMaterial;
  base: Float32Array;
  speeds: Float32Array;
  phases: Float32Array;
  sway: Float32Array;
  spreadX: number;
  spreadY: number;
  spreadZ: number;
  windX: number;
  rise: boolean;
}

interface BokehOrbSlot {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseScale: number;
  baseOpacity: number;
  speed: number;
  driftY: number;
  phase: number;
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Modular, zero-GC animated 3D background system for New Year themes:
 * - aurora_ribbons: shimmering northern lights curtains over polar midnight sky
 * - snowfall: three parallax layers of calm drifting winter snowflakes
 * - blizzard: sweeping diagonal snow gusts, sparkling frost dust & icy edge mist
 * - bokeh: velvet holiday night filled with warm glowing out-of-focus fairy light orbs
 */
export class HolidayBackdrop {
  public readonly group = new THREE.Group();

  private activeId: HolidayBackdropId = 'none';
  private readonly lowPerformance: boolean;

  // Per-mode sub-groups so switching toggles visibility cleanly with zero allocations
  private readonly auroraGroup = new THREE.Group();
  private readonly snowfallGroup = new THREE.Group();
  private readonly blizzardGroup = new THREE.Group();
  private readonly bokehGroup = new THREE.Group();

  // Aurora shader curtains
  private auroraMaterials: THREE.ShaderMaterial[] = [];
  private auroraSkyMat!: THREE.ShaderMaterial;

  // Snowfall / Blizzard particle layers
  private snowLayers: DriftingParticleLayer[] = [];
  private blizzardLayers: DriftingParticleLayer[] = [];
  private frostSprites: { sprite: THREE.Sprite; mat: THREE.SpriteMaterial; phase: number; baseX: number; baseY: number }[] = [];

  // Bokeh orbs & golden shimmer dust
  private bokehOrbs: BokehOrbSlot[] = [];
  private bokehDustLayer!: DriftingParticleLayer;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(textures: HolidayBackdropTextures, lowPerformance: boolean) {
    this.lowPerformance = lowPerformance;
    this.group.visible = false;

    this.buildAuroraMode();
    this.buildSnowfallMode(textures);
    this.buildBlizzardMode(textures);
    this.buildBokehMode(textures);

    this.group.add(this.auroraGroup);
    this.group.add(this.snowfallGroup);
    this.group.add(this.blizzardGroup);
    this.group.add(this.bokehGroup);
  }

  private createSkyDome(
    topHex: string,
    midHex: string,
    bottomHex: string,
    glowHex: string,
    glowStrength = 0.22,
  ): THREE.ShaderMaterial {
    const geo = new THREE.SphereGeometry(92, 32, 20);
    this.geometries.push(geo);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uTop: { value: new THREE.Color(topHex) },
        uMid: { value: new THREE.Color(midHex) },
        uBottom: { value: new THREE.Color(bottomHex) },
        uGlow: { value: new THREE.Color(glowHex) },
        uGlowStrength: { value: glowStrength },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBottom;
        uniform vec3 uGlow;
        uniform float uGlowStrength;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = h < 0.5
            ? mix(uBottom, uMid, smoothstep(0.0, 0.5, h))
            : mix(uMid, uTop, smoothstep(0.5, 1.0, h));
          float band = exp(-pow((vDir.y - 0.14 + sin(vDir.x * 2.2 + uTime * 0.18) * 0.05) * 3.2, 2.0));
          col += uGlow * band * uGlowStrength;
          float vignette = mix(0.68, 1.0, 1.0 - smoothstep(0.28, 0.96, abs(vDir.y)));
          gl_FragColor = vec4(col * vignette, 1.0);
        }
      `,
    });
    this.materials.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = -10;
    return Object.assign(mat, { _mesh: mesh }) as THREE.ShaderMaterial & { _mesh: THREE.Mesh };
  }

  private buildAuroraMode(): void {
    const skyHolder = this.createSkyDome('#020714', '#061c2e', '#040a18', '#0d9488', 0.24) as THREE.ShaderMaterial & { _mesh: THREE.Mesh };
    this.auroraSkyMat = skyHolder;
    this.auroraGroup.add(skyHolder._mesh);

    // 3 curved, sweeping Northern Lights ribbon curtains behind the constellation
    const ribbonSpecs = [
      {
        y: 2.2,
        z: -24,
        width: 48,
        height: 15,
        tiltZ: -0.09,
        colorA: '#10b981',
        colorB: '#22d3ee',
        colorC: '#8b5cf6',
        speed: 0.26,
        phase: 0.2,
        opacity: 0.58,
      },
      {
        y: 4.8,
        z: -31,
        width: 56,
        height: 17,
        tiltZ: 0.06,
        colorA: '#2dd4bf',
        colorB: '#38bdf8',
        colorC: '#c084fc',
        speed: 0.21,
        phase: 2.4,
        opacity: 0.44,
      },
      {
        y: -0.6,
        z: -38,
        width: 62,
        height: 14,
        tiltZ: -0.04,
        colorA: '#34d399',
        colorB: '#06b6d4',
        colorC: '#6366f1',
        speed: 0.17,
        phase: 4.5,
        opacity: 0.34,
      },
    ];

    for (const spec of ribbonSpecs) {
      const geo = new THREE.PlaneGeometry(spec.width, spec.height, 44, 10);
      this.geometries.push(geo);

      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: spec.phase },
          uSpeed: { value: spec.speed },
          uOpacity: { value: spec.opacity },
          uColorA: { value: new THREE.Color(spec.colorA) },
          uColorB: { value: new THREE.Color(spec.colorB) },
          uColorC: { value: new THREE.Color(spec.colorC) },
        },
        vertexShader: `
          uniform float uTime;
          uniform float uPhase;
          uniform float uSpeed;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float wave1 = sin(p.x * 0.11 + uTime * uSpeed + uPhase) * 2.4;
            float wave2 = cos(p.x * 0.21 - uTime * uSpeed * 0.72 + uPhase * 1.4) * 1.1;
            p.z += (wave1 + wave2) * (0.45 + vUv.y * 0.55);
            p.y += sin(p.x * 0.08 + uTime * uSpeed * 0.55 + uPhase) * 1.35;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uPhase;
          uniform float uSpeed;
          uniform float uOpacity;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform vec3 uColorC;
          varying vec2 vUv;
          void main() {
            float xEdge = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
            float yBottom = smoothstep(0.04, 0.26, vUv.y);
            float yTop = 1.0 - smoothstep(0.35, 1.0, vUv.y);
            float rays =
              0.52 +
              0.30 * sin(vUv.x * 34.0 + uTime * uSpeed * 1.4 + uPhase * 2.0) +
              0.18 * sin(vUv.x * 68.0 - uTime * uSpeed * 2.1 + uPhase);
            float shimmer = 0.78 + 0.22 * sin(vUv.x * 11.0 + uTime * 0.8 + uPhase);
            float alpha = xEdge * yBottom * yTop * rays * shimmer * uOpacity;
            vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.65, vUv.y));
            col = mix(col, uColorC, smoothstep(0.55, 0.96, vUv.y));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      this.materials.push(mat);
      this.auroraMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, spec.y, spec.z);
      mesh.rotation.z = spec.tiltZ;
      mesh.renderOrder = -7;
      this.auroraGroup.add(mesh);
    }

    this.auroraGroup.visible = false;
  }

  private createParticleLayer(opts: {
    seed: number;
    count: number;
    texture: THREE.Texture;
    size: number;
    opacity: number;
    spreadX: number;
    spreadY: number;
    spreadZ: number;
    zOffset: number;
    speedMin: number;
    speedMax: number;
    windX: number;
    colors: string[];
    rise?: boolean;
    blending?: THREE.Blending;
    renderOrder?: number;
  }): DriftingParticleLayer {
    const rand = seeded(opts.seed);
    const positions = new Float32Array(opts.count * 3);
    const base = new Float32Array(opts.count * 3);
    const speeds = new Float32Array(opts.count);
    const phases = new Float32Array(opts.count);
    const sway = new Float32Array(opts.count);
    const colors = new Float32Array(opts.count * 3);
    const tmp = new THREE.Color();

    for (let i = 0; i < opts.count; i++) {
      const i3 = i * 3;
      const x = (rand() - 0.5) * opts.spreadX;
      const y = (rand() - 0.5) * opts.spreadY;
      const z = opts.zOffset + (rand() - 0.5) * opts.spreadZ;
      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;
      base[i3] = x;
      base[i3 + 1] = y;
      base[i3 + 2] = z;
      speeds[i] = opts.speedMin + rand() * (opts.speedMax - opts.speedMin);
      phases[i] = rand() * Math.PI * 2;
      sway[i] = 0.25 + rand() * 0.75;

      tmp.set(opts.colors[Math.floor(rand() * opts.colors.length)]);
      const b = 0.72 + rand() * 0.28;
      colors[i3] = tmp.r * b;
      colors[i3 + 1] = tmp.g * b;
      colors[i3 + 2] = tmp.b * b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometries.push(geo);

    const mat = new THREE.PointsMaterial({
      map: opts.texture,
      size: opts.size,
      vertexColors: true,
      transparent: true,
      opacity: opts.opacity,
      blending: opts.blending ?? THREE.NormalBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.materials.push(mat);

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = opts.renderOrder ?? -6;

    return {
      points,
      geo,
      mat,
      base,
      speeds,
      phases,
      sway,
      spreadX: opts.spreadX,
      spreadY: opts.spreadY,
      spreadZ: opts.spreadZ,
      windX: opts.windX,
      rise: Boolean(opts.rise),
    };
  }

  private buildSnowfallMode(textures: HolidayBackdropTextures): void {
    const sky = this.createSkyDome('#050c1d', '#0e2242', '#061022', '#7dd3fc', 0.16) as THREE.ShaderMaterial & { _mesh: THREE.Mesh };
    this.snowfallGroup.add(sky._mesh);

    const mul = this.lowPerformance ? 0.55 : 1;
    // Far fine powder
    const far = this.createParticleLayer({
      seed: 101,
      count: Math.round(160 * mul),
      texture: textures.softFlake,
      size: 0.22,
      opacity: 0.58,
      spreadX: 34,
      spreadY: 22,
      spreadZ: 12,
      zOffset: -18,
      speedMin: 0.45,
      speedMax: 0.95,
      windX: 0.16,
      colors: ['#e0f2fe', '#ffffff', '#bae6fd'],
      blending: THREE.AdditiveBlending,
      renderOrder: -7,
    });
    // Mid crisp snowflakes
    const mid = this.createParticleLayer({
      seed: 202,
      count: Math.round(92 * mul),
      texture: textures.snowflake,
      size: 0.52,
      opacity: 0.78,
      spreadX: 28,
      spreadY: 20,
      spreadZ: 10,
      zOffset: -9,
      speedMin: 0.75,
      speedMax: 1.45,
      windX: 0.28,
      colors: ['#ffffff', '#e0f2fe', '#dbeafe'],
      blending: THREE.AdditiveBlending,
      renderOrder: -5,
    });
    // Sparse large foreground soft flakes
    const near = this.createParticleLayer({
      seed: 303,
      count: Math.round(30 * mul),
      texture: textures.softFlake,
      size: 0.85,
      opacity: 0.34,
      spreadX: 22,
      spreadY: 16,
      spreadZ: 6,
      zOffset: 3.5,
      speedMin: 1.05,
      speedMax: 1.75,
      windX: 0.35,
      colors: ['#f8fafc', '#e0f2fe'],
      blending: THREE.AdditiveBlending,
      renderOrder: -2,
    });

    this.snowLayers.push(far, mid, near);
    this.snowfallGroup.add(far.points, mid.points, near.points);
    this.snowfallGroup.visible = false;
  }

  private buildBlizzardMode(textures: HolidayBackdropTextures): void {
    const sky = this.createSkyDome('#071326', '#153456', '#0a1d36', '#67e8f9', 0.24) as THREE.ShaderMaterial & { _mesh: THREE.Mesh };
    this.blizzardGroup.add(sky._mesh);

    const mul = this.lowPerformance ? 0.55 : 1;
    // Fast angled sweeping snow gusts
    const gusts = this.createParticleLayer({
      seed: 404,
      count: Math.round(210 * mul),
      texture: textures.softFlake,
      size: 0.28,
      opacity: 0.7,
      spreadX: 36,
      spreadY: 22,
      spreadZ: 14,
      zOffset: -12,
      speedMin: 2.0,
      speedMax: 3.4,
      windX: 2.8,
      colors: ['#f0f9ff', '#bae6fd', '#ffffff', '#cffafe'],
      blending: THREE.AdditiveBlending,
      renderOrder: -6,
    });
    // Swirling crystal snowflakes
    const crystals = this.createParticleLayer({
      seed: 505,
      count: Math.round(85 * mul),
      texture: textures.snowflake,
      size: 0.58,
      opacity: 0.85,
      spreadX: 30,
      spreadY: 20,
      spreadZ: 10,
      zOffset: -6,
      speedMin: 1.5,
      speedMax: 2.6,
      windX: 2.1,
      colors: ['#ffffff', '#e0f2fe', '#a5f3fc'],
      blending: THREE.AdditiveBlending,
      renderOrder: -4,
    });
    // Ice diamond sparks twinkling in the wind
    const sparkles = this.createParticleLayer({
      seed: 606,
      count: Math.round(64 * mul),
      texture: textures.diamond,
      size: 0.42,
      opacity: 0.72,
      spreadX: 26,
      spreadY: 18,
      spreadZ: 8,
      zOffset: -4,
      speedMin: 0.9,
      speedMax: 1.8,
      windX: 1.6,
      colors: ['#cffafe', '#ffffff', '#7dd3fc'],
      blending: THREE.AdditiveBlending,
      renderOrder: -3,
    });

    this.blizzardLayers.push(gusts, crystals, sparkles);
    this.blizzardGroup.add(gusts.points, crystals.points, sparkles.points);

    // Subtle frosty mist framing the outer edges (keeps center crystal-clear!)
    const frostSpecs = [
      { x: -13.5, y: 7.5, z: -15, scale: 20, color: '#bae6fd', opacity: 0.14 },
      { x: 13.5, y: 6.5, z: -16, scale: 21, color: '#a5f3fc', opacity: 0.13 },
      { x: -12.5, y: -7.5, z: -14, scale: 22, color: '#e0f2fe', opacity: 0.16 },
      { x: 13.0, y: -7.0, z: -14, scale: 21, color: '#bae6fd', opacity: 0.15 },
    ];
    frostSpecs.forEach((fs, idx) => {
      const mat = new THREE.SpriteMaterial({
        map: textures.cloud,
        color: fs.color,
        transparent: true,
        opacity: fs.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.materials.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(fs.x, fs.y, fs.z);
      sprite.scale.set(fs.scale, fs.scale * 0.78, 1);
      sprite.renderOrder = -7;
      this.blizzardGroup.add(sprite);
      this.frostSprites.push({ sprite, mat, phase: idx * 1.7, baseX: fs.x, baseY: fs.y });
    });

    this.blizzardGroup.visible = false;
  }

  private buildBokehMode(textures: HolidayBackdropTextures): void {
    const sky = this.createSkyDome('#12060c', '#260e16', '#100807', '#d97706', 0.22) as THREE.ShaderMaterial & { _mesh: THREE.Mesh };
    this.bokehGroup.add(sky._mesh);

    const rand = seeded(707);
    const orbCount = this.lowPerformance ? 18 : 30;
    const palette = ['#fbbf24', '#fcd34d', '#f59e0b', '#fed7aa', '#fda4af', '#fde68a'];

    for (let i = 0; i < orbCount; i++) {
      const isBack = i < orbCount * 0.65;
      const baseX = (rand() - 0.5) * (isBack ? 32 : 24);
      const baseY = (rand() - 0.5) * 19;
      const baseZ = isBack ? -18 - rand() * 14 : -9 - rand() * 6;
      const baseScale = isBack ? 3.4 + rand() * 5.2 : 2.1 + rand() * 3.0;
      const baseOpacity = isBack ? 0.14 + rand() * 0.18 : 0.12 + rand() * 0.14;

      const mat = new THREE.SpriteMaterial({
        map: textures.bokehOrb,
        color: palette[Math.floor(rand() * palette.length)],
        transparent: true,
        opacity: baseOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.materials.push(mat);

      const sprite = new THREE.Sprite(mat);
      sprite.position.set(baseX, baseY, baseZ);
      sprite.scale.set(baseScale, baseScale, 1);
      sprite.renderOrder = isBack ? -7 : -5;
      this.bokehGroup.add(sprite);

      this.bokehOrbs.push({
        sprite,
        mat,
        baseX,
        baseY,
        baseZ,
        baseScale,
        baseOpacity,
        speed: 0.22 + rand() * 0.32,
        driftY: 0.3 + rand() * 0.45,
        phase: rand() * Math.PI * 2,
      });
    }

    // Fine warm rising golden fairy embers
    this.bokehDustLayer = this.createParticleLayer({
      seed: 808,
      count: this.lowPerformance ? 65 : 130,
      texture: textures.glow,
      size: 0.22,
      opacity: 0.68,
      spreadX: 28,
      spreadY: 18,
      spreadZ: 12,
      zOffset: -8,
      speedMin: 0.28,
      speedMax: 0.68,
      windX: 0.08,
      rise: true,
      colors: ['#fde68a', '#fbbf24', '#fed7aa', '#ffffff'],
      blending: THREE.AdditiveBlending,
      renderOrder: -4,
    });
    this.bokehGroup.add(this.bokehDustLayer.points);
    this.bokehGroup.visible = false;
  }

  public setBackdrop(id: HolidayBackdropId): void {
    this.activeId = id;
    const active = id !== 'none';
    this.group.visible = active;
    this.auroraGroup.visible = id === 'aurora_ribbons';
    this.snowfallGroup.visible = id === 'snowfall';
    this.blizzardGroup.visible = id === 'blizzard';
    this.bokehGroup.visible = id === 'bokeh';
  }

  private updateLayer(
    layer: DriftingParticleLayer,
    elapsed: number,
    dt: number,
    reducedMotion: boolean,
  ): void {
    const posAttr = layer.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const motion = reducedMotion ? 0.12 : 1;
    const halfX = layer.spreadX * 0.5;
    const halfY = layer.spreadY * 0.5;
    const count = layer.speeds.length;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const spd = layer.speeds[i] * motion;
      const ph = layer.phases[i];

      let y = arr[i3 + 1] + (layer.rise ? spd : -spd) * dt;
      if (!layer.rise && y < -halfY) y += layer.spreadY;
      if (layer.rise && y > halfY) y -= layer.spreadY;

      let x = arr[i3] + (layer.windX * motion + Math.sin(elapsed * 0.75 + ph) * layer.sway[i] * 0.45 * motion) * dt;
      if (x > halfX) x -= layer.spreadX;
      if (x < -halfX) x += layer.spreadX;

      arr[i3] = x;
      arr[i3 + 1] = y;
      arr[i3 + 2] = layer.base[i3 + 2] + Math.cos(elapsed * 0.5 + ph) * 0.28 * motion;
    }
    posAttr.needsUpdate = true;
  }

  public update(elapsed: number, dt: number, reducedMotion: boolean): void {
    if (this.activeId === 'none') return;
    const t = reducedMotion ? elapsed * 0.14 : elapsed;

    if (this.activeId === 'aurora_ribbons') {
      this.auroraSkyMat.uniforms.uTime.value = t;
      for (const m of this.auroraMaterials) {
        m.uniforms.uTime.value = t;
      }
      return;
    }

    if (this.activeId === 'snowfall') {
      for (const layer of this.snowLayers) {
        this.updateLayer(layer, t, dt, reducedMotion);
      }
      return;
    }

    if (this.activeId === 'blizzard') {
      for (const layer of this.blizzardLayers) {
        this.updateLayer(layer, t, dt, reducedMotion);
      }
      for (const fs of this.frostSprites) {
        const pulse = 0.85 + 0.15 * Math.sin(t * 0.55 + fs.phase);
        fs.sprite.position.x = fs.baseX + Math.sin(t * 0.35 + fs.phase) * 0.85;
        fs.sprite.position.y = fs.baseY + Math.cos(t * 0.28 + fs.phase) * 0.45;
        fs.mat.opacity = 0.14 * pulse;
      }
      return;
    }

    if (this.activeId === 'bokeh') {
      for (const orb of this.bokehOrbs) {
        const breath = 0.88 + 0.16 * Math.sin(t * orb.speed * 1.6 + orb.phase);
        orb.sprite.scale.setScalar(orb.baseScale * breath);
        orb.sprite.position.x = orb.baseX + Math.sin(t * orb.speed * 0.5 + orb.phase) * 0.75;
        orb.sprite.position.y = orb.baseY + Math.cos(t * orb.speed * 0.42 + orb.phase) * orb.driftY;
        orb.mat.opacity = orb.baseOpacity * (0.76 + 0.28 * Math.sin(t * orb.speed * 1.3 + orb.phase));
      }
      this.updateLayer(this.bokehDustLayer, t, dt, reducedMotion);
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
