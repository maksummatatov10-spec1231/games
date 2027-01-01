import * as THREE from 'three';

// «Переправа» —独立的 procedural world and game systems, made for this project.
const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const TAU = Math.PI * 2;

const VEHICLES = {
  fast: {
    key: 'fast', name: 'ЛЁГКАЯ «ВЕТЕР»', short: 'лёгкая «Ветер»',
    maxHealth: 100, speed: 18, turn: 1.75, reload: 1.15, damage: 28, shellSpeed: 105,
    scale: 1, description: 'Быстрая и манёвренная'
  },
  armored: {
    key: 'armored', name: 'БРОНИРОВАННАЯ «ГРОМ»', short: 'бронированная «Гром»',
    maxHealth: 180, speed: 11.5, turn: 1.2, reload: 1.65, damage: 42, shellSpeed: 92,
    scale: 1.16, description: 'Тяжёлая и защищённая'
  }
};

const MISSIONS = [
  {
    title: 'Захват переправы', short: 'Мост через реку',
    objective: 'Зачистите мост и удерживайте переправу.',
    hint: 'Цель: мост через реку', start: [-58, 0], heading: Math.PI / 2,
    enemies: [[-5, 3], [8, -3], [17, 4]], captureTime: 3
  },
  {
    title: 'Отстоять двор', short: 'Двор у реки',
    objective: 'Отстоять двор 25 секунд и не допустить его уничтожения.',
    hint: 'Цель: двор на восточном берегу', start: [28, 20], heading: 0,
    enemies: [[25, 65], [65, 65], [45, 82], [75, 40]], duration: 25
  },
  {
    title: 'Северная дорога', short: 'Дорога на север',
    objective: 'Проедьте по северной дороге и зачистите блокпост.',
    hint: 'Цель: северный блокпост', start: [45, 15], heading: Math.PI,
    enemies: [[45, -22], [45, -52], [65, -70]], requiredKills: 2, checkpoint: [45, -84]
  },
  {
    title: 'Полигон', short: 'Мишени на полигоне',
    objective: 'Поражайте мишени на полигоне.',
    hint: 'Цель: четыре мишени', start: [45, -76], heading: Math.PI,
    enemies: [[20, -88], [70, -88]], targets: [[25, -105], [45, -115], [65, -105], [45, -92]]
  }
];

const YARD = new THREE.Vector3(45, 0, 45);
const CHECKPOINT = new THREE.Vector3(45, 0, -84);
const RANGE = new THREE.Vector3(45, 0, -108);
const WORLD_LIMIT = 108;

let scene, camera, renderer, world, dynamicGroup, effectsGroup;
let player = null;
let selectedVehicle = 'fast';
let state = 'menu';
let missionIndex = 0;
let enemies = [];
let targets = [];
let projectiles = [];
let effects = [];
let hitMeshes = [];
let obstacles = [];
let waterWaves = [];
let objectiveMarker = null;
let objectivePosition = new THREE.Vector3();
let missionElapsed = 0;
let missionKills = 0;
let targetsDestroyed = 0;
let targetsTotal = 0;
let captureProgress = 0;
let defendTimer = 0;
let waveSpawned = false;
let yardHealth = 100;
let checkpointReached = false;
let playerSpeed = 0;
let playerHealth = 100;
let engineHealth = 100;
let aimYaw = 0;
let aimPitch = -0.035;
let optics = false;
let muted = false;
let audioContext = null;
let lastTime = 0;
let menuTime = 0;
let toastUntil = 0;
let bannerUntil = 0;
let hitMarkerUntil = 0;
let damageFlashUntil = 0;
let cameraShake = 0;
let enemyId = 0;
let resultKind = 'mission';
let keys = Object.create(null);
let mouseDragging = false;
let helpOpen = false;
let testMode = new URLSearchParams(location.search).has('test');

const raycaster = new THREE.Raycaster();
const centerScreen = new THREE.Vector2(0, 0);
const tempVec = new THREE.Vector3();
const tempVec2 = new THREE.Vector3();
const tempVec3 = new THREE.Vector3();

