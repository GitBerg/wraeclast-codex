import * as THREE from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";

export const GEM_COLORS = { r: "#b3271f", g: "#228c3e", b: "#2456c4", w: "#7c776d" };

const FACE_Z = 0.34;
const ICON_R = 0.5;
const loader = new THREE.TextureLoader();
const textures = new Map();
let shared = null;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chippedStone() {
  const rand = rng(20251206);
  const pts = [];
  for (let i = 0; i < 15; i++) {
    const u = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    const k = 0.74 + rand() * 0.26;
    pts.push(new THREE.Vector3(Math.cos(a) * r * 0.86 * k, u * 1.08 * k, Math.sin(a) * r * 0.62 * k));
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + (rand() - 0.5) * 0.6;
    pts.push(new THREE.Vector3(Math.cos(a) * (0.62 + rand() * 0.06), Math.sin(a) * (0.78 + rand() * 0.08), FACE_Z));
  }
  for (const p of pts) p.z = Math.min(Math.max(p.z, -0.48), FACE_Z);
  return new ConvexGeometry(pts);
}

function edgeFade() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  const grad = g.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "#fff");
  grad.addColorStop(1, "#000");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function geometries() {
  if (shared) return shared;
  const icon = new THREE.CircleGeometry(ICON_R, 48);
  icon.translate(0, 0, FACE_Z + 0.004);
  shared = { body: chippedStone(), icon, fade: edgeFade() };
  return shared;
}

function initials(name) {
  const words = String(name || "?").replace(/\b(I|II|III|IV)\b/g, "").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "?").slice(0, 2)).toUpperCase();
}

function fallbackTexture(name, color) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  const base = new THREE.Color(color);
  const grad = g.createRadialGradient(size / 2, size * 0.4, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `#${base.clone().multiplyScalar(0.55).getHexString()}`);
  grad.addColorStop(1, `#${base.clone().multiplyScalar(0.12).getHexString()}`);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  g.fillStyle = "rgba(255,255,255,0.88)";
  g.font = "600 46px Georgia, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(initials(name), size / 2, size / 2 + 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function iconTexture(path, onLoad) {
  if (!path) return;
  let entry = textures.get(path);
  if (!entry) {
    entry = { tex: null, failed: false, waiting: [] };
    textures.set(path, entry);
    loader.load(
      `api/img/${path}.webp`,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        entry.tex = tex;
        entry.waiting.forEach((fn) => fn(tex));
        entry.waiting = [];
      },
      undefined,
      () => {
        entry.failed = true;
        entry.waiting = [];
      },
    );
  }
  if (entry.tex) onLoad(entry.tex);
  else if (!entry.failed) entry.waiting.push(onLoad);
}

export function createGem3d(info, name) {
  const geo = geometries();
  const color = new THREE.Color(GEM_COLORS[info?.c] || GEM_COLORS.w);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: color.clone().multiplyScalar(0.7),
    roughness: 0.5,
    metalness: 0.05,
    clearcoat: 0.15,
    clearcoatRoughness: 0.45,
    flatShading: true,
    envMapIntensity: 0.22,
    emissive: color.clone().multiplyScalar(0.05),
    transparent: true,
  });
  const iconMat = new THREE.MeshBasicMaterial({ map: fallbackTexture(name, color), alphaMap: geo.fade, color: new THREE.Color("#ffffff"), transparent: true, opacity: 0.95, toneMapped: true, depthWrite: false });
  iconTexture(info?.i, (tex) => {
    iconMat.map = tex;
    iconMat.needsUpdate = true;
  });

  const group = new THREE.Group();
  const meshes = [new THREE.Mesh(geo.body, bodyMat), new THREE.Mesh(geo.icon, iconMat)];
  meshes.forEach((m, i) => (m.renderOrder = i));
  group.add(...meshes);
  const mats = [
    [bodyMat, 1],
    [iconMat, 0.95],
  ];
  let last = -1;
  return {
    group,
    setOpacity(a) {
      if (Math.abs(a - last) < 0.004) return;
      last = a;
      for (const [m, base] of mats) m.opacity = base * a;
      group.visible = a > 0.01;
    },
  };
}
