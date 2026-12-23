import * as THREE from "three";

const PALETTES = {
  fire: { primary: "#ff6a1a", secondary: "#ffc061", accent: "#ff2d3d", cool: "#5fb8ff", deep: "#120503", mid: "#3a1206", ink: "#fff3e6" },
  physical: { primary: "#d0a052", secondary: "#d9c08a", accent: "#c2542d", cool: "#8fb3d9", deep: "#0c0b09", mid: "#2b241a", ink: "#fbf5ea" },
  infernal: { primary: "#ff2e63", secondary: "#ffa23d", accent: "#a45cff", cool: "#4fd7c8", deep: "#110309", mid: "#3a0a1f", ink: "#ffeef3" },
  cold: { primary: "#5ec8ff", secondary: "#a9dcf5", accent: "#7a7dff", cool: "#9ff0ff", deep: "#030b14", mid: "#0b2238", ink: "#effaff" },
  lightning: { primary: "#ffd83d", secondary: "#8fcfff", accent: "#b9a2ff", cool: "#6aa8ff", deep: "#07080f", mid: "#1d2140", ink: "#fffbe8" },
  chaos: { primary: "#9b5cff", secondary: "#3dffa2", accent: "#ff4fd8", cool: "#3dffa2", deep: "#08040f", mid: "#1f0f3a", ink: "#f4edff" },
};

const THEMES = {
  fire: { label: "Fogo", motif: 0, dir: 1, speed: 0.32, sway: 0.35, size: 1.8, flicker: 0, count: 110, alpha: 0.75 },
  infernal: { label: "Fogo infernal", motif: 0, dir: 1, speed: 0.22, sway: 0.5, size: 2.0, flicker: 0, count: 100, alpha: 0.7 },
  cold: { label: "Gelo", motif: 1, dir: -1, speed: 0.1, sway: 0.7, size: 2.1, flicker: 0, count: 130, alpha: 0.6 },
  lightning: { label: "Raio", motif: 2, dir: 0, speed: 0, sway: 0.08, size: 2.2, flicker: 1, count: 120, alpha: 0.9 },
  chaos: { label: "Caos", motif: 3, dir: 1, speed: 0.06, sway: 0.6, size: 4.5, flicker: 0, count: 70, alpha: 0.35 },
  physical: { label: "Físico", motif: 4, dir: -0.25, speed: 0.05, sway: 0.9, size: 1.4, flicker: 0, count: 120, alpha: 0.45 },
};

export function getPalette(name) {
  const key = PALETTES[name] ? name : "fire";
  const hex = PALETTES[key];
  const color = {};
  for (const [k, v] of Object.entries(hex)) color[k] = new THREE.Color(v);
  return { name: key, hex, color, theme: THEMES[key] };
}

export function applyCssPalette(pal) {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(pal.hex)) root.setProperty(`--${k}`, v);
}

export function sectionColors(pal, index) {
  const hsl = {};
  pal.color.mid.getHSL(hsl);
  const shift = [0, 0.012, -0.01, 0.018, -0.015][index % 5];
  const light = [1, 1.15, 0.88, 1.06, 0.94][index % 5];
  const inner = new THREE.Color().setHSL((hsl.h + shift + 1) % 1, Math.min(1, hsl.s * 1.05), Math.min(0.5, hsl.l * light));
  const outer = pal.color.deep.clone().lerp(inner, 0.18);
  const rimSet = [pal.color.primary, pal.color.secondary, pal.color.primary, pal.color.accent];
  return { inner, outer, rim: rimSet[index % rimSet.length].clone(), motif: pal.theme.motif };
}

export function hdr(color, intensity) {
  return color.clone().multiplyScalar(intensity);
}