function angleDifference(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}
function angleLerp(a, b, t) {
  return a + angleDifference(a, b) * clamp(t, 0, 1);
}
function angleTo(dx, dz) {
  return Math.atan2(dx, dz);
}
function distance2D(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
function forwardFrom(angle) {
  return new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
}
function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
const random = seededRandom(481516);

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.82, metalness: 0.04, flatShading: true, ...options
  });
}
function basicMaterial(color, options = {}) {
  return new THREE.MeshBasicMaterial({ color, ...options });
}
function addBox(parent, w, h, d, color, x, y, z, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color, options.material || {}));
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow !== false;
  mesh.receiveShadow = options.receiveShadow !== false;
  if (options.rotation) mesh.rotation.set(...options.rotation);
  parent.add(mesh);
  return mesh;
}
function addCylinder(parent, radiusTop, radiusBottom, height, segments, color, x, y, z, options = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material(color, options.material || {}));
  mesh.position.set(x, y, z);
  mesh.castShadow = options.castShadow !== false;
  mesh.receiveShadow = options.receiveShadow !== false;
  if (options.rotation) mesh.rotation.set(...options.rotation);
  parent.add(mesh);
  return mesh;
}
function addGround(parent, x, z, w, d, color, y = 0, options = {}) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material(color, options.material || {}));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function addRing(parent, radius, color, x, y, z, opacity = 0.7) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.88, radius, 48),
    basicMaterial(color, { transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function makeTextSprite(text, color = '#f4d58a', background = 'rgba(18,30,30,.88)', scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
  ctx.fillStyle = color;
  ctx.font = 'bold 42px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(13 * scale, 3.25 * scale, 1);
  return sprite;
}

function buildWorld() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9eb9bd);
  scene.fog = new THREE.Fog(0x9eb9bd, 82, 225);
  world = new THREE.Group();
  dynamicGroup = new THREE.Group();
  effectsGroup = new THREE.Group();
  scene.add(world, dynamicGroup, effectsGroup);

  const hemisphere = new THREE.HemisphereLight(0xe3eee2, 0x46513c, 2.1);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffe1ad, 3.0);
  sun.position.set(-45, 85, 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -115;
  sun.shadow.camera.right = 115;
  sun.shadow.camera.top = 115;
  sun.shadow.camera.bottom = -115;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 240;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x9fc5d0, 0.55);
  fill.position.set(60, 35, -70);
  scene.add(fill);

  // The river splits the terrain into two original, low-poly banks.
  addGround(world, 0, 0, 260, 260, 0x3f5147, -2.1);
  addGround(world, -65.5, 0, 109, 240, 0x66774f, 0);
  addGround(world, 65.5, 0, 109, 240, 0x66774f, 0);
  addGround(world, -12.7, 0, 3.4, 240, 0xa3916b, -0.06);
  addGround(world, 12.7, 0, 3.4, 240, 0xa3916b, -0.06);
  const waterMaterial = material(0x477f91, { transparent: true, opacity: 0.88, roughness: 0.25, metalness: 0.18 });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(22, 240), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -1.05, 0);
  water.receiveShadow = true;
  world.add(water);
  for (let i = 0; i < 42; i++) {
    const wave = addBox(world, 1.5 + random() * 4.5, 0.025, 0.12 + random() * 0.18, 0x8fb8bd,
      (random() - 0.5) * 18, -0.98, (random() - 0.5) * 225,
      { castShadow: false, receiveShadow: false, material: { transparent: true, opacity: 0.42 } });
    waterWaves.push(wave);
  }

  // Roads: the main crossing and the northern/southern yard roads.
  addGround(world, -66, 0, 108, 12, 0x8b8065, 0.035);
  addGround(world, 66, 0, 108, 12, 0x8b8065, 0.035);
  addGround(world, 45, -60, 10, 120, 0x8b8065, 0.04);
  addGround(world, 45, 60, 10, 120, 0x8b8065, 0.04);
  for (let x = -105; x <= 105; x += 12) {
    if (Math.abs(x) > 15) addBox(world, 4, 0.035, 0.22, 0xc0b58d, x, 0.075, 0, { castShadow: false });
  }
  for (let z = -105; z <= 105; z += 12) {
    if (Math.abs(z) > 15) addBox(world, 0.22, 0.035, 4, 0xc0b58d, 45, 0.08, z, { castShadow: false });
  }

  // Bridge deck, supports and rails are deliberately simple original geometry.
  const bridge = new THREE.Group();
  world.add(bridge);
  addBox(bridge, 29, 1.0, 12, 0x6e6655, 0, 0, 0);
  addBox(bridge, 29, 0.09, 9.2, 0x918468, 0, 0.55, 0);
  for (const side of [-1, 1]) {
    addBox(bridge, 29, 0.25, 0.28, 0x4c5148, 0, 1.35, side * 5.85);
    addBox(bridge, 29, 0.18, 0.22, 0x4c5148, 0, 0.85, side * 5.85);
    for (let x = -13; x <= 13; x += 4.3) {
      addBox(bridge, 0.28, 1.65, 0.28, 0x4c5148, x, 0.85, side * 5.85);
    }
  }
  for (const x of [-10, 0, 10]) {
    for (const z of [-4.5, 4.5]) addBox(bridge, 1.0, 2.8, 1.0, 0x575b50, x, -1.25, z);
  }
  const bridgeLabel = makeTextSprite('ПЕРЕПРАВА', '#f4d58a', 'rgba(18,30,30,.82)', 0.72);
  bridgeLabel.position.set(0, 4.5, -6.5);
  bridge.add(bridgeLabel);

  // Cultivated fields with individual crop rows.
  addField(-66, 53, 46, 34, 0);
  addField(76, 48, 42, 32, 1);
  addField(79, -47, 42, 34, 2);
  addField(-67, -53, 42, 32, 3);

  // Yard buildings, fences and supplies.
  addGround(world, 45, 45, 45, 43, 0x8b8265, 0.045);
  addHouse(27, 36, 12, 10, 6, 0xa89a7b);
  addHouse(63, 36, 12, 10, 6, 0x9b8e74);
  addHouse(27, 57, 10, 9, 5, 0xb0a083);
  addFenceLine(24, 24, 41, 24);
  addFenceLine(49, 24, 66, 24);
  addFenceLine(24, 66, 41, 66);
  addFenceLine(49, 66, 66, 66);
  addFenceLine(24, 24, 24, 66);
  addFenceLine(66, 24, 66, 66);
  for (const [x, z] of [[39, 39], [51, 51], [57, 58], [34, 51]]) {
    addBox(world, 2.2, 1.5, 2.2, 0x7b6548, x, 0.8, z);
    addBox(world, 2.3, 0.12, 2.3, 0xb29a6c, x, 1.58, z);
  }
  addFlag(45, 45, 'ДВОР');
  const yardLabel = makeTextSprite('ДВОР', '#f4d58a', 'rgba(18,30,30,.82)', 0.78);
  yardLabel.position.set(45, 7, 45);
  world.add(yardLabel);

  // Northern checkpoint and the shooting range.
  addGround(world, 45, -84, 28, 22, 0x807b60, 0.045);
  addBox(world, 34, 0.35, 1.0, 0x5c6254, 45, 0.2, -84);
  for (const x of [29, 61]) {
    addBox(world, 1.0, 3.4, 1.0, 0x5c6254, x, 1.7, -84);
    const lamp = addBox(world, 1.3, 0.35, 1.3, 0xe7b85c, x, 3.5, -84, { material: { emissive: 0x6b4c16, emissiveIntensity: 0.5 } });
    lamp.castShadow = false;
  }
  const checkpointLabel = makeTextSprite('БЛОКПОСТ', '#f4d58a', 'rgba(18,30,30,.82)', 0.72);
  checkpointLabel.position.set(45, 5.5, -84);
  world.add(checkpointLabel);
  addGround(world, 45, -108, 76, 48, 0x857b60, 0.045);
  for (const x of [12, 78]) {
    addBox(world, 1.0, 3.0, 42, 0x5c6254, x, 1.5, -108);
  }
  addBox(world, 68, 0.5, 1.0, 0x5c6254, 45, 0.25, -132);
  const rangeLabel = makeTextSprite('ПОЛИГОН', '#f4d58a', 'rgba(18,30,30,.82)', 0.86);
  rangeLabel.position.set(45, 7, -108);
  world.add(rangeLabel);
  for (const [x, z] of [[18, -96], [72, -96], [18, -120], [72, -120]]) {
    addBox(world, 5, 1.3, 1.2, 0x6c6b58, x, 0.65, z, { rotation: [0, 0.25, 0] });
  }

  // Trees and rocks are placed deterministically, away from the playable roads.
  const treePositions = [
    [-92, 15], [-82, -18], [-48, 18], [-38, -22], [-92, 88], [-50, 91],
    [88, 16], [94, 78], [82, 88], [18, 82], [16, 56], [18, -35],
    [82, -82], [94, -102], [16, -112], [92, -42], [18, 18], [-28, 84]
  ];
  for (const [x, z] of treePositions) addTree(x, z, 0.8 + random() * 0.55);
  for (let i = 0; i < 24; i++) {
    const x = (random() - 0.5) * 195;
    const z = (random() - 0.5) * 195;
    if (Math.abs(x) < 18 || Math.abs(z) < 12 || Math.abs(x - 45) < 10 || (x > 20 && x < 70 && z > 18 && z < 72) || (z < -75 && x > 5 && x < 85)) continue;
    addTree(x, z, 0.65 + random() * 0.5);
  }
  for (let i = 0; i < 25; i++) {
    const x = (random() - 0.5) * 190;
    const z = (random() - 0.5) * 190;
    if (Math.abs(x) < 16 || Math.abs(x - 45) < 8) continue;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 + random() * 1.1, 0), material(0x7b8070));
    rock.position.set(x, 0.45, z);
    rock.scale.y = 0.55;
    rock.castShadow = true;
    rock.receiveShadow = true;
    world.add(rock);
  }
}

