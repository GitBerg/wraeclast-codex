import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Pass } from "three/addons/postprocessing/Pass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createDust, createAmbient } from "./particles.js";
import { damp } from "./math.js";

export const CAM_Z = 12;
export const FOV = 30;

class LayeredRenderPass extends Pass {
  constructor(stage) {
    super();
    this.stage = stage;
    this.needsSwap = false;
  }

  render(renderer, writeBuffer, readBuffer) {
    const { camera, background, foreground, layers, clearColor } = this.stage;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.setClearColor(clearColor, 1);
    renderer.clear(true, true, true);
    renderer.render(background, camera);
    for (const scene of layers) {
      renderer.clearDepth();
      renderer.render(scene, camera);
    }
    renderer.clearDepth();
    renderer.render(foreground, camera);
  }
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = this.maxDpr;
    this.renderer.setPixelRatio(this.dpr);

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
    this.camera.position.set(0, 0, CAM_Z);
    this.clearColor = new THREE.Color("#000");
    this.layers = [];

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.background = new THREE.Scene();
    this.foreground = new THREE.Scene();

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new LayeredRenderPass(this));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.3, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.pointer = new THREE.Vector2();
    this.pointerSmooth = new THREE.Vector2();
    window.addEventListener("pointermove", (e) => {
      this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    });

    this.frameTimes = [];
    this.qualityCooldown = 2;
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  setPalette(pal) {
    this.palette = pal;
    this.clearColor.copy(pal.color.deep);
    if (this.dust) this.background.remove(this.dust.points);
    if (this.embers) this.foreground.remove(this.embers.points);
    this.dust = createDust(pal.color.secondary, 500);
    this.embers = createAmbient(pal.theme, pal.color.primary, pal.color.secondary);
    this.background.add(this.dust.points);
    this.foreground.add(this.embers.points);
  }

  createLayerScene() {
    const scene = new THREE.Scene();
    scene.environment = this.envMap;
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(4, 6, 8);
    scene.add(key);
    const rim = new THREE.DirectionalLight(this.palette ? this.palette.color.primary : 0xff8844, 1.6);
    rim.position.set(-6, -2, -4);
    scene.add(rim);
    return scene;
  }

  viewSize(z = 0) {
    const dist = CAM_Z - z;
    const height = 2 * dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    return { w: height * this.camera.aspect, h: height };
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(w, h);
    this.onResize?.();
  }

  adaptQuality(dt) {
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 90) this.frameTimes.shift();
    this.qualityCooldown -= dt;
    if (this.qualityCooldown > 0 || this.frameTimes.length < 60) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    let next = this.dpr;
    if (avg > 1 / 45 && this.dpr > 1) next = Math.max(1, this.dpr - 0.25);
    else if (avg < 1 / 58 && this.dpr < this.maxDpr) next = Math.min(this.maxDpr, this.dpr + 0.25);
    if (next !== this.dpr) {
      this.dpr = next;
      this.renderer.setPixelRatio(this.dpr);
      this.resize();
      this.frameTimes.length = 0;
    }
    this.qualityCooldown = 2;
  }

  updateCamera(dt) {
    const k = this.cameraLocked ? 0 : 1;
    this.pointerSmooth.x = damp(this.pointerSmooth.x, this.pointer.x * k, 3, dt);
    this.pointerSmooth.y = damp(this.pointerSmooth.y, this.pointer.y * k, 3, dt);
    this.camera.position.x = this.pointerSmooth.x * 0.3;
    this.camera.position.y = this.pointerSmooth.y * 0.18;
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
  }

  render(dt, time) {
    this.dust?.update(time);
    this.embers?.update(time);
    this.composer.render(dt);
    this.adaptQuality(dt);
  }
}
