import * as THREE from 'three';
import type { CosmicPaletteConfig } from './paletteConfig';

interface CloudWisp {
  sprite: THREE.Sprite;
  basePos: THREE.Vector3;
  speed: number;
  phase: number;
  role: 'primary' | 'secondary' | 'cyan' | 'fuchsia' | 'violet' | 'peach';
}

const ORB_ACCENT_HEX: Record<CloudWisp['role'], string> = {
  primary: '#8b5cf6',
  secondary: '#d946ef',
  cyan: '#22d3ee',
  fuchsia: '#e879f9',
  violet: '#7c3aed',
  peach: '#fdba74',
};

const _orbBlendTmp = new THREE.Color();

export class NebulaBackground {
  public readonly group = new THREE.Group();
  private skyMesh: THREE.Mesh;
  private skyMaterial: THREE.ShaderMaterial;
  private skyGeometry: THREE.SphereGeometry;
  private wisps: CloudWisp[] = [];
  private wispMaterials: THREE.SpriteMaterial[] = [];

  constructor(palette: CosmicPaletteConfig, cloudTexture: THREE.Texture) {
    this.skyGeometry = new THREE.SphereGeometry(95, 48, 32);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(palette.deepColor) },
        uMid: { value: new THREE.Color(palette.midColor) },
        uNebulaA: { value: new THREE.Color(palette.nebulaPrimary) },
        uNebulaB: { value: new THREE.Color(palette.nebulaSecondary) },
        uAuroraMix: { value: palette.id === 'aurora' ? 1.0 : 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uMid;
        uniform vec3 uNebulaA;
        uniform vec3 uNebulaB;
        uniform float uAuroraMix;
        varying vec3 vWorldDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.52;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = p * 2.05 + vec3(1.7, 9.2, 3.1);
            a *= 0.5;
          }
          return v;
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float horizon = smoothstep(-0.78, 0.82, dir.y);
          vec3 base = mix(uDeep * 0.62, uMid * 0.56, horizon * 0.45);

          // Layered domain-warped cosmic nebula clouds
          vec3 driftA = dir * 2.2 + vec3(uTime * 0.012, -uTime * 0.006, uTime * 0.009);
          vec3 driftB = dir * 3.4 + vec3(-uTime * 0.01, uTime * 0.008, -uTime * 0.007);
          float warp = fbm(driftA * 0.9);
          float cloudA = smoothstep(0.28, 0.80, fbm(driftA + vec3(warp * 0.55)));
          float cloudB = smoothstep(0.34, 0.85, fbm(driftB - vec3(warp * 0.4)));

          // Sweeping diagonal Milky Way luminous band with fine dust rift
          float milkyCoord = dir.y * 0.76 - dir.x * 0.52 + 0.06 + (warp - 0.5) * 0.24;
          float milkyBand = exp(-pow(milkyCoord * 2.9, 2.0));
          float dustRift = smoothstep(0.34, 0.72, fbm(dir * 5.2 + vec3(0.4, 2.1, 1.3)));
          float milkyGlow = milkyBand * (0.46 + 0.54 * (1.0 - dustRift * 0.6));

          vec3 col = base;
          col = mix(col, uNebulaA * 0.50, cloudA * (0.20 + milkyBand * 0.20));
          col = mix(col, uNebulaB * 0.46, cloudB * (0.17 + milkyBand * 0.16));
          col += mix(uNebulaA, uNebulaB, 0.5) * milkyGlow * 0.12;
          col += vec3(0.14, 0.16, 0.25) * milkyGlow * (0.18 + cloudA * 0.20);

          // Full-sky shimmering northern lights ribbons when the 'aurora' cosmic palette is selected
          float az = atan(dir.x, -dir.z);
          float el = dir.y;
          if (uAuroraMix > 0.01) {
            float w1 = sin(az * 2.2 + uTime * 0.24) * 0.12 + (noise2(vec2(az * 1.3 + uTime * 0.08, 1.2)) - 0.5) * 0.2;
            float d1 = el - (0.0 + w1);
            float c1 = smoothstep(-0.08, 0.05, d1) * exp(-max(0.0, d1) / 0.25) * step(-0.1, d1);
            float r1 = 0.48 + 0.52 * smoothstep(0.2, 0.85, noise2(vec2(az * 11.0 + uTime * 0.18, el * 1.1)));
            vec3 ac1 = mix(vec3(0.06, 0.82, 0.58), vec3(0.14, 0.64, 0.86), smoothstep(0.0, 0.28, d1));
            ac1 = mix(ac1, vec3(0.46, 0.26, 0.88), smoothstep(0.24, 0.58, d1));

            float w2 = cos(az * 1.7 - uTime * 0.19 + 2.1) * 0.14 + (noise2(vec2(az * 1.6 - uTime * 0.07, 4.7)) - 0.5) * 0.22;
            float d2 = el - (0.22 + w2);
            float c2 = smoothstep(-0.08, 0.05, d2) * exp(-max(0.0, d2) / 0.28) * step(-0.1, d2);
            float r2 = 0.45 + 0.55 * smoothstep(0.22, 0.86, noise2(vec2(az * 9.0 - uTime * 0.16 + 3.0, el * 1.0)));
            vec3 ac2 = mix(vec3(0.12, 0.80, 0.64), vec3(0.50, 0.30, 0.90), smoothstep(0.04, 0.52, d2));

            float sideArc = smoothstep(0.06, 0.55, abs(az * 0.72));
            float topArc = smoothstep(0.12, 0.46, el);
            float frameMask = mix(0.32, 0.92, clamp(max(sideArc, topArc * 0.85), 0.0, 1.0));

            col += (ac1 * c1 * r1 * 0.34 + ac2 * c2 * r2 * 0.30) * frameMask * uAuroraMix;
          }