function addField(x, z, w, d, variant) {
  const colors = [0x788653, 0x8b8b55, 0x6f8054, 0x92865a];
  addGround(world, x, z, w, d, colors[variant], 0.025);
  const rowColor = variant % 2 ? 0xb0a263 : 0xa5a46a;
  const rows = Math.floor(w / 3);
  for (let i = 0; i < rows; i++) {
    const rowX = x - w / 2 + 1.5 + i * 3;
    addBox(world, 0.65, 0.16, d - 3, rowColor, rowX, 0.12, z, { castShadow: false });
  }
  for (let i = 0; i < 5; i++) {
    addBox(world, w, 0.04, 0.18, 0x5f7048, x, 0.07, z - d / 2 + 3 + i * (d - 6) / 4, { castShadow: false });
  }
}
function addHouse(x, z, w, d, h, color) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  world.add(group);
  addBox(group, w, h, d, color, 0, h / 2, 0);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, h * 0.55, 4), material(0x5c5548));
  roof.position.y = h + h * 0.27;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);
  addBox(group, 2.0, 3.0, 0.25, 0x4c4639, 0, 1.5, d / 2 + 0.14);
  for (const side of [-1, 1]) {
    addBox(group, 2.0, 1.7, 0.25, 0x8fb0b0, side * w * 0.28, h * 0.58, d / 2 + 0.15, { material: { emissive: 0x273b3b, emissiveIntensity: 0.25 } });
  }
  addBox(group, 1.0, 2.4, 1.0, 0x6b5d4c, w * 0.28, h + 1.1, -d * 0.2);
  obstacles.push({ x, z, r: Math.max(w, d) * 0.58 });
}
function addFenceLine(x1, z1, x2, z2) {
  const length = Math.hypot(x2 - x1, z2 - z1);
  const count = Math.max(1, Math.round(length / 3));
  const angle = angleTo(x2 - x1, z2 - z1);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    addBox(world, 0.22, 1.5, 0.22, 0x5b5141, lerp(x1, x2, t), 0.75, lerp(z1, z2, t));
  }
  for (const y of [0.55, 1.1]) {
    const rail = addBox(world, 0.16, 0.16, length, 0x6b5b45, (x1 + x2) / 2, y, (z1 + z2) / 2);
    rail.rotation.y = angle;
  }
}
function addFlag(x, z, text) {
  addCylinder(world, 0.09, 0.12, 6.5, 8, 0x4b5147, x, 3.25, z);
  const flag = addBox(world, 2.8, 1.25, 0.08, 0xd5a34f, x + 1.4, 5.6, z, { castShadow: false });
  flag.rotation.y = -0.15;
  const label = makeTextSprite(text, '#f4d58a', 'rgba(18,30,30,.75)', 0.55);
  label.position.set(x, 7.5, z);
  world.add(label);
}
function addTree(x, z, scale = 1) {
  if (Math.abs(x) < 15 || Math.abs(z) < 10 || Math.abs(x - 45) < 8 || (x > 20 && x < 70 && z > 18 && z < 72) || (z < -75 && x > 5 && x < 85)) return;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.scale.setScalar(scale);
  world.add(group);
  addCylinder(group, 0.32, 0.48, 3.8, 7, 0x675441, 0, 1.9, 0);
  const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(2.25, 1), material(random() > 0.5 ? 0x3f6648 : 0x4e714b));
  foliage.position.y = 4.7;
  foliage.scale.set(0.85, 1.25, 0.85);
  foliage.castShadow = true;
  foliage.receiveShadow = true;
  group.add(foliage);
  const top = new THREE.Mesh(new THREE.ConeGeometry(1.65, 3.4, 7), material(0x426b49));
  top.position.y = 6.5;
  top.castShadow = true;
  group.add(top);
  obstacles.push({ x, z, r: 1.25 * scale });
}

function createTank(kind, vehicleKey = 'fast') {
  const group = new THREE.Group();
  const hull = new THREE.Group();
  group.add(hull);
  const isArmored = kind === 'player' && vehicleKey === 'armored';
  const bodyColor = kind === 'player' ? (isArmored ? 0x66765d : 0x7f8e68) : 0x8e5144;
  const trackColor = kind === 'player' ? 0x303b35 : 0x3b3430;
  const scale = kind === 'player' ? VEHICLES[vehicleKey].scale : 1;
  group.scale.setScalar(scale);
  addBox(hull, 3.3, 1.05, 4.5, bodyColor, 0, 1.05, 0);
  addBox(hull, 2.7, 0.45, 3.8, bodyColor, 0, 1.72, -0.1);
  for (const side of [-1, 1]) {
    addBox(hull, 0.68, 0.85, 5.0, trackColor, side * 1.72, 0.55, 0);
    for (let z = -1.8; z <= 1.8; z += 0.9) {
      addCylinder(hull, 0.36, 0.36, 0.72, 10, 0x59615a, side * 1.72, 0.55, z, { rotation: [0, 0, Math.PI / 2] });
    }
  }
  addBox(hull, 0.18, 0.18, 4.7, 0xa1a58a, 0, 1.65, 0, { castShadow: false });
  const turret = new THREE.Group();
  turret.position.set(0, 1.95, -0.15);
  group.add(turret);
  addCylinder(turret, 1.18, 1.38, 0.78, 8, bodyColor, 0, 0, 0);
  addCylinder(turret, 0.52, 0.62, 0.22, 8, bodyColor, 0.35, 0.48, -0.25);
  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0, 0.12, 0.65);
  turret.add(barrelPivot);
  const barrel = addCylinder(barrelPivot, 0.12, 0.18, 3.8, 10, kind === 'player' ? 0x596557 : 0x553c35, 0, 0, 1.9, { rotation: [Math.PI / 2, 0, 0] });
  barrel.castShadow = true;
  addCylinder(barrelPivot, 0.22, 0.22, 0.4, 10, 0x39433c, 0, 0, 3.85, { rotation: [Math.PI / 2, 0, 0] });
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 4.1);
  barrelPivot.add(muzzle);
  addBox(group, 0.06, 2.1, 0.06, 0x3d4941, -1.0, 3.1, -0.8, { castShadow: false });
  const ring = addRing(group, kind === 'player' ? 2.5 : 2.25, kind === 'player' ? 0xe7b85c : 0xd96c5c, 0, 0.06, 0, 0.5);
  ring.rotation.x = -Math.PI / 2;
  return { group, hull, turret, barrelPivot, muzzle, ring, kind, vehicleKey };
}

function createPlayer() {
  if (player) scene.remove(player.group);
  player = createTank('player', selectedVehicle);
  scene.add(player.group);
  player.group.visible = state !== 'menu';
}
function resetPlayerForMission() {
  const mission = MISSIONS[missionIndex];
  const stats = VEHICLES[selectedVehicle];
  playerHealth = stats.maxHealth;
  engineHealth = 100;
  playerSpeed = 0;
  player.group.position.set(mission.start[0], groundHeightAt(mission.start[0], mission.start[1]), mission.start[1]);
  player.heading = mission.heading;
  player.group.rotation.y = player.heading;
  player.turret.rotation.set(0, 0, 0);
  player.barrelPivot.rotation.x = 0;
  player.reload = 0;
  player.group.visible = state !== 'menu';
  aimYaw = mission.heading;
  aimPitch = -0.035;
  optics = false;
  keys = Object.create(null);
}

function groundHeightAt(x, z) {
  return Math.abs(x) < 14.5 && Math.abs(z) < 6.5 ? 0.6 : 0;
}
function isBlocked(x, z, radius = 1.4) {
  if (Math.abs(x) > WORLD_LIMIT || Math.abs(z) > WORLD_LIMIT) return true;
  // Water is impassable except for the bridge deck.
  if (Math.abs(x) < 13 + radius * 0.25 && Math.abs(z) > 5.8 - radius * 0.15) return true;
  for (const obstacle of obstacles) {
    if (Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.r + radius * 0.55) return true;
  }
  return false;
}

