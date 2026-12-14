import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Material } from "@babylonjs/core/Materials/material";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import "./style.css";

type Difficulty = "easy" | "normal" | "hard";
type Interactable = {
  id: string;
  label: string;
  position: Vector3;
  enabled: () => boolean;
  interact: () => void;
};
type CollisionRect = { minX: number; maxX: number; minZ: number; maxZ: number };
type SavedGame = {
  stage: number;
  difficulty: Difficulty;
  complete: boolean;
};
type Settings = {
  sensitivity: number;
  volume: number;
  quality: "low" | "medium" | "high";
  subtitles: boolean;
};

const STORAGE_KEY = "frontline-first-deployment-v1";
const SETTINGS_KEY = "frontline-settings-v1";
const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing UI element: ${id}`);
  return element as T;
};

const ui = {
  loading: byId<HTMLDivElement>("loading-screen"),
  main: byId<HTMLElement>("main-menu"),
  start: byId<HTMLButtonElement>("start-button"),
  continue: byId<HTMLButtonElement>("continue-button"),
  difficulty: byId<HTMLSelectElement>("difficulty-select"),
  settingsButton: byId<HTMLButtonElement>("settings-button"),
  settingsPanel: byId<HTMLElement>("settings-panel"),
  settingsClose: byId<HTMLButtonElement>("settings-close"),
  settingsSave: byId<HTMLButtonElement>("settings-save"),
  sensitivity: byId<HTMLInputElement>("sensitivity-slider"),
  volume: byId<HTMLInputElement>("volume-slider"),
  quality: byId<HTMLSelectElement>("quality-select"),
  subtitles: byId<HTMLInputElement>("subtitles-toggle"),
  pause: byId<HTMLElement>("pause-panel"),
  hud: byId<HTMLElement>("hud"),
  objective: byId<HTMLDivElement>("objective-text"),
  objectiveSub: byId<HTMLDivElement>("objective-subtext"),
  compass: byId<HTMLDivElement>("compass-value"),
  prompt: byId<HTMLDivElement>("interaction-prompt"),
  dialogue: byId<HTMLElement>("dialogue-panel"),
  dialogueSpeaker: byId<HTMLDivElement>("dialogue-speaker"),
  dialogueLine: byId<HTMLParagraphElement>("dialogue-line"),
  dialogueNext: byId<HTMLButtonElement>("dialogue-next"),
  toast: byId<HTMLDivElement>("toast"),
  mayaState: byId<HTMLSpanElement>("maya-state"),
  complete: byId<HTMLElement>("mission-complete"),
  resume: byId<HTMLButtonElement>("resume-button"),
  pauseSettingsButton: byId<HTMLButtonElement>("pause-settings-button"),
  restart: byId<HTMLButtonElement>("restart-button"),
  returnMenu: byId<HTMLButtonElement>("return-menu-button"),
  replay: byId<HTMLButtonElement>("replay-button"),
  completeMenu: byId<HTMLButtonElement>("complete-menu-button")
};

let engine: Engine | null = null;
let scene: Scene | null = null;
let camera: UniversalCamera | null = null;
let exitMarker: TransformNode | null = null;
let interactables: Interactable[] = [];
let currentStage = 0;
let difficulty: Difficulty = "normal";
let settings: Settings = { sensitivity: 3800, volume: 70, quality: "medium", subtitles: true };
let paused = false;
let missionActive = false;
let dialogueActive = false;
let currentDialogue: string[] = [];
let dialogueIndex = 0;
let dialogueDone: (() => void) | null = null;
let toastTimer = 0;
let jumpVelocity = 0;
let jumpHeight = 0;
let crouching = false;
let wasCrouching = false;
let savedBaseY = 1.7;
let playerX = 0;
let playerZ = -35;
let playerYaw = 0;
let playerPitch = 0;
let lastCompassText = "";
let lastPromptText = "";
let interactionRefreshTimer = 0;
let runtimeFaultReported = false;
const collisionRects: CollisionRect[] = [];
const treeBlockers: Array<{ x: number; z: number; radius: number }> = [];
const pressedKeys = new Set<string>();

const objectiveData = [
  ["Meet your team", "Report to Sgt. Hale in the staging area."],
  ["Inspect the communications terminal", "Check the terminal outside the operations building."],
  ["Find the technician", "Speak with Maya at the service bay."],
  ["Reach the rendezvous point", "Head to the marked point in the central yard."]
];

function loadSavedGame(): SavedGame | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as SavedGame;
    if (!Number.isInteger(parsed.stage) || parsed.stage < 0 || parsed.stage > 3) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveGame(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ stage: currentStage, difficulty, complete: false } satisfies SavedGame));
  } catch {
    showToast("Progress could not be saved in this browser.");
  }
}

function loadSettings(): void {
  try {
    const value = localStorage.getItem(SETTINGS_KEY);
    if (value) settings = { ...settings, ...(JSON.parse(value) as Partial<Settings>) };
  } catch {
    // Use safe defaults if browser storage is unavailable.
  }
  ui.sensitivity.value = String(settings.sensitivity);
  ui.volume.value = String(settings.volume);
  ui.quality.value = settings.quality;
  ui.subtitles.checked = settings.subtitles;
}

function saveSettings(): void {
  settings = {
    sensitivity: Number(ui.sensitivity.value),
    volume: Number(ui.volume.value),
    quality: ui.quality.value as Settings["quality"],
    subtitles: ui.subtitles.checked
  };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    showToast("Settings will only last for this session.");
  }
  if (camera) camera.angularSensibility = settings.sensitivity;
  if (engine) {
    const scale = settings.quality === "low" ? 1.7 : settings.quality === "high" ? 1 : 1.25;
    engine.setHardwareScalingLevel(scale);
  }
  ui.settingsPanel.classList.add("hidden");
}

function showToast(message: string): void {
  ui.toast.textContent = message;
  ui.toast.classList.remove("hidden");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ui.toast.classList.add("hidden"), 2600);
}

function reportRuntimeFault(stage: string, error: unknown): void {
  if (runtimeFaultReported) return;
  runtimeFaultReported = true;
  missionActive = false;
  paused = true;
  pressedKeys.clear();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`FRONTLINE ${stage} error:`, error);
  showToast(`FRONTLINE ${stage} error: ${detail}`);
}

function addCollisionRect(centerX: number, centerZ: number, width: number, depth: number, padding = 0.7): void {
  collisionRects.push({
    minX: centerX - width / 2 - padding,
    maxX: centerX + width / 2 + padding,
    minZ: centerZ - depth / 2 - padding,
    maxZ: centerZ + depth / 2 + padding
  });
}

function isPositionBlocked(x: number, z: number): boolean {
  // Keep the player inside the fenced playable area.
  if (x < -42 || x > 42 || z < -41 || z > 41) return true;

  for (const rect of collisionRects) {
    if (x > rect.minX && x < rect.maxX && z > rect.minZ && z < rect.maxZ) return true;
  }
  for (const tree of treeBlockers) {
    const dx = x - tree.x;
    const dz = z - tree.z;
    if (dx * dx + dz * dz < tree.radius * tree.radius) return true;
  }
  return false;
}

function setObjective(stage: number): void {
  const entry = objectiveData[Math.min(stage, objectiveData.length - 1)];
  ui.objective.textContent = entry[0];
  ui.objectiveSub.textContent = difficulty === "easy"
    ? `GUIDANCE ON · ${entry[1]}`
    : difficulty === "hard"
      ? "GUIDANCE LIMITED · Follow the site signage and squad dialogue."
      : entry[1];
  if (stage === 3) ui.mayaState.textContent = "SAFE";
}

function setStage(stage: number): void {
  currentStage = Math.max(0, Math.min(3, stage));
  setObjective(currentStage);
  exitMarker?.setEnabled(currentStage >= 3 && difficulty !== "hard");
  saveGame();
  if (currentStage === 1) showToast("New objective: inspect the communications terminal.");
  if (currentStage === 2) showToast("Communications are restored. Find Maya at the service bay.");
  if (currentStage === 3) showToast("Rendezvous point marked. Proceed to the central yard.");
}

function createMaterial(
  name: string,
  color: Color3,
  sceneRef: Scene,
  options: { emissive?: Color3; metallic?: number; roughness?: number } = {}
): StandardMaterial {
  const material = new StandardMaterial(name, sceneRef);
  material.diffuseColor = color;
  material.specularColor = new Color3(0.18, 0.18, 0.18);
  material.specularPower = 48;
  if (options.emissive) material.emissiveColor = options.emissive;
  return material;
}

function addBox(
  name: string,
  position: Vector3,
  size: { width: number; height: number; depth: number },
  material: Material,
  sceneRef: Scene,
  collidable = true
): Mesh {
  const mesh = MeshBuilder.CreateBox(name, size, sceneRef);
  mesh.position.copyFrom(position);
  mesh.material = material;
  mesh.checkCollisions = collidable;
  mesh.receiveShadows = true;
  return mesh;
}

function createBuilding(
  sceneRef: Scene,
  materials: Record<string, StandardMaterial>,
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  label: string
): void {
  const wall = 0.55;
  addBox(`${label}-floor`, new Vector3(x, 0.12, z), { width, height: 0.24, depth }, materials.concrete, sceneRef);
  addBox(`${label}-back`, new Vector3(x, height / 2, z - depth / 2), { width, height, depth: wall }, materials.wall, sceneRef);
  addBox(`${label}-left`, new Vector3(x - width / 2, height / 2, z), { width: wall, height, depth }, materials.wall, sceneRef);
  addBox(`${label}-right`, new Vector3(x + width / 2, height / 2, z), { width: wall, height, depth }, materials.wall, sceneRef);
  const frontZ = z + depth / 2;
  const doorGap = 3.2;
  const sideWidth = (width - doorGap) / 2;
  addBox(`${label}-front-left`, new Vector3(x - (doorGap + sideWidth) / 2, height / 2, frontZ), { width: sideWidth, height, depth: wall }, materials.wall, sceneRef);
  addBox(`${label}-front-right`, new Vector3(x + (doorGap + sideWidth) / 2, height / 2, frontZ), { width: sideWidth, height, depth: wall }, materials.wall, sceneRef);
  addBox(`${label}-door-header`, new Vector3(x, height - 0.45, frontZ), { width: doorGap, height: 0.9, depth: wall }, materials.trim, sceneRef);
  addBox(`${label}-roof`, new Vector3(x, height + 0.18, z), { width: width + 0.5, height: 0.36, depth: depth + 0.5 }, materials.roof, sceneRef);

  for (const offset of [-width * 0.32, width * 0.32]) {
    const windowMesh = addBox(
      `${label}-window-${offset}`,
      new Vector3(x + offset, height * 0.58, frontZ + 0.29),
      { width: 2.4, height: 1.1, depth: 0.08 },
      materials.glass,
      sceneRef,
      false
    );
    windowMesh.material = materials.glass;
  }

  addBox(`${label}-awning`, new Vector3(x, height * 0.72, frontZ + 1.5), { width: 5.6, height: 0.18, depth: 3.2 }, materials.trim, sceneRef);
  for (const dx of [-2.5, 2.5]) {
    addBox(`${label}-awning-post-${dx}`, new Vector3(x + dx, height * 0.36, frontZ + 2.7), { width: 0.16, height: height * 0.72, depth: 0.16 }, materials.trim, sceneRef);
  }
  addBox(`${label}-roof-unit`, new Vector3(x + width * 0.28, height + 0.62, z - 1), { width: 2.2, height: 0.7, depth: 1.5 }, materials.metal, sceneRef);
}

function createTree(sceneRef: Scene, x: number, z: number, trunkMat: Material, leafMat: Material): void {
  const trunk = MeshBuilder.CreateCylinder("tree-trunk", { height: 3.3, diameterTop: 0.25, diameterBottom: 0.48, tessellation: 7 }, sceneRef);
  trunk.position.set(x, 1.65, z);
  trunk.material = trunkMat;
  trunk.checkCollisions = true;
  const crown = MeshBuilder.CreateSphere("tree-crown", { diameter: 3.5, segments: 7 }, sceneRef);
  crown.position.set(x, 3.8, z);
  crown.scaling.y = 1.3;
  crown.material = leafMat;
  crown.checkCollisions = true;
}

function createFence(sceneRef: Scene, material: Material, start: number, end: number, z: number): void {
  for (let x = start; x <= end; x += 4) {
    addBox("fence-post", new Vector3(x, 1.15, z), { width: 0.16, height: 2.3, depth: 0.16 }, material, sceneRef);
  }
  addBox("fence-rail-top", new Vector3((start + end) / 2, 1.95, z), { width: end - start + 0.2, height: 0.12, depth: 0.12 }, material, sceneRef);
  addBox("fence-rail-bottom", new Vector3((start + end) / 2, 0.65, z), { width: end - start + 0.2, height: 0.12, depth: 0.12 }, material, sceneRef);
}

function createCharacter(
  sceneRef: Scene,
  name: string,
  position: Vector3,
  clothes: Material,
  accent: Material,
  markerColor: Color3
): TransformNode {
  const root = new TransformNode(name, sceneRef);
  root.position.copyFrom(position);

  const torso = MeshBuilder.CreateCylinder(`${name}-torso`, { height: 1.12, diameterTop: 0.62, diameterBottom: 0.78, tessellation: 10 }, sceneRef);
  torso.position.y = 1.25;
  torso.material = clothes;
  torso.parent = root;

  const vest = MeshBuilder.CreateBox(`${name}-vest`, { width: 0.69, height: 0.66, depth: 0.35 }, sceneRef);
  vest.position.set(0, 1.32, 0.03);
  vest.material = accent;
  vest.parent = root;

  const head = MeshBuilder.CreateSphere(`${name}-head`, { diameter: 0.47, segments: 10 }, sceneRef);
  head.position.y = 2.08;
  head.material = createMaterial(`${name}-skin`, new Color3(0.59, 0.46, 0.36), sceneRef);
  head.parent = root;

  const helmet = MeshBuilder.CreateSphere(`${name}-helmet`, { diameter: 0.53, segments: 10 }, sceneRef);
  helmet.scaling.y = 0.52;
  helmet.position.y = 2.25;
  helmet.material = accent;
  helmet.parent = root;

  for (const side of [-1, 1]) {
    const arm = MeshBuilder.CreateCylinder(`${name}-arm-${side}`, { height: 0.88, diameter: 0.2, tessellation: 8 }, sceneRef);
    arm.position.set(side * 0.46, 1.28, 0);
    arm.rotation.z = side * -0.16;
    arm.material = clothes;
    arm.parent = root;

    const leg = MeshBuilder.CreateCylinder(`${name}-leg-${side}`, { height: 0.86, diameter: 0.25, tessellation: 8 }, sceneRef);
    leg.position.set(side * 0.2, 0.48, 0);
    leg.material = accent;
    leg.parent = root;
  }

  const marker = MeshBuilder.CreateTorus(`${name}-marker`, { diameter: 0.88, thickness: 0.045, tessellation: 24 }, sceneRef);
  marker.position.y = 0.1;
  marker.rotation.x = Math.PI / 2;
  marker.material = createMaterial(`${name}-marker-mat`, markerColor, sceneRef, { emissive: markerColor.scale(0.55) });
  marker.parent = root;

  const nameOrb = MeshBuilder.CreateSphere(`${name}-marker-orb`, { diameter: 0.16, segments: 8 }, sceneRef);
  nameOrb.position.y = 2.65;
  nameOrb.material = marker.material;
  nameOrb.parent = root;

  return root;
}

function createConsole(sceneRef: Scene, materials: Record<string, StandardMaterial>, position: Vector3): void {
  addBox("comms-console-base", position.add(new Vector3(0, 0.58, 0)), { width: 2.5, height: 1.16, depth: 0.9 }, materials.metal, sceneRef);
  addBox("comms-console-screen-frame", position.add(new Vector3(0, 1.5, -0.16)), { width: 1.65, height: 0.92, depth: 0.14 }, materials.trim, sceneRef);
  addBox("comms-console-screen", position.add(new Vector3(0, 1.52, -0.065)), { width: 1.4, height: 0.68, depth: 0.025 }, materials.screen, sceneRef, false);
  for (let i = 0; i < 4; i++) {
    addBox("console-button", position.add(new Vector3(-0.65 + i * 0.42, 1.08, -0.45)), { width: 0.16, height: 0.08, depth: 0.12 }, materials.indicator, sceneRef, false);
  }
}

function buildWorld(sceneRef: Scene): void {
  const mats = {
    grass: createMaterial("grass", new Color3(0.24, 0.29, 0.24), sceneRef),
    concrete: createMaterial("concrete", new Color3(0.36, 0.38, 0.37), sceneRef),
    asphalt: createMaterial("asphalt", new Color3(0.13, 0.16, 0.17), sceneRef),
    wall: createMaterial("painted-concrete", new Color3(0.46, 0.48, 0.46), sceneRef),
    roof: createMaterial("roof", new Color3(0.19, 0.23, 0.23), sceneRef),
    trim: createMaterial("trim", new Color3(0.18, 0.25, 0.25), sceneRef),
    metal: createMaterial("metal", new Color3(0.25, 0.3, 0.31), sceneRef),
    glass: createMaterial("glass", new Color3(0.08, 0.18, 0.2), sceneRef, { emissive: new Color3(0.02, 0.08, 0.1) }),
    screen: createMaterial("screen", new Color3(0.07, 0.28, 0.31), sceneRef, { emissive: new Color3(0.05, 0.32, 0.36) }),
    indicator: createMaterial("indicator", new Color3(0.16, 0.75, 0.66), sceneRef, { emissive: new Color3(0.12, 0.6, 0.5) }),
    treeTrunk: createMaterial("tree-trunk", new Color3(0.24, 0.19, 0.14), sceneRef),
    leaves: createMaterial("tree-leaves", new Color3(0.17, 0.23, 0.18), sceneRef)
  };

  const ground = MeshBuilder.CreateGround("terrain", { width: 170, height: 170, subdivisions: 2 }, sceneRef);
  ground.position.y = -0.08;
  ground.material = mats.grass;
  ground.checkCollisions = true;

  const yard = MeshBuilder.CreateGround("central-yard", { width: 58, height: 82, subdivisions: 1 }, sceneRef);
  yard.position.y = -0.015;
  yard.material = mats.concrete;
  yard.checkCollisions = true;

  const accessRoad = MeshBuilder.CreateGround("access-road", { width: 8.5, height: 95, subdivisions: 1 }, sceneRef);
  accessRoad.position.set(0, 0.008, -2);
  accessRoad.material = mats.asphalt;

  for (let z = -42; z <= 43; z += 8) {
    addBox("road-marking", new Vector3(0, 0.018, z), { width: 0.13, height: 0.02, depth: 3.4 }, mats.concrete, sceneRef, false);
  }

  collisionRects.length = 0;
  treeBlockers.length = 0;
  createBuilding(sceneRef, mats, -19, -3, 18, 14, 5.3, "operations");
  createBuilding(sceneRef, mats, 22, -3, 15, 13, 4.7, "service-bay");
  addCollisionRect(-19, -3, 18, 14, 0.8);
  addCollisionRect(22, -3, 15, 13, 0.8);

  // Containers and covered storage give the yard a lived-in military logistics feel.
  const containerA = createMaterial("container-sage", new Color3(0.25, 0.32, 0.27), sceneRef);
  const containerB = createMaterial("container-slate", new Color3(0.22, 0.28, 0.31), sceneRef);
  addBox("container-a", new Vector3(-35, 1.25, 5), { width: 8, height: 2.5, depth: 2.8 }, containerA, sceneRef);
  addBox("container-b", new Vector3(-35, 1.25, 9), { width: 8, height: 2.5, depth: 2.8 }, containerB, sceneRef);
  addBox("storage-shed", new Vector3(38, 1.7, -16), { width: 7, height: 3.4, depth: 8 }, mats.roof, sceneRef);
  addCollisionRect(-35, 7, 8, 6.8, 0.8);
  addCollisionRect(38, -16, 7, 8, 0.8);

  // Perimeter barriers, fence lines, and bollards define the playable space.
  createFence(sceneRef, mats.metal, -43, -7, -43);
  createFence(sceneRef, mats.metal, 7, 43, -43);
  createFence(sceneRef, mats.metal, -43, -8, 43);
  createFence(sceneRef, mats.metal, 8, 43, 43);
  for (const x of [-5, -3, 3, 5]) {
    addBox("yard-bollard", new Vector3(x, 0.58, -13), { width: 0.42, height: 1.16, depth: 0.42 }, mats.metal, sceneRef);
    addCollisionRect(x, -13, 0.42, 0.42, 0.45);
  }

  for (const [x, z] of [
    [-48, -30], [-48, -12], [-47, 15], [-42, 33],
    [47, -30], [48, -8], [46, 17], [43, 35],
    [-30, 34], [-17, 36], [18, 35], [33, 31]
  ]) {
    createTree(sceneRef, x, z, mats.treeTrunk, mats.leaves);
    if (Math.abs(x) < 42) treeBlockers.push({ x, z, radius: 1.15 });
  }

  for (const z of [-28, -6, 18, 34]) {
    const pole = MeshBuilder.CreateCylinder("yard-light-pole", { height: 7, diameter: 0.16, tessellation: 8 }, sceneRef);
    pole.position.set(9.5, 3.5, z);
    pole.material = mats.metal;
    const lamp = MeshBuilder.CreateSphere("yard-light", { diameter: 0.4, segments: 8 }, sceneRef);
    lamp.position.set(9.5, 7.05, z);
    lamp.material = mats.indicator;
  }

  createConsole(sceneRef, mats, new Vector3(-19, 0, 9));

  const haleClothes = createMaterial("hale-uniform", new Color3(0.24, 0.3, 0.25), sceneRef);
  const haleVest = createMaterial("hale-vest", new Color3(0.16, 0.2, 0.18), sceneRef);
  const mayaClothes = createMaterial("maya-uniform", new Color3(0.32, 0.35, 0.3), sceneRef);
  const mayaVest = createMaterial("maya-vest", new Color3(0.2, 0.24, 0.22), sceneRef);

  createCharacter(sceneRef, "sergeant-hale", new Vector3(-5, 0, -21), haleClothes, haleVest, new Color3(0.3, 0.78, 0.66));
  createCharacter(sceneRef, "technician-maya", new Vector3(22, 0, 9), mayaClothes, mayaVest, new Color3(0.87, 0.68, 0.31));

  // The extraction marker is only enabled after the final conversation.
  const marker = new TransformNode("rendezvous-marker", sceneRef);
  marker.position.set(0, 0, 36);
  const ring = MeshBuilder.CreateTorus("rendezvous-ring", { diameter: 5.4, thickness: 0.12, tessellation: 32 }, sceneRef);
  ring.position.y = 0.12;
  ring.rotation.x = Math.PI / 2;
  ring.material = createMaterial("rendezvous-ring-material", new Color3(0.2, 0.78, 0.75), sceneRef, { emissive: new Color3(0.2, 0.78, 0.75) });
  ring.parent = marker;
  const beam = MeshBuilder.CreateCylinder("rendezvous-beam", { height: 4.5, diameter: 0.09, tessellation: 10 }, sceneRef);
  beam.position.y = 2.3;
  beam.material = createMaterial("rendezvous-beam-material", new Color3(0.15, 0.65, 0.63), sceneRef, { emissive: new Color3(0.1, 0.55, 0.55) });
  beam.parent = marker;
  marker.setEnabled(false);
  exitMarker = marker;

  interactables = [
    {
      id: "hale",
      label: "E — Talk to Sgt. Hale",
      position: new Vector3(-5, 1.3, -21),
      enabled: () => currentStage === 0,
      interact: () => openDialogue("Sgt. Hale", [
        "You're the last member of the response team. Welcome to the outpost.",
        "The communications system dropped out a few minutes ago. We have a technician looking into it.",
        "Check the terminal outside Operations. I'll stay here and keep the team organized."
      ], () => setStage(1))
    },
    {
      id: "terminal",
      label: "E — Inspect communications terminal",
      position: new Vector3(-19, 1.2, 10.5),
      enabled: () => currentStage === 1,
      interact: () => openDialogue("Communications Console", [
        "LOCAL STATUS: LINK UNAVAILABLE.",
        "A diagnostic log shows that the facility's backup power system has entered a fault state.",
        "The terminal restores the local network. The yard lights switch to emergency mode."
      ], () => {
        triggerPowerFailure(sceneRef);
        setStage(2);
      })
    },
    {
      id: "maya",
      label: "E — Talk to Maya",
      position: new Vector3(22, 1.3, 9),
      enabled: () => currentStage === 2,
      interact: () => openDialogue("Maya", [
        "That did it. The local network is back online.",
        "I checked the service bay and confirmed everyone here is accounted for.",
        "Hale is waiting at the rendezvous point. Let's regroup."
      ], () => setStage(3))
    }
  ];
}

function triggerPowerFailure(sceneRef: Scene): void {
  if (sceneRef.metadata?.powerEventDone) return;
  sceneRef.metadata = { ...(sceneRef.metadata ?? {}), powerEventDone: true };
  sceneRef.fogColor = new Color3(0.16, 0.2, 0.21);
  sceneRef.fogDensity = 0.0031;
  const emergency = new PointLight("emergency-light", new Vector3(-19, 3.4, 9), sceneRef);
  emergency.diffuse = new Color3(0.8, 0.22, 0.12);
  emergency.intensity = 1.15;
  emergency.range = 18;
  showToast("Backup lighting active. Local communications restored.");
}

function openDialogue(speaker: string, lines: string[], onDone: () => void): void {
  if (!camera || dialogueActive) return;
  dialogueActive = true;
  currentDialogue = lines;
  dialogueIndex = 0;
  dialogueDone = onDone;
  pressedKeys.clear();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  ui.dialogueSpeaker.textContent = speaker;
  ui.dialogueLine.textContent = lines[0] ?? "";
  ui.dialogueLine.classList.toggle("hidden", !settings.subtitles);
  ui.dialogue.classList.remove("hidden");
  ui.dialogueNext.innerHTML = lines.length > 1 ? 'Continue <span>›</span>' : 'Close <span>›</span>';
}function advanceDialogue(): void {
  if (!dialogueActive) return;
  dialogueIndex++;
  if (dialogueIndex < currentDialogue.length) {
    ui.dialogueLine.textContent = currentDialogue[dialogueIndex];
    ui.dialogueNext.innerHTML = dialogueIndex === currentDialogue.length - 1 ? 'Finish <span>›</span>' : 'Continue <span>›</span>';
    return;
  }
  dialogueActive = false;
  ui.dialogue.classList.add("hidden");
  const done = dialogueDone;
  dialogueDone = null;
  done?.();
  if (camera && missionActive && !paused) showToast("Click the scene to capture the mouse.");
}function nearestInteractable(): Interactable | null {
  if (!camera) return null;
  let nearest: Interactable | null = null;
  let nearestDistance = 3.25;
  for (const item of interactables) {
    if (!item.enabled()) continue;
    const distance = Vector3.Distance(camera.position, item.position);
    if (distance < nearestDistance) {
      nearest = item;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function interact(): void {
  const nearest = nearestInteractable();
  if (nearest) nearest.interact();
  else showToast("Move closer to an available interaction.");
}

function finishMission(): void {
  if (!missionActive) return;
  missionActive = false;
  paused = true;
  pressedKeys.clear();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  ui.prompt.classList.add("hidden");
  ui.hud.classList.add("hidden");
  ui.complete.classList.remove("hidden");
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ stage: 3, difficulty, complete: true } satisfies SavedGame));
  } catch {
    // Completion screen can still be shown without persistent storage.
  }
}function startEngineIfNeeded(): void {
  if (engine && scene && camera) return;

  engine = new Engine(canvas, false, {
    antialias: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "high-performance",
    adaptToDeviceRatio: false
  });
  scene = new Scene(engine);
  scene.clearColor = new Color4(0.48, 0.55, 0.57, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = new Color3(0.48, 0.55, 0.57);
  scene.fogDensity = 0.0022;
  // The player controller uses simple 2D blockers; Babylon's collision system is not needed.

  const ambient = new HemisphericLight("ambient-light", new Vector3(0, 1, 0), scene);
  ambient.intensity = 0.82;
  ambient.diffuse = new Color3(0.78, 0.82, 0.8);
  ambient.groundColor = new Color3(0.28, 0.31, 0.29);

  const sun = new DirectionalLight("sun-light", new Vector3(-0.45, -1, 0.28), scene);
  sun.position = new Vector3(35, 60, -25);
  sun.intensity = 1.2;

  camera = new UniversalCamera("player-camera", new Vector3(0, 1.65, -35), scene);
  camera.rotation.set(0, 0, 0);
  camera.keysUp = [];
  camera.keysDown = [];
  camera.keysLeft = [];
  camera.keysRight = [];
  camera.checkCollisions = false;
  camera.applyGravity = false;

  // The camera does not attach Babylon input handlers. Pointer-lock mouse-look
  // and keyboard movement are controlled by our own small event listeners.
  playerX = 0;
  playerZ = -35;
  playerYaw = 0;
  playerPitch = 0;

  // Movement uses lightweight, predictable 2D blockers instead of the engine's
  // recursive mesh-collision solver. This keeps input responsive under pointer lock.
  buildWorld(scene);
  // Update the player before rendering, rather than mutating the camera from a
  // scene pre-render observer. Keep the render loop alive if an update throws.
  engine.runRenderLoop(() => {
    const activeScene = scene;
    if (!activeScene) return;
    try {
      updateFrame();
    } catch (error) {
      reportRuntimeFault("movement update", error);
    }
    try {
      activeScene.render();
    } catch (error) {
      reportRuntimeFault("scene render", error);
    }
  });
  window.addEventListener("resize", () => engine?.resize());
  const scale = settings.quality === "low" ? 1.7 : settings.quality === "high" ? 1 : 1.25;
  engine.setHardwareScalingLevel(scale);
  ui.loading.classList.add("hidden");
}

function resetPlayerForStage(stage: number): void {
  if (!camera) return;
  const spawns = [
    new Vector3(0, 1.65, -35),
    new Vector3(-12, 1.65, 10),
    new Vector3(12, 1.65, 8),
    new Vector3(0, 1.65, 20)
  ];
  camera.position.copyFrom(spawns[stage] ?? spawns[0]);
  playerX = camera.position.x;
  playerZ = camera.position.z;
  playerYaw = 0;
  playerPitch = 0;
  camera.rotation.set(0, 0, 0);
  jumpVelocity = 0;
  jumpHeight = 0;
  pressedKeys.clear();
  interactionRefreshTimer = 0;
  lastCompassText = "";
  lastPromptText = "";
}function beginDeployment(resume: boolean): void {
  runtimeFaultReported = false;
  difficulty = ui.difficulty.value as Difficulty;
  if (resume) {
    const saved = loadSavedGame();
    if (saved) {
      currentStage = saved.complete ? 0 : saved.stage;
      difficulty = saved.difficulty;
    }
  } else {
    currentStage = 0;
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }

  startEngineIfNeeded();
  resetPlayerForStage(currentStage);
  setObjective(currentStage);
  if (currentStage >= 2 && scene) triggerPowerFailure(scene);
  exitMarker?.setEnabled(currentStage >= 3 && difficulty !== "hard");
  missionActive = true;
  paused = false;
  dialogueActive = false;
  ui.main.classList.add("hidden");
  ui.complete.classList.add("hidden");
  ui.pause.classList.add("hidden");
  ui.hud.classList.remove("hidden");
  ui.dialogue.classList.add("hidden");
  canvas.focus();
  showToast("Click the scene to capture the mouse. WASD moves; E interacts.");
}function updateFrame(): void {
  if (!camera || !scene || !missionActive) return;

  const dt = Math.min((engine?.getDeltaTime() ?? 16.67) / 1000, 0.025);
  const sprinting = pressedKeys.has("ShiftLeft") || pressedKeys.has("ShiftRight");
  crouching = pressedKeys.has("ControlLeft") || pressedKeys.has("ControlRight");

  // Scalar movement avoids the engine collision solver and camera input system.
  const forwardInput = (pressedKeys.has("KeyW") ? 1 : 0) - (pressedKeys.has("KeyS") ? 1 : 0);
  const sideInput = (pressedKeys.has("KeyD") ? 1 : 0) - (pressedKeys.has("KeyA") ? 1 : 0);
  const inputLength = Math.hypot(forwardInput, sideInput);

  if (inputLength > 0) {
    const f = forwardInput / inputLength;
    const r = sideInput / inputLength;
    const sinYaw = Math.sin(playerYaw);
    const cosYaw = Math.cos(playerYaw);
    const speed = crouching ? 1.8 : sprinting ? 5.4 : 3.2;
    const dx = (sinYaw * f + cosYaw * r) * speed * dt;
    const dz = (cosYaw * f - sinYaw * r) * speed * dt;

    const nextX = playerX + dx;
    if (!isPositionBlocked(nextX, playerZ)) playerX = nextX;
    const nextZ = playerZ + dz;
    if (!isPositionBlocked(playerX, nextZ)) playerZ = nextZ;
  }

  if (jumpVelocity !== 0 || jumpHeight > 0) {
    jumpVelocity -= 11.5 * dt;
    jumpHeight += jumpVelocity * dt;
    if (jumpHeight <= 0) {
      jumpHeight = 0;
      jumpVelocity = 0;
    }
  }

  camera.position.set(playerX, (crouching ? 1.2 : 1.65) + jumpHeight, playerZ);
  camera.rotation.set(playerPitch, playerYaw, 0);

  const heading = (playerYaw * 180 / Math.PI + 360) % 360;
  const roundedHeading = Math.round(heading);
  const cardinal = heading < 45 || heading >= 315 ? "N" : heading < 135 ? "E" : heading < 225 ? "S" : "W";
  const compassText = `${cardinal} <span>${String(roundedHeading).padStart(3, "0")}°</span>`;
  if (compassText !== lastCompassText) {
    ui.compass.innerHTML = compassText;
    lastCompassText = compassText;
  }

  if (!dialogueActive && !paused) {
    interactionRefreshTimer -= dt;
    if (interactionRefreshTimer <= 0) {
      interactionRefreshTimer = 0.12;
      const nearest = nearestInteractable();
      const promptText = nearest?.label ?? "";
      if (promptText !== lastPromptText) {
        lastPromptText = promptText;
        if (promptText) {
          ui.prompt.textContent = promptText;
          ui.prompt.classList.remove("hidden");
        } else {
          ui.prompt.classList.add("hidden");
        }
      }
    }
    if (currentStage === 3 && exitMarker) {
      const dx = playerX - exitMarker.position.x;
      const dz = playerZ - exitMarker.position.z;
      if (dx * dx + dz * dz < 3.4 * 3.4) finishMission();
    }
  }
}function pauseGame(): void {
  if (!missionActive || dialogueActive || paused) return;
  paused = true;
  pressedKeys.clear();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  ui.pause.classList.remove("hidden");
  ui.prompt.classList.add("hidden");
}function resumeGame(): void {
  paused = false;
  ui.pause.classList.add("hidden");
  canvas.focus();
  void canvas.requestPointerLock?.();
}function returnToMenu(): void {
  missionActive = false;
  paused = false;
  dialogueActive = false;
  pressedKeys.clear();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  ui.pause.classList.add("hidden");
  ui.hud.classList.add("hidden");
  ui.complete.classList.add("hidden");
  ui.dialogue.classList.add("hidden");
  ui.main.classList.remove("hidden");
  refreshContinueButton();
}function refreshContinueButton(): void {
  const saved = loadSavedGame();
  if (saved && saved.stage > 0 && !saved.complete) ui.continue.classList.remove("hidden");
  else ui.continue.classList.add("hidden");
}

function setupEvents(): void {
  window.addEventListener("error", (event) => {
    reportRuntimeFault("browser runtime", event.error ?? event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    reportRuntimeFault("async runtime", event.reason);
  });
  ui.start.addEventListener("click", () => beginDeployment(false));
  ui.continue.addEventListener("click", () => beginDeployment(true));
  ui.settingsButton.addEventListener("click", () => ui.settingsPanel.classList.remove("hidden"));
  ui.settingsClose.addEventListener("click", () => ui.settingsPanel.classList.add("hidden"));
  ui.settingsSave.addEventListener("click", saveSettings);
  ui.resume.addEventListener("click", resumeGame);
  ui.pauseSettingsButton.addEventListener("click", () => ui.settingsPanel.classList.remove("hidden"));
  ui.restart.addEventListener("click", () => beginDeployment(false));
  ui.returnMenu.addEventListener("click", returnToMenu);
  ui.dialogueNext.addEventListener("click", advanceDialogue);
  ui.replay.addEventListener("click", () => beginDeployment(false));
  ui.completeMenu.addEventListener("click", returnToMenu);

  canvas.tabIndex = 0;
  canvas.addEventListener("click", () => {
    if (missionActive && !paused && !dialogueActive && document.pointerLockElement !== canvas) {
      const result = canvas.requestPointerLock?.();
      if (result && typeof result.catch === "function") {
        result.catch(() => showToast("Mouse capture was blocked. Click the game again to retry."));
      }
    }
  });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement !== canvas) pressedKeys.clear();
  });
  document.addEventListener("pointerlockerror", () => {
    showToast("Mouse capture failed. Click inside the game to retry.");
  });

  window.addEventListener("mousemove", (event) => {
    if (document.pointerLockElement !== canvas || !missionActive || paused || dialogueActive) return;
    const sensitivity = Math.max(1000, settings.sensitivity);
    playerYaw += event.movementX / sensitivity;
    playerPitch += event.movementY / sensitivity;
    playerPitch = Math.max(-1.42, Math.min(1.42, playerPitch));
  });

  window.addEventListener("keydown", (event) => {
    if (missionActive && !paused && !dialogueActive) {
      pressedKeys.add(event.code);
      if (["KeyW", "KeyA", "KeyS", "KeyD", "Space", "ControlLeft", "ControlRight"].includes(event.code)) {
        event.preventDefault();
      }
    }
    if (event.code === "Escape") {
      if (missionActive && !dialogueActive && !paused) pauseGame();
      return;
    }
    if (!missionActive || paused || dialogueActive) return;
    if (event.code === "KeyE" && !event.repeat) {
      event.preventDefault();
      interact();
    }
    if (event.code === "Space" && !event.repeat && !crouching && jumpVelocity === 0 && jumpHeight === 0) {
      event.preventDefault();
      jumpVelocity = 4.2;
    }
  });

  window.addEventListener("keyup", (event) => {
    pressedKeys.delete(event.code);
  });

  window.addEventListener("blur", () => {
    pressedKeys.clear();
    if (missionActive && !paused && !dialogueActive) pauseGame();
  });
}loadSettings();
setupEvents();
refreshContinueButton();
ui.loading.classList.add("hidden");
