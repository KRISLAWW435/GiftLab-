import * as THREE from 'three';
import type { CompositionPresetId, ConstellationStar } from '../types/project';

/**
 * Deterministic 3D conical spiral shared between ShapeBackdrop (decorative stardust, snowflakes,
 * diamonds, bokeh orbs, and golden sparkles) and paletteConfig/ConstellationEngine.
 *
 * Local normalized coords:
 *   y goes from -1.0 (wide bottom start) to +1.0 (exact centered apex x = 0, z = 0).
 *   t in [0, 1] climbs 4.35 turns gracefully up the cone.
 */
export const TREE_SPIRAL_TURNS = 4.35;

export function sampleNormalizedTreeSpiral(tRaw: number): {
  x: number;
  y: number;
  z: number;
  radius: number;
  angle: number;
} {
  const t = Math.max(0, Math.min(1, tRaw));
  const y = -1.0 + t * 2.0;
  // Converge cleanly to exact (0, +1, 0) at the apex so the crown star sits dead-center
  const radius = Math.pow(1 - t, 0.96) * 0.98;
  const angle = Math.PI * 1.12 + t * TREE_SPIRAL_TURNS * Math.PI * 2;
  return {
    x: Math.cos(angle) * radius,
    y,
    z: Math.sin(angle) * radius,
    radius,
    angle,
  };
}

/** Deterministic PRNG so the spiral tree always looks art-directed and balanced */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SparkLayer {
  geo: THREE.BufferGeometry;
  mat: THREE.PointsMaterial;
  points: THREE.Points;
  spiralTs: Float32Array;
  baseColors: Float32Array;
  phases: Float32Array;
  speeds: Float32Array;
  baseOpacity: number;
}

const _tmpColor = new THREE.Color();

/**
 * Deterministic 6-armed dendritic snowflake crystal sampler in normalized local coords.
 * Radius r lives in [0, 1] around the exact center hub (0, 0, 0), with gentle 3D crystal thickness.
 * Produces 6 primary arms, an inner hexagonal crystal bridge, primary chevrons, secondary fern twigs,
 * and delicate diamond arm tips so micro-stars and snowflakes trace an unmistakable snowflake.
 */
function sampleNormalizedSnowflakePoint(rng: () => number): {
  x: number;
  y: number;
  z: number;
  rNorm: number;
} {
  const armIdx = Math.floor(rng() * 6);
  const armAngle = (armIdx / 6) * Math.PI * 2 + Math.PI / 2;
  const cosA = Math.cos(armAngle);
  const sinA = Math.sin(armAngle);
  const pick = rng();

  let lx = 0;
  let ly = 0;

  if (pick < 0.34) {
    // Main crystalline spine from hub to tip (slightly denser toward outer crystal silhouette)
    const u = Math.pow(rng(), 0.85) * 1.0;
    ly = u;
    lx = (rng() - 0.5) * 0.035;
  } else if (pick < 0.54) {
    // Inner hexagonal crystal ring connecting adjacent arms at r = 0.34
    const nextAngle = ((armIdx + 1) / 6) * Math.PI * 2 + Math.PI / 2;
    const t = rng();
    const ringR = 0.34;
    const wx = Math.cos(armAngle) * ringR * (1 - t) + Math.cos(nextAngle) * ringR * t;
    const wy = Math.sin(armAngle) * ringR * (1 - t) + Math.sin(nextAngle) * ringR * t;
    const rNorm = Math.min(1, Math.hypot(wx, wy));
    const z = (rng() - 0.5) * 0.08 * (1 - rNorm * 0.4);
    return { x: wx, y: wy, z, rNorm };
  } else if (pick < 0.74) {
    // Primary symmetric chevron branches at r = 0.46 (±52°, length 0.27)
    const side = rng() < 0.5 ? -1 : 1;
    const u = rng() * 0.27;
    const brAng = (52 * Math.PI) / 180;
    lx = side * Math.sin(brAng) * u;
    ly = 0.46 + Math.cos(brAng) * u;
  } else if (pick < 0.9) {
    // Secondary fern twigs at r = 0.72 (±52°, length 0.22)
    const side = rng() < 0.5 ? -1 : 1;
    const u = rng() * 0.22;
    const brAng = (52 * Math.PI) / 180;
    lx = side * Math.sin(brAng) * u;
    ly = 0.72 + Math.cos(brAng) * u;
  } else {
    // Delicate upper diamond crown twigs near r = 0.86 (±42°, length 0.13)
    const side = rng() < 0.5 ? -1 : 1;
    const u = rng() * 0.13;
    const brAng = (42 * Math.PI) / 180;
    lx = side * Math.sin(brAng) * u;
    ly = 0.86 + Math.cos(brAng) * u;
  }

  // Rotate local (lx along perpendicular, ly along arm) into XY plane
  const x = lx * sinA + ly * cosA;
  const y = -lx * cosA + ly * sinA;
  const rNorm = Math.min(1, Math.hypot(x, y));
  const z = (rng() - 0.5) * 0.1 * (1 - rNorm * 0.35);
  return { x, y, z, rNorm };
}