function clearDynamic() {
  for (const enemy of enemies) if (enemy.group) enemy.group.removeFromParent();
  for (const target of targets) if (target.group) target.group.removeFromParent();
  for (const projectile of projectiles) projectile.mesh.removeFromParent();
  for (const effect of effects) if (effect.mesh) effect.mesh.removeFromParent();
  enemies = [];
  targets = [];
  projectiles = [];
  effects = [];
  hitMeshes = [];
  if (objectiveMarker) {
    scene.remove(objectiveMarker);
    objectiveMarker = null;
  }
}
function spawnEnemy(x, z, heading = 0) {
  const tank = createTank('enemy');
  const entity = {
    id: ++enemyId, ...tank, health: 100, maxHealth: 100, alive: true,
    heading, speed: 4.2 + random() * 1.4, fireTimer: 1.2 + random() * 2.5,
    desiredRange: 22 + random() * 10
  };
  entity.group.position.set(x, groundHeightAt(x, z), z);
  entity.group.rotation.y = heading;
  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(2.65, 8, 6),
    basicMaterial(0xffffff, { transparent: true, opacity: 0, depthWrite: false })
  );
  hitbox.position.y = 1.5;
  hitbox.userData.entity = entity;
  entity.group.add(hitbox);
  entity.hitbox = hitbox;
  hitMeshes.push(hitbox);
  dynamicGroup.add(entity.group);
  enemies.push(entity);
  return entity;
}
function spawnTarget(x, z, index) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  dynamicGroup.add(group);
  addCylinder(group, 0.18, 0.25, 2.4, 8, 0x4e5548, 0, 1.2, 0);
  addBox(group, 3.8, 0.25, 1.0, 0x4e5548, 0, 0.15, 0);
  const disk = new THREE.Mesh(new THREE.CircleGeometry(2.25, 32), material(0xe4dfc8, { side: THREE.DoubleSide }));
  disk.position.set(0, 2.8, 0);
  disk.castShadow = true;
  group.add(disk);
  const outer = new THREE.Mesh(new THREE.RingGeometry(1.55, 2.25, 32), basicMaterial(0xc65b4c, { side: THREE.DoubleSide }));
  outer.position.set(0, 2.8, 0.02);
  group.add(outer);
  const middle = new THREE.Mesh(new THREE.RingGeometry(0.72, 1.05, 32), basicMaterial(0xf0e7cf, { side: THREE.DoubleSide }));
  middle.position.set(0, 2.8, 0.04);
  group.add(middle);
  const center = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), basicMaterial(0xc65b4c, { side: THREE.DoubleSide }));
  center.position.set(0, 2.8, 0.06);
  group.add(center);
  const hitbox = new THREE.Mesh(
    new THREE.SphereGeometry(3.0, 8, 6),
    basicMaterial(0xffffff, { transparent: true, opacity: 0, depthWrite: false })
  );
  hitbox.position.y = 2.6;
  const target = { group, hitbox, alive: true, index, x, z };
  hitbox.userData.target = target;
  group.add(hitbox);
  hitMeshes.push(hitbox);
  targets.push(target);
  return target;
}

function setObjectiveMarker(position, label) {
  if (objectiveMarker) scene.remove(objectiveMarker);
  objectiveMarker = new THREE.Group();
  objectiveMarker.position.copy(position);
  objectiveMarker.position.y = groundHeightAt(position.x, position.z) + 0.09;
  const ring = addRing(objectiveMarker, 5.0, 0xe7b85c, 0, 0, 0, 0.82);
  ring.name = 'objective-ring';
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 5, 8),
    basicMaterial(0xe7b85c, { transparent: true, opacity: 0.35, depthWrite: false })
  );
  beam.position.y = 2.5;
  objectiveMarker.add(beam);
  const sprite = makeTextSprite(label, '#f4d58a', 'rgba(18,30,30,.88)', 0.68);
  sprite.position.y = 5.5;
  objectiveMarker.add(sprite);
  scene.add(objectiveMarker);
  objectivePosition.copy(position);
}

function startMission(index, options = {}) {
  if (!player) createPlayer();
  missionIndex = clamp(index, 0, MISSIONS.length - 1);
  clearDynamic();
  state = 'playing';
  missionElapsed = 0;
  missionKills = 0;
  targetsDestroyed = 0;
  captureProgress = 0;
  defendTimer = 0;
  waveSpawned = false;
  yardHealth = 100;
  checkpointReached = false;
  resultKind = 'mission';
  resetPlayerForMission();
  const mission = MISSIONS[missionIndex];
  for (const [x, z] of mission.enemies) spawnEnemy(x, z, angleTo(-x, -z));
  targetsTotal = mission.targets ? mission.targets.length : 0;
  if (mission.targets) mission.targets.forEach(([x, z], i) => spawnTarget(x, z, i));
  const markerPositions = [new THREE.Vector3(0, 0, 0), YARD, CHECKPOINT, RANGE];
  setObjectiveMarker(markerPositions[missionIndex], missionIndex === 3 ? 'МИШЕНИ' : mission.short.toUpperCase());
  $('menu').classList.add('hidden');
  $('pause-screen').classList.add('hidden');
  $('result-screen').classList.add('hidden');
  $('help-screen').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('mission-banner').classList.remove('hidden');
  $('banner-title').textContent = `${missionIndex + 1}. ${mission.title}`;
  $('banner-text').textContent = mission.objective;
  bannerUntil = performance.now() + 3600;
  toast('Нажмите на поле боя, чтобы захватить мышь', 2800);
  updateHUD();
  updateMinimap();
  if (!options.keepPaused) {
    // The next animation frame renders the new mission immediately.
    lastTime = performance.now();
  }
}

function showMenu() {
  state = 'menu';
  clearDynamic();
  if (player) player.group.visible = false;
  $('hud').classList.add('hidden');
  $('pause-screen').classList.add('hidden');
  $('result-screen').classList.add('hidden');
  $('help-screen').classList.add('hidden');
  $('menu').classList.remove('hidden');
  helpOpen = false;
  optics = false;
  keys = Object.create(null);
  updateVehicleUI();
}
function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused';
  keys = Object.create(null);
  optics = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('pause-screen').classList.remove('hidden');
  updatePauseUI();
}
function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing';
  $('pause-screen').classList.add('hidden');
  lastTime = performance.now();
}
function togglePause() {
  if (helpOpen) {
    closeHelp();
    return;
  }
  if (state === 'playing') pauseGame();
  else if (state === 'paused') resumeGame();
}

function completeMission() {
  if (state !== 'playing') return;
  resultKind = missionIndex === MISSIONS.length - 1 ? 'final' : 'mission';
  state = 'result';
  optics = false;
  keys = Object.create(null);
  if (document.pointerLockElement) document.exitPointerLock();
  const final = resultKind === 'final';
  $('result-eyebrow').textContent = final ? 'ВСЕ ЗАДАНИЯ ВЫПОЛНЕНЫ' : 'ЗАДАНИЕ ВЫПОЛНЕНО';
  $('result-title').textContent = final ? 'ПЕРЕПРАВА УДЕРЖАНА' : 'ЗАДАНИЕ ВЫПОЛНЕНО';
  $('result-text').textContent = final
    ? 'Четыре задания пройдены. Переправа, двор и северная дорога под вашим контролем.'
    : 'Хорошая работа. Следующее задание уже готово.';
  $('result-stats').innerHTML = `<div><b>${missionKills}</b>подбито</div><div><b>${Math.round(playerHealth)}</b>броня</div><div><b>${formatTime(missionElapsed)}</b>время</div>`;
  $('next-mission').classList.toggle('hidden', final);
  $('retry-button').classList.add('hidden');
  $('next-mission').textContent = final ? '' : 'СЛЕДУЮЩЕЕ ЗАДАНИЕ →';
  if (final) {
    $('retry-button').textContent = 'НОВЫЙ ВЫЕЗД';
    $('retry-button').classList.remove('hidden');
  }
  $('result-screen').classList.remove('hidden');
  playSound('success');
}
function defeat(reason = 'МАШИНА ПОВРЕЖДЕНА') {
  if (state !== 'playing') return;
  state = 'defeat';
  resultKind = 'defeat';
  optics = false;
  keys = Object.create(null);
  if (document.pointerLockElement) document.exitPointerLock();
  $('result-eyebrow').textContent = 'ВЫЕЗД ЗАВЕРШЁН';
  $('result-title').textContent = reason;
  $('result-text').textContent = 'Попробуйте другой маршрут, используйте оптику и прикрывайте двор.';
  $('result-stats').innerHTML = `<div><b>${missionIndex + 1}</b>задание</div><div><b>${missionKills}</b>подбито</div><div><b>${formatTime(missionElapsed)}</b>время</div>`;
  $('next-mission').classList.add('hidden');
  $('retry-button').textContent = 'ПОВТОРИТЬ ВЫЕЗД';
  $('retry-button').classList.remove('hidden');
  $('result-screen').classList.remove('hidden');
  playSound('defeat');
}
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

