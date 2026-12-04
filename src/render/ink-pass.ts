import * as THREE from 'three';

export interface ShadowRefresh {
  autoUpdate: boolean;
}

export function withoutShadowRefresh(shadows: ShadowRefresh, draw: () => void): void {
  const live = shadows.autoUpdate;
  shadows.autoUpdate = false;
  try {
    draw();
  } finally {
    shadows.autoUpdate = live;
  }
}

export const INK = {
  colour: 0x17110d,
  thicknessPixels: 1.6,
  depthLow: 0.006,
  depthHigh: 0.03,
  normalLow: 0.1,
  normalHigh: 0.3,
  fadeStart: 120,
  fadeEnd: 420,
  farFade: 0.85,
  samples: 4,
  creaseFadeStart: 14,
  creaseFadeEnd: 45,
  flatNormal: { r: 0.5, g: 0.5, b: 1 },
} as const;

export const SHADE = {
  occlusionSamples: 12,
  occlusionRadius: 0.8,
  occlusionMaxPixels: 70,
  occlusionMinPixels: 1.5,
  occlusionStrength: 2,
  occlusionBias: 0.08,
  occlusionFloor: 0.35,
  occlusionFadeStart: 70,
  occlusionFadeEnd: 180,
  saturation: 1.14,
  contrast: 1.06,
  contrastPivot: 0.35,
} as const;

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = `
uniform sampler2D tColour;
uniform sampler2D tNormal;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float near;
uniform float far;
uniform vec3 ink;
uniform vec4 thresholds;
uniform vec3 fade;
uniform vec2 creaseFade;
uniform vec2 pixel;
uniform vec2 tanFov;
uniform vec4 occlusion;
uniform vec3 occlusionFade;
uniform vec3 grade;
varying vec2 vUv;

float viewDepth(float depth) {
  float ndc = depth * 2.0 - 1.0;
  return (2.0 * near * far) / max(far + near - ndc * (far - near), 0.0001);
}

float inverseDepth(vec2 at) {
  return 1.0 / max(viewDepth(texture2D(tDepth, at).r), 0.0001);
}

vec3 normalAt(vec2 at) {
  return texture2D(tNormal, at).rgb * 2.0 - 1.0;
}

vec3 viewPosition(vec2 at) {
  float z = viewDepth(texture2D(tDepth, at).r);
  return vec3((at * 2.0 - 1.0) * tanFov * z, -z);
}

float ambientOcclusion(vec3 normal) {
  float raw = texture2D(tDepth, vUv).r;
  if (raw >= 0.99999) return 1.0;
  vec3 centre = viewPosition(vUv);
  float z = -centre.z;
  float radiusPixels = min(occlusion.x / (2.0 * z * tanFov.y * pixel.y), occlusionFade.z);
  if (radiusPixels < occlusion.y) return 1.0;
  float radiusSquared = occlusion.x * occlusion.x;
  float sum = 0.0;
  for (int i = 0; i < OCCLUSION_SAMPLES; i++) {
    float reach = (float(i) + 0.5) / float(OCCLUSION_SAMPLES);
    float angle = float(i) * 2.3999632;
    vec2 offset = vec2(cos(angle), sin(angle)) * reach * radiusPixels * pixel;
    vec3 towards = viewPosition(vUv + offset) - centre;
    float distanceSquared = dot(towards, towards);
    float falloff = max(0.0, 1.0 - distanceSquared / radiusSquared);
    sum += max(0.0, dot(towards, normal) * inversesqrt(distanceSquared + 0.0001) - occlusion.w) * falloff;
  }
  float shade = 1.0 - occlusion.z * sum / float(OCCLUSION_SAMPLES);
  float distanceFade = smoothstep(occlusionFade.x, occlusionFade.y, z);
  return mix(max(shade, 1.0 - grade.z), 1.0, distanceFade);
}

vec3 graded(vec3 colour) {
  float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
  vec3 saturated = max(mix(vec3(luma), colour, grade.x), 0.0);
  return max((saturated - CONTRAST_PIVOT) * grade.y + CONTRAST_PIVOT, 0.0);
}

void main() {
  vec4 colour = texture2D(tColour, vUv);
  vec2 dx = vec2(texel.x, 0.0);
  vec2 dy = vec2(0.0, texel.y);
  float w0 = inverseDepth(vUv);
  float wl = inverseDepth(vUv - dx);
  float wr = inverseDepth(vUv + dx);
  float wd = inverseDepth(vUv - dy);
  float wu = inverseDepth(vUv + dy);
  float curvature = (abs(wl + wr - 2.0 * w0) + abs(wd + wu - 2.0 * w0)) / max(w0, 0.000001);
  float depthEdge = smoothstep(thresholds.x, thresholds.y, curvature);
  vec3 n0 = normalAt(vUv);
  float bend = max(max(1.0 - dot(n0, normalAt(vUv - dx)), 1.0 - dot(n0, normalAt(vUv + dx))), max(1.0 - dot(n0, normalAt(vUv - dy)), 1.0 - dot(n0, normalAt(vUv + dy))));
  float normalEdge = smoothstep(thresholds.z, thresholds.w, bend) * (1.0 - smoothstep(creaseFade.x, creaseFade.y, 1.0 / max(w0, 0.000001)));
  float nearest = 1.0 / max(max(max(w0, wl), max(wr, wd)), wu);
  float distanceFade = 1.0 - smoothstep(fade.x, fade.y, nearest) * fade.z;
  float edge = max(depthEdge, normalEdge) * distanceFade;
  vec3 shaded = graded(colour.rgb * ambientOcclusion(n0));
  gl_FragColor = vec4(mix(shaded, ink, edge), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class InkPass {
  readonly colourTarget: THREE.WebGLRenderTarget;
  readonly normalTarget: THREE.WebGLRenderTarget;
  private readonly material: THREE.ShaderMaterial;
  private readonly normalMaterial = new THREE.MeshNormalMaterial();
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly clearColour = new THREE.Color();
  private readonly flatNormalColour = new THREE.Color().setRGB(INK.flatNormal.r, INK.flatNormal.g, INK.flatNormal.b);

  constructor() {
    this.colourTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: INK.samples });
    this.normalTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType });
    this.normalTarget.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      depthTest: false,
      depthWrite: false,
      defines: {
        OCCLUSION_SAMPLES: SHADE.occlusionSamples,
        CONTRAST_PIVOT: SHADE.contrastPivot.toFixed(4),
      },
      uniforms: {
        tColour: { value: this.colourTarget.texture },
        tNormal: { value: this.normalTarget.texture },
        tDepth: { value: this.normalTarget.depthTexture },
        texel: { value: new THREE.Vector2(1, 1) },
        near: { value: 0.1 },
        far: { value: 1000 },
        ink: { value: new THREE.Color(INK.colour) },
        thresholds: { value: new THREE.Vector4(INK.depthLow, INK.depthHigh, INK.normalLow, INK.normalHigh) },
        fade: { value: new THREE.Vector3(INK.fadeStart, INK.fadeEnd, INK.farFade) },
        creaseFade: { value: new THREE.Vector2(INK.creaseFadeStart, INK.creaseFadeEnd) },
        pixel: { value: new THREE.Vector2(1, 1) },
        tanFov: { value: new THREE.Vector2(1, 1) },
        occlusion: { value: new THREE.Vector4(SHADE.occlusionRadius, SHADE.occlusionMinPixels, SHADE.occlusionStrength, SHADE.occlusionBias) },
        occlusionFade: { value: new THREE.Vector3(SHADE.occlusionFadeStart, SHADE.occlusionFadeEnd, SHADE.occlusionMaxPixels) },
        grade: { value: new THREE.Vector3(SHADE.saturation, SHADE.contrast, 1 - SHADE.occlusionFloor) },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.colourTarget.setSize(width, height);
    this.normalTarget.setSize(width, height);
    const step = INK.thicknessPixels * Math.max(1, pixelRatio);
    this.material.uniforms.texel?.value.set(step / width, step / height);
    this.material.uniforms.pixel?.value.set(1 / width, 1 / height);
    this.material.uniforms.occlusionFade?.value.setZ(SHADE.occlusionMaxPixels * Math.max(1, pixelRatio));
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hideFromNormals: readonly THREE.Object3D[]): void {
    const uniforms = this.material.uniforms;
    if (uniforms.near) uniforms.near.value = camera.near;
    if (uniforms.far) uniforms.far.value = camera.far;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    uniforms.tanFov?.value.set(tanHalf * camera.aspect, tanHalf);

    renderer.setRenderTarget(this.colourTarget);
    renderer.render(scene, camera);

    const background = scene.background;
    const fog = scene.fog;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearColour);
    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = this.normalMaterial;
    const shown = hideFromNormals.map((object) => object.visible);
    for (const object of hideFromNormals) object.visible = false;
    renderer.setClearColor(this.flatNormalColour, 1);
    renderer.setRenderTarget(this.normalTarget);
    renderer.clear();
    withoutShadowRefresh(renderer.shadowMap, () => renderer.render(scene, camera));
    hideFromNormals.forEach((object, i) => {
      object.visible = shown[i] ?? true;
    });
    scene.overrideMaterial = null;
    scene.background = background;
    scene.fog = fog;
    renderer.setClearColor(this.clearColour, alpha);

    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }
}
