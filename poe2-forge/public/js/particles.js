import * as THREE from "three";

const ambientVertex = `
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uHeight;
  uniform float uPixel;
  uniform float uDir;
  uniform float uSpeed;
  uniform float uSway;
  uniform float uSize;
  uniform float uFlicker;
  varying float vAlpha;
  varying float vMix;
  void main() {
    vec3 p = position;
    float speed = uSpeed * (0.6 + fract(aSeed * 13.7) * 0.8);
    float t = uTime * speed + aSeed * 40.0;
    p.y = mod(p.y + t * uDir * 3.0 + uHeight * 0.5, uHeight) - uHeight * 0.5;
    float tt = uTime * 0.35 + aSeed * 30.0;
    p.x += sin(tt * 0.9 + aSeed * 6.2831) * uSway;
    p.z += cos(tt * 0.7 + aSeed * 3.1) * uSway * 0.5;
    float life = (p.y + uHeight * 0.5) / uHeight;
    float edge = abs(uDir) > 0.01 ? smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.75, 1.0, life)) : 1.0;
    float blink = fract(sin(aSeed * 91.7 + floor(uTime * 7.0 + aSeed * 13.0)) * 43758.5453);
    float flick = mix(1.0, step(0.93, blink), uFlicker);
    vAlpha = edge * flick;
    vMix = fract(aSeed * 7.3);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uSize * uPixel * (12.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const ambientFragment = `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uAlpha;
  varying float vAlpha;
  varying float vMix;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float core = smoothstep(0.5, 0.0, d);
    float a = core * core * vAlpha * uAlpha;
    if (a < 0.01) discard;
    vec3 col = mix(uColorA, uColorB, vMix) * (0.7 + core * 0.8);
    gl_FragColor = vec4(col, a);
  }
`;

export function createAmbient(theme, colorA, colorB) {
  const count = theme.count;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const height = 14;
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 24;
    positions[i * 3 + 1] = (Math.random() - 0.5) * height;
    positions[i * 3 + 2] = Math.random() * 5 - 2;
    seeds[i] = Math.random();
    sizes[i] = 0.7 + Math.random() * 1.3;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: ambientVertex,
    fragmentShader: ambientFragment,
    uniforms: {
      uTime: { value: 0 },
      uHeight: { value: height },
      uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uColorA: { value: colorA.clone() },
      uColorB: { value: colorB.clone() },
      uDir: { value: theme.dir },
      uSpeed: { value: theme.speed },
      uSway: { value: theme.sway },
      uSize: { value: theme.size },
      uFlicker: { value: theme.flicker },
      uAlpha: { value: theme.alpha },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return {
    points,
    material,
    update(time) {
      material.uniforms.uTime.value = time;
    },
  };
}

const dustVertex = `
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixel;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.05 + aSeed * 20.0) * 0.8;
    p.y += cos(uTime * 0.04 + aSeed * 11.0) * 0.6;
    vAlpha = 0.25 + 0.75 * (0.5 + 0.5 * sin(uTime * (0.6 + aSeed) + aSeed * 30.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = (1.0 + aSeed * 2.5) * uPixel * (20.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const dustFragment = `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * vAlpha * 0.32;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

export function createDust(color, count = 800) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 60;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 36;
    positions[i * 3 + 2] = -6 - Math.random() * 30;
    seeds[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
    uniforms: { uTime: { value: 0 }, uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) }, uColor: { value: color.clone() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return {
    points,
    update(time) {
      material.uniforms.uTime.value = time;
    },
  };
}