function selectVehicle(key) {
  if (!VEHICLES[key]) return;
  selectedVehicle = key;
  updateVehicleUI();
  if (state === 'paused') {
    // A vehicle change starts a clean attempt so armour and handling stay consistent.
    startMission(missionIndex);
    pauseGame();
    toast(`Машина сменена: ${VEHICLES[key].short}. Задание начато заново.`, 3200);
  }
}
function updateVehicleUI() {
  for (const key of ['fast', 'armored']) {
    $(`vehicle-${key}`).classList.toggle('selected', selectedVehicle === key);
    $(`pause-${key}`).classList.toggle('active', selectedVehicle === key);
  }
  $('pause-vehicle-note').textContent = `Текущая машина: ${VEHICLES[selectedVehicle].short}`;
}
function updatePauseUI() {
  updateVehicleUI();
}

function updatePlayer(dt) {
  if (!player || state !== 'playing') return;
  const stats = VEHICLES[selectedVehicle];
  if (player.reload > 0) player.reload = Math.max(0, player.reload - dt);
  const throttle = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const turn = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const healthFactor = playerHealth < 30 ? 0.62 : 1;
  const targetSpeed = throttle * stats.speed * healthFactor;
  playerSpeed = lerp(playerSpeed, targetSpeed, 1 - Math.exp(-dt * 5));
  if (Math.abs(playerSpeed) < 0.02) playerSpeed = 0;
  player.heading += turn * stats.turn * dt * (throttle < 0 ? -1 : 1);
  const forward = forwardFrom(player.heading);
  const dx = forward.x * playerSpeed * dt;
  const dz = forward.z * playerSpeed * dt;
  const nextX = player.group.position.x + dx;
  const nextZ = player.group.position.z + dz;
  if (!isBlocked(nextX, nextZ, 1.5)) {
    player.group.position.x = nextX;
    player.group.position.z = nextZ;
  } else {
    playerSpeed *= 0.25;
  }
  player.group.position.y = groundHeightAt(player.group.position.x, player.group.position.z) + Math.sin(missionElapsed * 12) * Math.min(Math.abs(playerSpeed) * 0.008, 0.035);
  player.group.rotation.y = player.heading;
  player.turret.rotation.y = angleDifference(player.heading, aimYaw);
  player.barrelPivot.rotation.x = -aimPitch;
}

function updateEnemies(dt) {
  if (state !== 'playing') return;
  const playerPosition = player.group.position;
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.fireTimer -= dt;
    const enemyPosition = enemy.group.position;
    const playerDistance = distance2D(enemyPosition, playerPosition);
    const yardDistance = distance2D(enemyPosition, YARD);
    const attackYard = missionIndex === 1 && yardDistance < 58 && (enemy.id % 2 === 0 || distance2D(playerPosition, YARD) > 30);
    const targetPosition = attackYard ? YARD : playerPosition;
    const targetDistance = attackYard ? yardDistance : playerDistance;
    const desiredHeading = angleTo(targetPosition.x - enemyPosition.x, targetPosition.z - enemyPosition.z);
    enemy.heading = angleLerp(enemy.heading, desiredHeading, dt * 1.6);
    enemy.group.rotation.y = enemy.heading;
    if (targetDistance > enemy.desiredRange) {
      const direction = forwardFrom(enemy.heading);
      const step = enemy.speed * dt;
      const nx = enemyPosition.x + direction.x * step;
      const nz = enemyPosition.z + direction.z * step;
      if (!isBlocked(nx, nz, 1.3)) {
        enemyPosition.x = nx;
        enemyPosition.z = nz;
      } else {
        // If the river blocks a direct route, move along the bank toward the bridge.
        const bankDirection = enemyPosition.z >= 0 ? -1 : 1;
        const altX = enemyPosition.x + direction.x * step * 0.25;
        const altZ = enemyPosition.z + bankDirection * step;
        if (!isBlocked(altX, altZ, 1.3)) {
          enemyPosition.x = altX;
          enemyPosition.z = altZ;
        }
      }
    }
    enemyPosition.y = groundHeightAt(enemyPosition.x, enemyPosition.z);
    enemy.turret.rotation.y = angleDifference(enemy.heading, desiredHeading);
    if (enemy.fireTimer <= 0 && targetDistance < 88) {
      enemyFire(enemy, attackYard ? 'yard' : 'player');
      enemy.fireTimer = 2.8 + random() * 2.0;
    }
  }
}

function enemyFire(enemy, targetType) {
  const targetPosition = targetType === 'yard' ? YARD : player.group.position;
  const start = new THREE.Vector3();
  enemy.muzzle.getWorldPosition(start);
  const destination = targetPosition.clone().add(new THREE.Vector3(0, targetType === 'yard' ? 1.0 : 1.5, 0));
  // A small spread keeps the battle readable while still making enemy fire dangerous.
  destination.x += (random() - 0.5) * 3.0;
  destination.z += (random() - 0.5) * 3.0;
  const direction = destination.sub(start).normalize();
  createProjectile(start, direction, 'enemy', targetType === 'yard' ? 10 : 8 + random() * 5, 48);
  muzzleFlash(start, 0xe58b53);
  playSound('enemyShot');
}

function firePlayer() {
  if (state !== 'playing' || !player) return false;
  const stats = VEHICLES[selectedVehicle];
  if (player.reload > 0) return false;
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  raycaster.setFromCamera(centerScreen, camera);
  raycaster.far = 170;
  const hits = raycaster.intersectObjects(hitMeshes.filter((mesh) => {
    const entity = mesh.userData.entity;
    const target = mesh.userData.target;
    return (entity && entity.alive) || (target && target.alive);
  }), false);
  let aimPoint;
  if (hits.length) aimPoint = hits[0].point.clone();
  else aimPoint = camera.position.clone().addScaledVector(direction, 120);
  const start = new THREE.Vector3();
  player.muzzle.getWorldPosition(start);
  const shotDirection = aimPoint.sub(start).normalize();
  createProjectile(start, shotDirection, 'player', stats.damage, stats.shellSpeed);
  player.reload = stats.reload;
  cameraShake = Math.max(cameraShake, 0.22);
  muzzleFlash(start, 0xffd27a);
  playSound('shot');
  return true;
}
function createProjectile(start, direction, owner, damage, speed, targetType = '') {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(owner === 'player' ? 0.24 : 0.3, 8, 6),
    basicMaterial(owner === 'player' ? 0xffd27a : 0xf07b5c)
  );
  mesh.position.copy(start);
  effectsGroup.add(mesh);
  const projectile = { mesh, velocity: direction.clone().multiplyScalar(speed), owner, damage, life: 3.2, targetType };
  projectiles.push(projectile);
}
function muzzleFlash(position, color) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), basicMaterial(color, { transparent: true, opacity: 0.85 }));
  mesh.position.copy(position);
  effectsGroup.add(mesh);
  effects.push({ mesh, life: 0.12, maxLife: 0.12, kind: 'flash' });
}
function explode(position, color = 0xe58b53, big = false) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(big ? 1.4 : 0.75, 8, 6), basicMaterial(color, { transparent: true, opacity: 0.8 }));
  mesh.position.copy(position);
  effectsGroup.add(mesh);
  effects.push({ mesh, life: big ? 0.65 : 0.35, maxLife: big ? 0.65 : 0.35, kind: 'explosion' });
  const count = big ? 10 : 5;
  for (let i = 0; i < count; i++) {
    const particle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), basicMaterial(i % 2 ? 0x4b4b3e : color));
    particle.position.copy(position);
    effectsGroup.add(particle);
    const velocity = new THREE.Vector3((random() - 0.5) * 8, random() * 6 + 2, (random() - 0.5) * 8);
    effects.push({ mesh: particle, life: 0.7 + random() * 0.4, maxLife: 1.1, kind: 'particle', velocity });
  }
}
function updateEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const effect = effects[i];
    effect.life -= dt;
    if (effect.kind === 'particle') {
      effect.velocity.y -= 12 * dt;
      effect.mesh.position.addScaledVector(effect.velocity, dt);
      effect.mesh.rotation.x += dt * 5;
      effect.mesh.rotation.z += dt * 4;
    } else {
      const t = 1 - Math.max(effect.life, 0) / effect.maxLife;
      effect.mesh.scale.setScalar(1 + t * (effect.kind === 'explosion' ? 2.5 : 1.5));
      effect.mesh.material.opacity = Math.max(0, 1 - t);
    }
    if (effect.life <= 0) {
      effectsGroup.remove(effect.mesh);
      effects.splice(i, 1);
    }
  }
}

