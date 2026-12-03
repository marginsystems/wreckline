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
  flatNormal: { r: 0.5, g: 0.5, b: 1 },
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
  float normalEdge = smoothstep(thresholds.z, thresholds.w, bend);
  float nearest = 1.0 / max(max(max(w0, wl), max(wr, wd)), wu);
  float distanceFade = 1.0 - smoothstep(fade.x, fade.y, nearest) * fade.z;
  float edge = max(depthEdge, normalEdge) * distanceFade;
  gl_FragColor = vec4(mix(colour.rgb, ink, edge), 1.0);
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
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hideFromNormals: readonly THREE.Object3D[]): void {
    const uniforms = this.material.uniforms;
    if (uniforms.near) uniforms.near.value = camera.near;
    if (uniforms.far) uniforms.far.value = camera.far;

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
