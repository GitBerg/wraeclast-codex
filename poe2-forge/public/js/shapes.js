import * as THREE from "three";

const noiseChunk = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
    return v;
  }
`;

export function createPortal({ inner, outer, rim, bg, seed = 0, motif = 0 }) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uInner: { value: inner.clone() },
      uOuter: { value: outer.clone() },
      uRim: { value: rim.clone() },
      uBg: { value: bg.clone() },
      uTime: { value: 0 },
      uFade: { value: 1 },
      uRimBoost: { value: 1 },
      uSeed: { value: seed },
      uMotif: { value: motif },
    },
    vertexShader: `
      varying vec2 vP;
      void main() {
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uInner;
      uniform vec3 uOuter;
      uniform vec3 uRim;
      uniform vec3 uBg;
      uniform float uTime;
      uniform float uFade;
      uniform float uRimBoost;
      uniform float uSeed;
      uniform float uMotif;
      varying vec2 vP;
      ${noiseChunk}
      void main() {
        float r = length(vP);
        vec2 q = vP * 2.2 + vec2(uSeed * 3.1, uSeed * 1.7);
        vec2 flow = vec2(uTime * 0.02, -uTime * 0.015);
        if (uMotif < 0.5) flow = vec2(0.0, -uTime * 0.07);
        else if (uMotif < 1.5) flow = vec2(uTime * 0.008, uTime * 0.006);
        else if (uMotif > 2.5 && uMotif < 3.5) {
          float ang = uTime * 0.04 + r * 2.2;
          q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * q;
          flow = vec2(0.0);
        }
        float n = fbm(q + flow);
        float m = fbm(q * 1.7 + n + flow * 1.4);
        vec3 col = mix(uInner, uOuter, smoothstep(0.0, 1.0, r * 0.95 + (m - 0.5) * 0.45));
        float ridge = 1.0 - abs(m * 2.0 - 1.0);
        float vein = pow(ridge, 14.0) * 0.5;
        if (uMotif > 0.5 && uMotif < 1.5) vein = pow(ridge, 30.0) * 0.9 + pow(ridge, 6.0) * 0.08;
        else if (uMotif > 1.5 && uMotif < 2.5) {
          float strike = step(0.9, fract(sin(floor(uTime * 2.5 + uSeed) * 12.9898) * 43758.5453));
          vein = pow(ridge, 46.0) * (0.3 + strike * 0.7);
        }
        else if (uMotif > 3.5) vein = pow(ridge, 32.0) * 0.7;
        col += uRim * vein * 0.09 * (1.0 - r * 0.5);
        float rim = smoothstep(0.955, 0.995, r) * (1.0 - smoothstep(0.995, 1.0, r));
        col += uRim * rim * 0.9 * uRimBoost;
        col = mix(uBg, col, uFade);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  material.depthWrite = false;
  material.depthTest = false;
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 192), material);
  mesh.renderOrder = -10;
  return { mesh, material };
}