function segmentDistance(point, a, b) {
  const ab = tempVec.copy(b).sub(a);
  const lengthSq = ab.lengthSq();
  if (lengthSq === 0) return point.distanceTo(a);
  const t = clamp(tempVec2.copy(point).sub(a).dot(ab) / lengthSq, 0, 1);
  const closest = tempVec3.copy(a).addScaledVector(ab, t);
  return point.distanceTo(closest);
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const projectile = projectiles[i];
    const oldPosition = projectile.mesh.position.clone();
    projectile.mesh.position.addScaledVector(projectile.velocity, dt);
    projectile.life -= dt;
    let hit = false;
    if (projectile.owner === 'player') {
      for (const enemy of enemies) {
        if (!enemy.alive) continue;
        const center = enemy.group.position.clone().add(new THREE.Vector3(0, 1.5, 0));
        if (segmentDistance(center, oldPosition, projectile.mesh.position) < 2.65) {
          damageEnemy(enemy, projectile.damage);
          hit = true;
          break;
        }
      }
      if (!hit) {
        for (const target of targets) {
          if (!target.alive) continue;
          const center = new THREE.Vector3(target.x, 2.6, target.z);
          if (segmentDistance(center, oldPosition, projectile.mesh.position) < 3.0) {
            destroyTarget(target);
            hit = true;
            break;
          }
        }
      }
    } else {
      const playerCenter = player.group.position.clone().add(new THREE.Vector3(0, 1.5, 0));
      if (segmentDistance(playerCenter, oldPosition, projectile.mesh.position) < 2.35) {
        damagePlayer(projectile.damage);
        hit = true;
      }
      if (!hit && missionIndex === 1) {
        const yardCenter = YARD.clone().add(new THREE.Vector3(0, 1.0, 0));
        if (segmentDistance(yardCenter, oldPosition, projectile.mesh.position) < 7.0) {
          damageYard(projectile.damage);
          hit = true;
        }
      }
    }
    if (!hit && (projectile.life <= 0 || projectile.mesh.position.y < 0.05)) {
      explode(projectile.mesh.position, projectile.owner === 'player' ? 0xe7b85c : 0xd96c5c);
      hit = true;
    }
    if (hit) {
      effectsGroup.remove(projectile.mesh);
      projectiles.splice(i, 1);
    }
  }
}
function damageEnemy(enemy, amount) {
  if (!enemy.alive || state !== 'playing') return;
  enemy.health -= amount;
  hitMarkerUntil = performance.now() + 130;
  playSound('hit');
  if (enemy.health <= 0) {
    enemy.alive = false;
    enemy.group.visible = false;
    missionKills++;
    explode(enemy.group.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xe58b53, true);
    playSound('explosion');
  }
}
function destroyTarget(target) {
  if (!target.alive || state !== 'playing') return;
  target.alive = false;
  target.group.visible = false;
  targetsDestroyed++;
  explode(new THREE.Vector3(target.x, 2.6, target.z), 0xe7b85c, true);
  playSound('explosion');
  hitMarkerUntil = performance.now() + 180;
}
function damagePlayer(amount) {
  if (state !== 'playing') return;
  const reduction = selectedVehicle === 'armored' ? 0.82 : 1;
  playerHealth = Math.max(0, playerHealth - amount * reduction);
  engineHealth = Math.max(0, playerHealth / VEHICLES[selectedVehicle].maxHealth * 100);
  damageFlashUntil = performance.now() + 170;
  cameraShake = Math.max(cameraShake, 0.55);
  playSound('damage');
  if (playerHealth <= 0) defeat('МАШИНА ПОВРЕЖДЕНА');
}
function damageYard(amount) {
  if (state !== 'playing' || missionIndex !== 1) return;
  yardHealth = Math.max(0, yardHealth - amount);
  damageFlashUntil = performance.now() + 120;
  toast(`Двор повреждён: ${Math.round(yardHealth)}%`, 1000);
  if (yardHealth <= 0) defeat('ДВОР УТРАЧЕН');
}

function updateMission(dt) {
  if (state !== 'playing') return;
  missionElapsed += dt;
  const mission = MISSIONS[missionIndex];
  if (missionIndex === 0) {
    const alive = enemies.filter((enemy) => enemy.alive).length;
    const inCaptureZone = distance2D(player.group.position, objectivePosition) < 12;
    if (alive === 0 && inCaptureZone) captureProgress += dt;
    else captureProgress = Math.max(0, captureProgress - dt * 0.6);
    if (captureProgress >= mission.captureTime) completeMission();
  } else if (missionIndex === 1) {
    defendTimer += dt;
    if (defendTimer >= 12 && !waveSpawned) {
      waveSpawned = true;
      spawnEnemy(18, 45, Math.PI / 2);
      spawnEnemy(72, 45, -Math.PI / 2);
    }
    if (defendTimer >= mission.duration && yardHealth > 0) completeMission();
  } else if (missionIndex === 2) {
    if (distance2D(player.group.position, CHECKPOINT) < 11) checkpointReached = true;
    if (checkpointReached && missionKills >= mission.requiredKills) completeMission();
  } else if (missionIndex === 3) {
    if (targetsDestroyed >= targetsTotal && targetsTotal > 0) completeMission();
  }
}

function updateCamera(dt) {
  if (!camera || !player) return;
  if (state === 'menu') {
    menuTime += dt;
    const radius = 57;
    camera.position.set(-42 + Math.sin(menuTime * 0.08) * 12, 31, 48 + Math.cos(menuTime * 0.08) * 12);
    camera.lookAt(0, 0, 0);
    camera.fov = lerp(camera.fov, 55, 1 - Math.exp(-dt * 4));
    camera.updateProjectionMatrix();
    return;
  }
  const direction = new THREE.Vector3(
    Math.sin(aimYaw) * Math.cos(aimPitch),
    Math.sin(aimPitch),
    Math.cos(aimYaw) * Math.cos(aimPitch)
  );
  const focus = player.group.position.clone().add(new THREE.Vector3(0, 3.4, 0));
  const distance = optics ? 8.5 : 14;
  const desired = focus.clone().addScaledVector(direction, -distance);
  desired.y = Math.max(desired.y, 2.2);
  const smoothing = 1 - Math.exp(-dt * 13);
  camera.position.lerp(desired, smoothing);
  if (cameraShake > 0.001) {
    camera.position.x += (random() - 0.5) * cameraShake;
    camera.position.y += (random() - 0.5) * cameraShake * 0.5;
    cameraShake *= Math.exp(-dt * 12);
  }
  camera.lookAt(camera.position.clone().add(direction));
  camera.fov = lerp(camera.fov, optics ? 32 : 60, 1 - Math.exp(-dt * 10));
  camera.updateProjectionMatrix();
}