          // Multi-layer distant pinpoint stars (brighter & denser inside the Milky Way band)
          vec2 uvA = vec2(az * 16.0, el * 26.0);
          vec2 cellA = floor(uvA);
          float rndA = hash21(cellA);
          if (rndA > mix(0.89, 0.79, milkyBand)) {
            float d = length(fract(uvA) - 0.5);
            float tw = 0.65 + 0.35 * sin(uTime * (1.8 + rndA * 3.8) + rndA * 50.0);
            float s = smoothstep(0.13, 0.015, d) * tw;
            vec3 sCol = mix(vec3(0.76, 0.9, 1.0), vec3(1.0, 0.93, 0.82), fract(rndA * 23.7));
            col += sCol * s * 0.68;
          }
          vec2 uvB = vec2(az * 30.0 + 7.3, el * 46.0 + 3.1);
          float rndB = hash21(floor(uvB));
          if (rndB > mix(0.93, 0.84, milkyBand)) {
            float d = length(fract(uvB) - 0.5);
            float s = smoothstep(0.15, 0.02, d);
            col += vec3(0.86, 0.92, 1.0) * s * 0.34;
          }

          // Deep cosmic vignette preserving Milky Way richness and foreground star contrast
          float edgeVignette = mix(0.58, 0.92, 1.0 - smoothstep(0.22, 0.96, abs(dir.y)));
          col = (col * edgeVignette) / (vec3(1.0) + col * 0.52);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(this.skyGeometry, this.skyMaterial);
    this.skyMesh.renderOrder = -10;
    this.group.add(this.skyMesh);

    // Subtle deep-space volumetric color orbs behind the crystal constellation
    const wispSpecs: Array<{
      pos: [number, number, number];
      scale: number;
      role: CloudWisp['role'];
      opacity: number;
    }> = [
      { pos: [-12, 5.2, -23], scale: 29, role: 'cyan', opacity: 0.095 },
      { pos: [13, -4.0, -25], scale: 32, role: 'fuchsia', opacity: 0.09 },
      { pos: [-1, 7.5, -29], scale: 36, role: 'violet', opacity: 0.105 },
      { pos: [8.5, 5.8, -21], scale: 26, role: 'peach', opacity: 0.065 },
      { pos: [-8.5, -6.5, -22], scale: 28, role: 'primary', opacity: 0.09 },
      { pos: [2.5, -7.2, -26], scale: 30, role: 'secondary', opacity: 0.08 },
    ];

    wispSpecs.forEach((spec, idx) => {
      const mat = new THREE.SpriteMaterial({
        map: cloudTexture,
        color: this.resolveWispColor(spec.role, palette),
        transparent: true,
        opacity: spec.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.wispMaterials.push(mat);

      const sprite = new THREE.Sprite(mat);
      sprite.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      sprite.scale.set(spec.scale, spec.scale * 0.86, 1);
      sprite.renderOrder = -5;
      this.group.add(sprite);

      this.wisps.push({
        sprite,
        basePos: sprite.position.clone(),
        speed: 0.1 + idx * 0.025,
        phase: idx * 1.35,
        role: spec.role,
      });
    });
  }

  private resolveWispColor(
    role: CloudWisp['role'],
    palette: CosmicPaletteConfig,
  ): THREE.Color {
    const out = new THREE.Color();
    if (role === 'primary') {
      out.set(palette.nebulaPrimary);
    } else if (role === 'secondary') {
      out.set(palette.nebulaSecondary);
    } else {
      out.set(ORB_ACCENT_HEX[role]);
      _orbBlendTmp.set(
        role === 'cyan' || role === 'violet'
          ? palette.nebulaPrimary
          : palette.nebulaSecondary,
      );
      out.lerp(_orbBlendTmp, 0.28);
    }
    out.multiplyScalar(0.68);
    return out;
  }

  public setPalette(palette: CosmicPaletteConfig): void {
    this.skyMaterial.uniforms.uDeep.value.set(palette.deepColor);
    this.skyMaterial.uniforms.uMid.value.set(palette.midColor);
    this.skyMaterial.uniforms.uNebulaA.value.set(palette.nebulaPrimary);
    this.skyMaterial.uniforms.uNebulaB.value.set(palette.nebulaSecondary);
    this.skyMaterial.uniforms.uAuroraMix.value = palette.id === 'aurora' ? 1.0 : 0.0;

    this.wisps.forEach((w, idx) => {
      this.wispMaterials[idx].color.copy(this.resolveWispColor(w.role, palette));
    });
  }

  public update(elapsed: number, reducedMotion: boolean): void {
    const t = reducedMotion ? elapsed * 0.12 : elapsed;
    this.skyMaterial.uniforms.uTime.value = t;

    if (!reducedMotion) {
      for (const w of this.wisps) {
        w.sprite.position.x = w.basePos.x + Math.sin(t * w.speed + w.phase) * 1.45;
        w.sprite.position.y = w.basePos.y + Math.cos(t * w.speed * 0.78 + w.phase) * 0.95;
      }
    }
  }

  public dispose(): void {
    this.skyGeometry.dispose();
    this.skyMaterial.dispose();
    for (const mat of this.wispMaterials) {
      mat.dispose();
    }
  }
}