export class ShapeBackdrop {
  public readonly group = new THREE.Group();

  private activeComposition: CompositionPresetId = 'free';
  private treeGroup = new THREE.Group();
  private layers: SparkLayer[] = [];

  // Radiant golden starburst anchored strictly at the exact apex (0, 1.0, 0)
  private crownBurstSprite!: THREE.Sprite;
  private crownBurstMat!: THREE.SpriteMaterial;
  private crownHaloSprite!: THREE.Sprite;
  private crownHaloMat!: THREE.SpriteMaterial;

  // Travelling bright golden comet head that climbs the spiral during reveal animation
  private cometSprite!: THREE.Sprite;
  private cometMat!: THREE.SpriteMaterial;

  // Pure crystalline dendritic snowflake group composed of micro-stars, snowflakes & diamonds
  private snowflakeGroup = new THREE.Group();
  private snowflakeLayers: SparkLayer[] = [];
  private snowCenterBurstSprite!: THREE.Sprite;
  private snowCenterBurstMat!: THREE.SpriteMaterial;
  private snowCenterHaloSprite!: THREE.Sprite;
  private snowCenterHaloMat!: THREE.SpriteMaterial;

  private revealProgress = 1;
  private cometActive = false;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    glowTex: THREE.Texture,
    sparkleTex?: THREE.Texture,
    crownBurstTex?: THREE.Texture,
    snowflakeTex?: THREE.Texture,
    diamondTex?: THREE.Texture,
  ) {
    const useSparkleTex = sparkleTex ?? glowTex;
    const useCrownTex = crownBurstTex ?? useSparkleTex;
    const useSnowflakeTex = snowflakeTex ?? useSparkleTex;
    const useDiamondTex = diamondTex ?? useSparkleTex;
    this.group.add(this.treeGroup);
    this.buildSpiralStarlightTree(
      glowTex,
      useSparkleTex,
      useCrownTex,
      useSnowflakeTex,
      useDiamondTex,
    );
    this.treeGroup.visible = false;

    this.group.add(this.snowflakeGroup);
    this.buildCrystallineSnowflake(
      glowTex,
      useSparkleTex,
      useCrownTex,
      useSnowflakeTex,
      useDiamondTex,
    );
    this.snowflakeGroup.visible = false;
  }

  private createParticleLayer(
    count: number,
    seed: number,
    size: number,
    tex: THREE.Texture,
    palette: string[],
    spreadR: number,
    spreadY: number,
    baseOpacity: number,
  ): SparkLayer {
    const rng = mulberry32(seed);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const baseColors = new Float32Array(count * 3);
    const spiralTs = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      // Slightly denser toward the wide lower spiral ribbon, converging symmetrically into the crown at t = 0.96
      const rawT = Math.pow(rng(), 0.78);
      const t = rawT * 0.95;
      spiralTs[i] = t;
      const p = sampleNormalizedTreeSpiral(t);

      const taperScale = 0.25 + (1 - t) * 0.85;
      const jr = (rng() - 0.5) * spreadR * taperScale;
      const jy = (rng() - 0.5) * spreadY * taperScale;
      const jt = (rng() - 0.5) * 0.2;
      const ang = p.angle + jt;
      const r = Math.max(0.01, p.radius + jr);

      positions[i3] = Math.cos(ang) * r;
      positions[i3 + 1] = p.y + jy;
      positions[i3 + 2] = Math.sin(ang) * r;

      phases[i] = rng() * Math.PI * 2;
      speeds[i] = 1.9 + rng() * 2.8;

      const hex = palette[Math.floor(rng() * palette.length)];
      _tmpColor.set(hex);
      baseColors[i3] = _tmpColor.r;
      baseColors[i3 + 1] = _tmpColor.g;
      baseColors[i3 + 2] = _tmpColor.b;
      colors[i3] = _tmpColor.r;
      colors[i3 + 1] = _tmpColor.g;
      colors[i3 + 2] = _tmpColor.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.disposables.push(geo);

    const mat = new THREE.PointsMaterial({
      size,
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity: baseOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.disposables.push(mat);

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = -1;
    this.treeGroup.add(points);

    return { geo, mat, points, spiralTs, baseColors, phases, speeds, baseOpacity };
  }

  private buildSpiralStarlightTree(
    glowTex: THREE.Texture,
    sparkleTex: THREE.Texture,
    crownBurstTex: THREE.Texture,
    snowflakeTex: THREE.Texture,
    diamondTex: THREE.Texture,
  ): void {
    // Layer 1: Soft warm bokeh orbs & glowing bauble halos hugging the spiral path
    this.layers.push(
      this.createParticleLayer(
        88,
        1337,
        0.54,
        glowTex,
        ['#fff8dc', '#fde68a', '#bae6fd', '#fbcfe8', '#fef3c7'],
        0.24,
        0.15,
        0.42,
      ),
    );

    // Layer 2: Crisp 6-branch winter snowflakes swirling up the spiral!
    this.layers.push(
      this.createParticleLayer(
        46,
        3141,
        0.42,
        snowflakeTex,
        ['#e0f2fe', '#ffffff', '#bae6fd', '#fde68a'],
        0.24,
        0.14,
        0.94,
      ),
    );

    // Layer 3: Faceted sparkling crystal diamonds / holiday charms in joyful winter colors
    this.layers.push(
      this.createParticleLayer(
        40,
        5501,
        0.34,
        diamondTex,
        ['#fde047', '#f9a8d4', '#67e8f9', '#d8b4fe', '#fffbeb'],
        0.22,
        0.13,
        0.92,
      ),
    );

    // Layer 4: Large hero decorative 8-point golden sparkles defining the sweeping spiral silhouette
    this.layers.push(
      this.createParticleLayer(
        56,
        2026,
        0.58,
        sparkleTex,
        ['#fffbeb', '#fde047', '#fcd34d', '#fbbf24'],
        0.19,
        0.12,
        0.96,
      ),
    );

    // Layer 5: Medium crisp golden twinkles filling the spiral turns harmoniously
    this.layers.push(
      this.createParticleLayer(
        92,
        4099,
        0.32,
        sparkleTex,
        ['#ffffff', '#fff8d6', '#fde68a', '#f59e0b'],
        0.25,
        0.14,
        0.9,
      ),
    );

    // Layer 6: Fine shimmering stardust specks framing the entire spiral stream
    this.layers.push(
      this.createParticleLayer(
        140,
        7717,
        0.14,
        glowTex,
        ['#ffffff', '#fef9c3', '#fde68a', '#bae6fd'],
        0.3,
        0.16,
        0.82,
      ),
    );

    // Symmetrical radiant crown starburst anchored DEAD-CENTER at exact apex (0, 1.0, 0)
    this.crownHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#fcd34d',
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(this.crownHaloMat);
    this.crownHaloSprite = new THREE.Sprite(this.crownHaloMat);
    this.crownHaloSprite.position.set(0, 1.0, 0);
    this.crownHaloSprite.scale.set(1.25, 1.25, 1);
    this.crownHaloSprite.renderOrder = 0;
    this.treeGroup.add(this.crownHaloSprite);

    this.crownBurstMat = new THREE.SpriteMaterial({
      map: crownBurstTex,
      color: '#fff8d6',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.crownBurstMat.rotation = 0;
    this.disposables.push(this.crownBurstMat);
    this.crownBurstSprite = new THREE.Sprite(this.crownBurstMat);
    this.crownBurstSprite.position.set(0, 1.0, 0);
    this.crownBurstSprite.scale.set(0.95, 0.95, 1);
    this.crownBurstSprite.renderOrder = 1;
    this.treeGroup.add(this.crownBurstSprite);

    // Travelling golden comet head racing upward along the spiral during reveal animations
    this.cometMat = new THREE.SpriteMaterial({
      map: sparkleTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(this.cometMat);
    this.cometSprite = new THREE.Sprite(this.cometMat);
    this.cometSprite.scale.set(0.55, 0.55, 1);
    this.cometSprite.renderOrder = 2;
    this.cometSprite.visible = false;
    this.treeGroup.add(this.cometSprite);
  }

  private createSnowflakeParticleLayer(
    count: number,
    seed: number,
    size: number,
    tex: THREE.Texture,
    palette: string[],
    jitterXY: number,
    baseOpacity: number,
  ): SparkLayer {
    const rng = mulberry32(seed);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const baseColors = new Float32Array(count * 3);
    const spiralTs = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const p = sampleNormalizedSnowflakePoint(rng);
      const jx = (rng() - 0.5) * jitterXY;
      const jy = (rng() - 0.5) * jitterXY;
      positions[i3] = p.x + jx;
      positions[i3 + 1] = p.y + jy;
      positions[i3 + 2] = p.z;

      // Radial distance [0..1] drives the outward crystal bloom wave during reveal
      spiralTs[i] = p.rNorm;
      phases[i] = rng() * Math.PI * 2;
      speeds[i] = 1.6 + rng() * 2.5;

      const hex = palette[Math.floor(rng() * palette.length)];
      _tmpColor.set(hex);
      baseColors[i3] = _tmpColor.r;
      baseColors[i3 + 1] = _tmpColor.g;
      baseColors[i3 + 2] = _tmpColor.b;
      colors[i3] = _tmpColor.r;
      colors[i3 + 1] = _tmpColor.g;
      colors[i3 + 2] = _tmpColor.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.disposables.push(geo);

    const mat = new THREE.PointsMaterial({
      size,
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity: baseOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.disposables.push(mat);

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = -1;
    this.snowflakeGroup.add(points);

    return { geo, mat, points, spiralTs, baseColors, phases, speeds, baseOpacity };
  }

  private buildCrystallineSnowflake(
    glowTex: THREE.Texture,
    sparkleTex: THREE.Texture,
    crownBurstTex: THREE.Texture,
    snowflakeTex: THREE.Texture,
    diamondTex: THREE.Texture,
  ): void {
    // Layer 1: Soft glacial bokeh orbs framing the dendritic 6-armed crystal
    this.snowflakeLayers.push(
      this.createSnowflakeParticleLayer(
        96,
        8123,
        0.5,
        glowTex,
        ['#e0f2fe', '#bae6fd', '#67e8f9', '#ddd6fe', '#f0f9ff'],
        0.06,
        0.34,
      ),
    );

    // Layer 2: Crisp miniature 6-branch snowflakes woven directly along the arms and chevrons
    this.snowflakeLayers.push(
      this.createSnowflakeParticleLayer(
        78,
        9241,
        0.44,
        snowflakeTex,
        ['#ffffff', '#e0f2fe', '#bae6fd', '#a5f3fc'],
        0.045,
        0.95,
      ),
    );

    // Layer 3: Faceted diamond ice crystals sparkling along the hexagon bridge & tips
    this.snowflakeLayers.push(
      this.createSnowflakeParticleLayer(
        64,
        4517,
        0.32,
        diamondTex,
        ['#ffffff', '#67e8f9', '#c4b5fd', '#bae6fd', '#fef9c3'],
        0.04,
        0.9,
      ),
    );

    // Layer 4: Hero icy 8-point micro-stars defining the sharp snowflake silhouette
    this.snowflakeLayers.push(
      this.createSnowflakeParticleLayer(
        68,
        6037,
        0.48,
        sparkleTex,
        ['#ffffff', '#f0f9ff', '#a5f3fc', '#e0f2fe'],
        0.032,
        0.96,
      ),
    );

    // Layer 5: Medium frost twinkles shimmering along every chevron and fern twig
    this.snowflakeLayers.push(
      this.createSnowflakeParticleLayer(
        118,
        2791,
        0.26,
        sparkleTex,
        ['#ffffff', '#bae6fd', '#7dd3fc', '#e9d5ff'],
        0.04,
        0.88,
      ),
    );

    // Layer 6: Ultra-fine diamond frost dust hugging the entire crystal contour
    this.snowflakeLayers.push(
      this.createSnowflakeParticleLayer(
        180,
        5189,
        0.13,
        glowTex,
        ['#ffffff', '#e0f2fe', '#cffafe', '#f5f3ff'],
        0.055,
        0.8,
      ),
    );

    // Soft icy center starburst anchored dead-center at hub (0, 0, 0)
    this.snowCenterHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(this.snowCenterHaloMat);
    this.snowCenterHaloSprite = new THREE.Sprite(this.snowCenterHaloMat);
    this.snowCenterHaloSprite.position.set(0, 0, 0);
    this.snowCenterHaloSprite.scale.set(0.95, 0.95, 1);
    this.snowCenterHaloSprite.renderOrder = 0;
    this.snowflakeGroup.add(this.snowCenterHaloSprite);

    this.snowCenterBurstMat = new THREE.SpriteMaterial({
      map: crownBurstTex,
      color: '#f0f9ff',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(this.snowCenterBurstMat);
    this.snowCenterBurstSprite = new THREE.Sprite(this.snowCenterBurstMat);
    this.snowCenterBurstSprite.position.set(0, 0, 0);
    this.snowCenterBurstSprite.scale.set(0.76, 0.76, 1);
    this.snowCenterBurstSprite.renderOrder = 1;
    this.snowflakeGroup.add(this.snowCenterBurstSprite);
  }

  public sync(
    composition: CompositionPresetId | undefined,
    stars: ConstellationStar[],
    visible: boolean,
  ): void {
    this.activeComposition = composition ?? 'free';
    const showTree = visible && this.activeComposition === 'tree' && stars.length > 0;
    const showSnowflake =
      visible && this.activeComposition === 'snowflake' && stars.length > 0;
    this.treeGroup.visible = showTree;
    this.snowflakeGroup.visible = showSnowflake;

    if (showTree) {
      // Find the actual crown (highest-Y) star so the tree peak & starburst align DEAD-CENTER with it!
      let crownStar = stars[0];
      let minY = Infinity;
      let maxAbsDx = 1.9;
      for (const s of stars) {
        if (s.position.y > crownStar.position.y) crownStar = s;
        if (s.position.y < minY) minY = s.position.y;
      }

      const crownX = crownStar.position.x;
      const crownY = crownStar.position.y;
      const crownZ = crownStar.position.z;

      for (const s of stars) {
        const dx = Math.abs(s.position.x - crownX);
        if (dx > maxAbsDx) maxAbsDx = dx;
      }

      const treeHeight = Math.max(4.6, (crownY - minY) * 1.04);
      const scaleY = treeHeight / 2.0;
      const scaleX = Math.max(2.35, maxAbsDx * 1.12);
      const scaleZ = Math.min(scaleX * 0.9, 2.55);

      // Local (0, 1.0, 0) maps EXACTLY to (crownX, crownY, crownZ) — zero sideways drift!
      this.treeGroup.position.set(
        crownX,
        crownY - 1.0 * scaleY,
        crownZ,
      );
      this.treeGroup.scale.set(scaleX, scaleY, scaleZ);
    }

    if (showSnowflake) {
      // Anchor dead-center on the hub star closest to the origin
      let hubStar = stars[0];
      let bestDist = Infinity;
      for (const s of stars) {
        const d = Math.hypot(s.position.x, s.position.y);
        if (d < bestDist) {
          bestDist = d;
          hubStar = s;
        }
      }

      const cx = hubStar.position.x;
      const cy = hubStar.position.y;
      const cz = hubStar.position.z;

      let maxR = 2.1;
      for (const s of stars) {
        const r = Math.hypot(s.position.x - cx, s.position.y - cy);
        if (r > maxR) maxR = r;
      }

      const radiusScale = Math.max(2.9, maxR * 1.32);
      this.snowflakeGroup.position.set(cx, cy, cz);
      this.snowflakeGroup.scale.set(radiusScale, radiusScale, 1);
    }
  }

  public setRevealProgress(progress: number): void {
    this.revealProgress = THREE.MathUtils.clamp(progress, 0, 1);
    this.cometActive = this.revealProgress > 0.005 && this.revealProgress < 0.88;
  }

  private updateLayerSet(
    layers: SparkLayer[],
    waveT: number,
    rp: number,
    elapsed: number,
    reducedMotion: boolean,
  ): void {
    for (let li = 0; li < layers.length; li++) {
      const layer = layers[li];
      const colorAttr = layer.geo.getAttribute('color') as THREE.BufferAttribute;
      const colArr = colorAttr.array as Float32Array;
      const isBokeh = li === 0;

      for (let i = 0; i < layer.spiralTs.length; i++) {
        const pt = layer.spiralTs[i];
        let onP = 1;
        let flash = 0;
        if (rp < 0.999) {
          onP = THREE.MathUtils.clamp((waveT - pt + 0.05) / 0.1, 0, 1);
          const distToHead = Math.abs(waveT - pt);
          flash = distToHead < 0.08 ? (1 - distToHead / 0.08) * 0.95 : 0;
        }

        const twinkle = reducedMotion
          ? 0.92
          : isBokeh
            ? 0.58 + 0.42 * Math.sin(elapsed * (layer.speeds[i] * 0.55) + layer.phases[i])
            : 0.45 + 0.55 * Math.sin(elapsed * layer.speeds[i] + layer.phases[i]);

        const brightness = onP * (0.48 + twinkle * 0.68 + flash);
        const i3 = i * 3;
        colArr[i3] = layer.baseColors[i3] * brightness;
        colArr[i3 + 1] = layer.baseColors[i3 + 1] * brightness;
        colArr[i3 + 2] = layer.baseColors[i3 + 2] * brightness;
      }
      colorAttr.needsUpdate = true;
      layer.mat.opacity = layer.baseOpacity * (rp <= 0.001 ? 0 : 1);
    }
  }

  public update(elapsed: number, reducedMotion: boolean): void {
    const rp = this.revealProgress;

    if (this.treeGroup.visible) {
      // Wave head climbs 0 -> 1 across rp = 0 -> 0.84; 0.84 -> 1.0 is the crown starburst climax
      const waveT = THREE.MathUtils.clamp(rp / 0.84, 0, 1);
      this.updateLayerSet(this.layers, waveT, rp, elapsed, reducedMotion);

      // Travelling golden comet leading the spiral ignition bottom -> top
      if (this.cometActive && !reducedMotion) {
        const cp = sampleNormalizedTreeSpiral(waveT * 0.99);
        this.cometSprite.visible = true;
        this.cometSprite.position.set(cp.x, cp.y, cp.z);
        const cFade = Math.sin(Math.min(1, waveT) * Math.PI);
        this.cometMat.opacity = 0.88 * Math.max(0.22, cFade);
        const cScale = 0.46 + 0.14 * Math.sin(elapsed * 18);
        this.cometSprite.scale.set(cScale, cScale, 1);
        this.cometMat.rotation = elapsed * 2.4;
      } else {
        this.cometSprite.visible = false;
      }

      // Symmetrical upright crown starburst ignites squarely at the exact apex (never rotated crooked!)
      const crownP = THREE.MathUtils.clamp((rp - 0.78) / 0.22, 0, 1);
      const crownEase = 1 - Math.pow(1 - crownP, 3);
      const breathe = reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(elapsed * 2.6);
      const burstFlash =
        rp > 0.8 && rp < 0.98
          ? Math.sin(((rp - 0.8) / 0.18) * Math.PI) * 0.42
          : 0;

      this.crownHaloMat.opacity = 0.48 * crownEase * breathe + burstFlash * 0.3;
      const haloScale = (0.72 + crownEase * 0.62 + burstFlash * 0.38) * breathe;
      this.crownHaloSprite.scale.set(haloScale, haloScale, 1);

      this.crownBurstMat.opacity = Math.min(1, 0.98 * crownEase + burstFlash * 0.22);
      const burstScale =
        (0.36 + crownEase * 0.72 + burstFlash * 0.32) *
        (reducedMotion ? 1 : 0.96 + 0.04 * Math.sin(elapsed * 3.1));
      this.crownBurstSprite.scale.set(burstScale, burstScale, 1);
      this.crownBurstMat.rotation = 0;
    }

    if (this.snowflakeGroup.visible) {
      // Outward radial crystal bloom wave from center hub to outer dendritic tips
      const waveR = THREE.MathUtils.clamp(rp / 0.88, 0, 1);
      this.updateLayerSet(this.snowflakeLayers, waveR, rp, elapsed, reducedMotion);

      // Gentle breathing crystalline rotation for living winter shimmer
      this.snowflakeGroup.rotation.z = reducedMotion ? 0 : Math.sin(elapsed * 0.22) * 0.045;

      const hubP = THREE.MathUtils.clamp(rp / 0.24, 0, 1);
      const hubEase = 1 - Math.pow(1 - hubP, 3);
      const breathe = reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(elapsed * 2.2);

      this.snowCenterHaloMat.opacity = 0.4 * hubEase * breathe;
      const haloScale = (0.55 + hubEase * 0.45) * breathe;
      this.snowCenterHaloSprite.scale.set(haloScale, haloScale, 1);

      this.snowCenterBurstMat.opacity = 0.88 * hubEase;
      const burstScale =
        (0.3 + hubEase * 0.5) * (reducedMotion ? 1 : 0.95 + 0.05 * Math.sin(elapsed * 2.8));
      this.snowCenterBurstSprite.scale.set(burstScale, burstScale, 1);
      this.snowCenterBurstMat.rotation = reducedMotion ? 0 : elapsed * 0.14;
    }
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