function updateHUD() {
  if (!player) return;
  const mission = MISSIONS[missionIndex];
  const stats = VEHICLES[selectedVehicle];
  $('mission-number').textContent = `${missionIndex + 1} / 4`;
  $('mission-title').textContent = mission.title;
  $('hud-vehicle').textContent = stats.name;
  $('speed').textContent = `${Math.round(Math.abs(playerSpeed) * 3.6)} км/ч`;
  $('health-text').textContent = `${Math.ceil(playerHealth)} / ${stats.maxHealth}`;
  $('health-bar').style.width = `${clamp(playerHealth / stats.maxHealth * 100, 0, 100)}%`;
  $('health-bar').style.background = playerHealth / stats.maxHealth < 0.3 ? 'var(--red)' : 'var(--green)';
  $('engine-text').textContent = playerHealth < 30 ? 'ПОВРЕЖДЕН' : 'ИСПРАВЕН';
  $('engine-text').style.color = playerHealth < 30 ? 'var(--red)' : 'var(--green)';
  $('engine-bar').style.width = `${engineHealth}%`;
  const reload = player.reload || 0;
  $('ammo').textContent = reload <= 0 ? 'ГОТОВ' : 'ЗАРЯЖАЕМ';
  $('reload-text').textContent = reload <= 0 ? '—' : `${reload.toFixed(1)} с`;
  $('reload-bar').style.width = `${reload <= 0 ? 100 : clamp(1 - reload / stats.reload * 100, 0, 100)}%`;
  let objectiveText = mission.objective;
  let hint = mission.hint;
  let progress = 0;
  if (missionIndex === 0) {
    const alive = enemies.filter((enemy) => enemy.alive).length;
    if (alive === 0 && captureProgress > 0) objectiveText = `Удерживайте мост: ${Math.max(0, mission.captureTime - captureProgress).toFixed(1)} с`;
    else if (alive === 0) objectiveText = 'Мост зачищен. Встаньте на переправу.';
    else objectiveText = `Зачистите мост. Противников: ${alive}`;
    progress = clamp((missionKills / mission.enemies.length) * 0.55 + captureProgress / mission.captureTime * 0.45, 0, 1);
    hint = alive === 0 ? 'Зона захвата: центр моста' : `Подбито: ${missionKills} / ${mission.enemies.length}`;
  } else if (missionIndex === 1) {
    const remaining = Math.max(0, mission.duration - defendTimer);
    objectiveText = `Отстоять двор: ${Math.ceil(remaining)} с · двор ${Math.round(yardHealth)}%`;
    progress = clamp(defendTimer / mission.duration, 0, 1);
    hint = `Противников на поле: ${enemies.filter((enemy) => enemy.alive).length}`;
  } else if (missionIndex === 2) {
    const distance = Math.max(0, Math.round(distance2D(player.group.position, CHECKPOINT)));
    objectiveText = checkpointReached
      ? `Блокпост достигнут. Подбито: ${missionKills} / ${mission.requiredKills}`
      : `До северного блокпоста: ${distance} м`;
    progress = clamp((1 - distance / 110) * 0.5 + Math.min(missionKills / mission.requiredKills, 1) * 0.5, 0, 1);
    hint = checkpointReached ? 'Зачистите два танка противника' : 'Двигайтесь по дороге на север';
  } else if (missionIndex === 3) {
    objectiveText = `Поражайте мишени: ${targetsDestroyed} / ${targetsTotal}`;
    progress = targetsTotal ? targetsDestroyed / targetsTotal : 0;
    hint = `Противников на полигоне: ${enemies.filter((enemy) => enemy.alive).length}`;
  }
  $('objective').textContent = objectiveText;
  $('objective-hint').textContent = hint;
  $('objective-progress').style.width = `${progress * 100}%`;
  $('crosshair').style.opacity = optics ? '0.25' : '0.9';
  $('optics-overlay').classList.toggle('hidden', !optics || state !== 'playing');
  const now = performance.now();
  $('toast').style.opacity = now < toastUntil ? '1' : '0';
  $('mission-banner').classList.toggle('hidden', now >= bannerUntil || state !== 'playing');
  $('hit-marker').style.opacity = now < hitMarkerUntil ? '1' : '0';
  $('damage-flash').style.opacity = now < damageFlashUntil ? '0.85' : '0';
}

function updateMinimap() {
  const canvas = $('minimap');
  if (!canvas || !player) return;
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const scale = size / 240;
  const map = (x, z) => [(x + 120) * scale, (z + 120) * scale];
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#263b35';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(190,210,180,.09)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 240; i += 30) {
    ctx.beginPath(); ctx.moveTo(i * scale, 0); ctx.lineTo(i * scale, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * scale); ctx.lineTo(size, i * scale); ctx.stroke();
  }
  // Fields and settlements.
  ctx.fillStyle = '#53633f';
  for (const [x, z, w, d] of [[-66, 53, 46, 34], [76, 48, 42, 32], [79, -47, 42, 34], [-67, -53, 42, 32]]) {
    const [mx, my] = map(x - w / 2, z - d / 2);
    ctx.fillRect(mx, my, w * scale, d * scale);
  }
  ctx.fillStyle = '#756e55';
  const [yardX, yardY] = map(24, 24);
  ctx.fillRect(yardX, yardY, 42 * scale, 42 * scale);
  ctx.fillStyle = '#6d6652';
  const [rangeX, rangeY] = map(7, -132);
  ctx.fillRect(rangeX, rangeY, 76 * scale, 48 * scale);
  // River and bridge.
  const [riverX, riverY] = map(-11, -120);
  ctx.fillStyle = '#477f91';
  ctx.fillRect(riverX, riverY, 22 * scale, 240 * scale);
  ctx.strokeStyle = '#b4a77e';
  ctx.lineWidth = 5 * scale;
  ctx.beginPath();
  const [roadLeftX, roadY] = map(-120, 0);
  const [roadRightX] = map(120, 0);
  ctx.moveTo(roadLeftX, roadY); ctx.lineTo(roadRightX, roadY); ctx.stroke();
  ctx.lineWidth = 4 * scale;
  ctx.beginPath();
  const [, northY] = map(45, -120);
  const [, southY] = map(45, 120);
  ctx.moveTo(map(45, -120)[0], northY); ctx.lineTo(map(45, 120)[0], southY); ctx.stroke();
  ctx.fillStyle = '#c2b58b';
  const [bridgeX, bridgeY] = map(-14, -6);
  ctx.fillRect(bridgeX, bridgeY, 28 * scale, 12 * scale);
  // Objective and targets.
  if (state !== 'menu') {
    const [ox, oy] = map(objectivePosition.x, objectivePosition.z);
    ctx.strokeStyle = '#e7b85c';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ox, oy, 7 + Math.sin(missionElapsed * 4) * 1.5, 0, TAU); ctx.stroke();
    for (const target of targets) {
      if (!target.alive) continue;
      const [tx, ty] = map(target.x, target.z);
      ctx.fillStyle = '#e7b85c';
      ctx.fillRect(tx - 2, ty - 2, 4, 4);
    }
  }
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const [ex, ey] = map(enemy.group.position.x, enemy.group.position.z);
    ctx.fillStyle = '#d96c5c';
    ctx.beginPath(); ctx.arc(ex, ey, 3.4, 0, TAU); ctx.fill();
  }
  if (state !== 'menu') {
    const [px, py] = map(player.group.position.x, player.group.position.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-player.heading);
    ctx.fillStyle = '#ffd47c';
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#a4b0a8';
  ctx.font = 'bold 10px Arial';
  ctx.fillText('С', 8, 15);
}

function toast(text, duration = 1800) {
  $('toast').textContent = text;
  toastUntil = performance.now() + duration;
}

function initAudio() {
  if (audioContext || muted) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try { audioContext = new AudioContextClass(); } catch (_) { audioContext = null; }
}
function playSound(kind) {
  if (muted) return;
  initAudio();
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
  const now = audioContext.currentTime;
  const settings = {
    shot: [105, 0.16, 'sawtooth', 0.12],
    enemyShot: [75, 0.2, 'square', 0.07],
    hit: [420, 0.07, 'square', 0.045],
    explosion: [55, 0.35, 'sawtooth', 0.13],
    damage: [48, 0.22, 'square', 0.09],
    success: [660, 0.35, 'sine', 0.08],
    defeat: [90, 0.5, 'sawtooth', 0.08]
  }[kind] || [200, 0.1, 'sine', 0.04];
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = settings[2];
  oscillator.frequency.setValueAtTime(settings[0], now);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, settings[0] * 0.45), now + settings[1]);
  gain.gain.setValueAtTime(settings[3], now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + settings[1]);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + settings[1]);
}

function onKeyDown(event) {
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) {
    if (state === 'playing') {
      keys[event.code] = true;
      event.preventDefault();
    }
    return;
  }
  if (event.code === 'KeyP' || event.code === 'Escape') {
    event.preventDefault();
    togglePause();
  } else if (event.code === 'KeyR' && (state === 'playing' || state === 'paused')) {
    event.preventDefault();
    startMission(missionIndex);
    toast('Задание начато заново', 1500);
  } else if (event.code === 'KeyM') {
    muted = !muted;
    toast(muted ? 'Звук выключен' : 'Звук включён', 1200);
  } else if (event.code === 'KeyF' && state === 'playing') {
    optics = !optics;
  } else if (event.code === 'Enter' && state === 'result') {
    if (resultKind === 'defeat' || resultKind === 'final') startMission(0);
    else startMission(missionIndex + 1);
  } else if (event.code === 'Enter' && state === 'defeat') {
    startMission(missionIndex);
  }
}
function onKeyUp(event) {
  keys[event.code] = false;
}
function onMouseMove(event) {
  if (state !== 'playing') return;
  if (document.pointerLockElement !== $('game-canvas') && !mouseDragging) return;
  const sensitivity = optics ? 0.00075 : 0.0018;
  aimYaw += (event.movementX || 0) * sensitivity;
  aimPitch = clamp(aimPitch - (event.movementY || 0) * sensitivity, -0.55, 0.42);
}
function bindInput() {
  const canvas = $('game-canvas');
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { if (state === 'playing') pauseGame(); });
  document.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mousedown', (event) => {
    if (state !== 'playing') return;
    initAudio();
    mouseDragging = true;
    if (event.button === 0) firePlayer();
    if (event.button === 2) optics = true;
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try { canvas.requestPointerLock(); } catch (_) { /* drag aiming remains available */ }
    }
  });
  window.addEventListener('mouseup', (event) => {
    mouseDragging = false;
    if (event.button === 2) optics = false;
  });
  canvas.addEventListener('click', () => {
    if (state === 'playing' && document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try { canvas.requestPointerLock(); } catch (_) { /* no-op */ }
    }
  });
  window.addEventListener('resize', onResize);
}
function onResize() {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function bindUI() {
  for (const key of ['fast', 'armored']) {
    $(`vehicle-${key}`).addEventListener('click', () => selectVehicle(key));
    $(`pause-${key}`).addEventListener('click', () => selectVehicle(key));
  }
  $('start-button').addEventListener('click', () => { initAudio(); startMission(0); });
  $('resume-button').addEventListener('click', resumeGame);
  $('pause-restart').addEventListener('click', () => startMission(missionIndex));
  $('pause-menu').addEventListener('click', showMenu);
  $('result-menu').addEventListener('click', showMenu);
  $('next-mission').addEventListener('click', () => startMission(missionIndex + 1));
  $('retry-button').addEventListener('click', () => startMission(resultKind === 'final' ? 0 : missionIndex));
  $('help-button').addEventListener('click', openHelp);
  $('help-close').addEventListener('click', closeHelp);
}
function openHelp() {
  helpOpen = true;
  $('help-screen').classList.remove('hidden');
}
function closeHelp() {
  helpOpen = false;
  $('help-screen').classList.add('hidden');
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000 || 0, 0.05);
  lastTime = now;
  if (state === 'playing') {
    updatePlayer(dt);
    updateEnemies(dt);
    updateProjectiles(dt);
    updateMission(dt);
    for (const wave of waterWaves) {
      wave.position.x += Math.sin(now * 0.001 + wave.position.z) * dt * 0.18;
    }
  }
  updateEffects(dt);
  updateCamera(dt);
  updateHUD();
  updateMinimap();
  renderer.render(scene, camera);
}

function exposeTestApi() {
  // A small, explicit test surface also makes offline smoke tests reproducible.
  window.__PEREPRAVA_TEST__ = {
    snapshot: () => ({
      state, mission: missionIndex + 1, vehicle: selectedVehicle,
      health: playerHealth, yardHealth, kills: missionKills, targets: targetsDestroyed,
      enemies: enemies.filter((enemy) => enemy.alive).length,
      player: player ? { x: player.group.position.x, z: player.group.position.z, heading: player.heading } : null,
      reload: player ? player.reload || 0 : 0,
      captureProgress, defendTimer, missionElapsed,
      enemyHealth: enemies.filter((enemy) => enemy.alive).map((enemy) => enemy.health),
      optics, paused: state === 'paused'
    }),
    start: (vehicle = 'fast', mission = 0) => { selectedVehicle = vehicle; updateVehicleUI(); startMission(mission); },
    pause: pauseGame,
    resume: resumeGame,
    restart: () => startMission(missionIndex),
    setVehicle: (vehicle) => { selectedVehicle = vehicle; updateVehicleUI(); createPlayer(); resetPlayerForMission(); },
    damage: (amount) => damagePlayer(amount),
    win: () => completeMission(),
    teleport: (x, z) => { if (player) { player.group.position.x = x; player.group.position.z = z; } },
    killEnemies: () => { for (const enemy of enemies) if (enemy.alive) damageEnemy(enemy, 9999); },
    destroyTargets: () => { for (const target of targets) if (target.alive) destroyTarget(target); },
    fire: firePlayer
  };
}

function init() {
  try {
    const canvas = $('game-canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(testMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !testMode;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400);
    buildWorld();
    createPlayer();
    bindUI();
    bindInput();
    exposeTestApi();
    showMenu();
    onResize();
    lastTime = performance.now();
    requestAnimationFrame(animate);
    setTimeout(() => {
      $('loading').classList.add('done');
      setTimeout(() => $('loading').classList.add('hidden'), 450);
    }, 250);
  } catch (error) {
    console.error(error);
    $('loading').classList.add('hidden');
    $('fatal-error').classList.remove('hidden');
    $('fatal-error').textContent = 'Не удалось запустить 3D-игру. Проверьте, что в браузере включён WebGL, и перезагрузите страницу.';
  }
}

init();
