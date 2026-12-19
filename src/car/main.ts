import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

// ---------- Config ----------
const ROUND_TIME = 90;
const ISLAND_RADIUS = 70;
const SPAWN = new THREE.Vector3(0, 2, 0);
const FIXED_DT = 1 / 60;

const CAR = {
  halfExtents: { x: 1.1, y: 0.3, z: 0.6 }, // forward is +X (Rapier's default forward axis)
  mass: 12,
  wheelRadius: 0.38,
  suspensionRest: 0.35,
  engineForce: 90,
  reverseForce: 45,
  brakeForce: 1.5,
  handbrake: 1.5,
  maxSteer: 0.55,
  steerSpeed: 4,
};

// ---------- Small helpers ----------
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const randRange = (a: number, b: number) => a + rand() * (b - a);

const flat = (color: number) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 });

// ---------- Setup ----------
await RAPIER.init();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fd3ff);
scene.fog = new THREE.Fog(0x8fd3ff, 60, 180);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(-10, 6, 0);

scene.add(new THREE.HemisphereLight(0xffffff, 0x5a7a4a, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -30;
sun.shadow.camera.right = 30;
sun.shadow.camera.top = 30;
sun.shadow.camera.bottom = -30;
sun.shadow.camera.far = 120;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

// Links a Rapier body to a Three.js object so the mesh follows the physics.
const synced: { body: RAPIER.RigidBody; obj: THREE.Object3D }[] = [];

function addMesh(geo: THREE.BufferGeometry, mat: THREE.Material, pos: THREE.Vector3Like, rot?: THREE.Euler) {
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(pos as THREE.Vector3);
  if (rot) m.rotation.copy(rot);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

function fixedBox(pos: THREE.Vector3, half: THREE.Vector3, color: number, rot?: THREE.Euler) {
  addMesh(new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2), flat(color), pos, rot);
  const q = new THREE.Quaternion().setFromEuler(rot ?? new THREE.Euler());
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y, pos.z).setRotation(q));
  world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setFriction(0.9), body);
}

// ---------- World ----------
// Ocean
const ocean = new THREE.Mesh(
  new THREE.CircleGeometry(400, 48),
  new THREE.MeshStandardMaterial({ color: 0x2f8fd8, roughness: 0.4, flatShading: true }),
);
ocean.rotation.x = -Math.PI / 2;
ocean.position.y = -1.2;
ocean.receiveShadow = true;
scene.add(ocean);

// Island: low-poly cylinder of grass on a sand rim
addMesh(
  new THREE.CylinderGeometry(ISLAND_RADIUS + 4, ISLAND_RADIUS + 8, 2, 28),
  flat(0xf1d99a),
  new THREE.Vector3(0, -1.6, 0),
);
const grass = addMesh(
  new THREE.CylinderGeometry(ISLAND_RADIUS, ISLAND_RADIUS + 2, 2, 28),
  flat(0x7cc35a),
  new THREE.Vector3(0, -1, 0),
);
grass.castShadow = false;
{
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1, 0));
  world.createCollider(RAPIER.ColliderDesc.cylinder(1, ISLAND_RADIUS).setFriction(1), body);
}

// Ramps
function ramp(x: number, z: number, yaw: number, length = 5, width = 3, angle = 0.28) {
  const half = new THREE.Vector3(length, 0.25, width);
  const pos = new THREE.Vector3(x, Math.sin(angle) * length - 0.35, z);
  fixedBox(pos, half, 0xe8834a, new THREE.Euler(0, yaw, angle, 'YXZ'));
}
ramp(25, 0, 0);
ramp(-20, 30, Math.PI / 2);
ramp(-30, -25, Math.PI * 0.8);

// Mesa: a platform you reach by ramp
fixedBox(new THREE.Vector3(32, 1.25, -30), new THREE.Vector3(6, 1.25, 6), 0xc9a36b);
{
  const angle = Math.asin(2.5 / 10);
  const len = 5;
  const cx = 32 - 6 - Math.cos(angle) * len;
  fixedBox(
    new THREE.Vector3(cx + 0.3, 1.25 - 0.2, -30),
    new THREE.Vector3(len, 0.25, 3),
    0xe8834a,
    new THREE.Euler(0, 0, angle),
  );
}

// Trees and rocks (static obstacles)
function tree(x: number, z: number) {
  const s = randRange(0.8, 1.4);
  addMesh(new THREE.CylinderGeometry(0.25 * s, 0.35 * s, 1.6 * s, 6), flat(0x8a5a3b), new THREE.Vector3(x, 0.8 * s, z));
  addMesh(new THREE.ConeGeometry(1.4 * s, 3 * s, 7), flat(0x3f9a4a), new THREE.Vector3(x, 2.9 * s, z));
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 1.5 * s, z));
  world.createCollider(RAPIER.ColliderDesc.cylinder(1.5 * s, 0.35 * s), body);
}
function rock(x: number, z: number) {
  const r = randRange(0.8, 1.8);
  addMesh(
    new THREE.DodecahedronGeometry(r, 0),
    flat(0x9aa0a8),
    new THREE.Vector3(x, r * 0.4, z),
    new THREE.Euler(rand() * 3, rand() * 3, rand() * 3),
  );
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, r * 0.4, z));
  world.createCollider(RAPIER.ColliderDesc.ball(r * 0.85), body);
}
const clearOf = (x: number, z: number) =>
  Math.hypot(x, z) > 8 &&
  Math.hypot(x - 25, z) > 9 &&
  Math.hypot(x - 28, z + 30) > 12 &&
  Math.hypot(x + 20, z - 30) > 9 &&
  Math.hypot(x + 30, z + 25) > 9 &&
  Math.hypot(x + 15, z + 5) > 8;
for (let i = 0; i < 45; i++) {
  const a = rand() * Math.PI * 2,
    d = randRange(10, ISLAND_RADIUS - 4);
  const x = Math.cos(a) * d,
    z = Math.sin(a) * d;
  if (!clearOf(x, z)) continue;
  if (rand() < 0.75) tree(x, z);
  else rock(x, z);
}

// Crates (dynamic, smashable)
const crates: { body: RAPIER.RigidBody; start: THREE.Vector3; knocked: boolean }[] = [];
const crateGeo = new THREE.BoxGeometry(1, 1, 1);
const crateMats = [flat(0xd99b4e), flat(0xc4843c)];
function crate(x: number, y: number, z: number) {
  const mesh = addMesh(crateGeo, crateMats[crates.length % 2], new THREE.Vector3(x, y, z));
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setCanSleep(true));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setDensity(0.4).setFriction(0.7), body);
  synced.push({ body, obj: mesh });
  crates.push({ body, start: new THREE.Vector3(x, y, z), knocked: false });
}
function pyramid(cx: number, cz: number, rows: number) {
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < rows - r; i++) crate(cx, 0.5 + r * 1.0, cz + (i - (rows - r - 1) / 2) * 1.02);
}
pyramid(-15, -5, 5);
pyramid(12, 18, 4);
pyramid(54, 0, 4); // landing zone after the first ramp
for (let i = 0; i < 6; i++) crate(-5 + i * 1.02, 0.5, -20);

// Coins
const coinGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.15, 12);
coinGeo.rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({
  color: 0xffd34d,
  emissive: 0x7a5200,
  metalness: 0.6,
  roughness: 0.3,
  flatShading: true,
});
const coinSpots: [number, number, number][] = [
  [15, 1.2, 0],
  [36, 5.5, 0],
  [32, 3.8, -30],
  [-20, 1.2, 15],
  [-20, 4, 40],
  [-45, 1.2, -10],
  [-35, 4, -35],
  [0, 1.2, -45],
  [50, 1.2, 30],
  [10, 1.2, 50],
  [-55, 1.2, 25],
  [55, 1.2, -45],
];
const coins = coinSpots.map(([x, y, z]) => {
  const m = addMesh(coinGeo, coinMat, new THREE.Vector3(x, y, z));
  return { mesh: m, taken: false };
});

// ---------- Car ----------
const carGroup = new THREE.Group();
scene.add(carGroup);
{
  const { x, y, z } = CAR.halfExtents;
  const body = new THREE.Mesh(new THREE.BoxGeometry(x * 2, y * 2, z * 2), flat(0xe84a5f));
  body.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.0), flat(0xfafafa));
  cabin.position.set(-0.15, y + 0.25, 0);
  cabin.castShadow = true;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.9), flat(0x2a3a5a));
  windshield.position.set(0.42, y + 0.27, 0);
  const lights = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.15, 0.9),
    new THREE.MeshBasicMaterial({ color: 0xfff2b0 }),
  );
  lights.position.set(x + 0.01, 0.05, 0);
  carGroup.add(body, cabin, windshield, lights);
}

const chassis = world.createRigidBody(
  RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(SPAWN.x, SPAWN.y, SPAWN.z)
    .setLinearDamping(0.1)
    .setAngularDamping(0.8)
    .setCanSleep(false),
);
// Explicit mass properties: a low center of mass and high pitch/roll inertia
// stop the car from wheelie-flipping when it accelerates hard.
world.createCollider(
  RAPIER.ColliderDesc.cuboid(CAR.halfExtents.x, CAR.halfExtents.y, CAR.halfExtents.z)
    .setMassProperties(CAR.mass, { x: 0, y: -0.45, z: 0 }, { x: 5, y: 14, z: 14 }, { x: 0, y: 0, z: 0, w: 1 })
    .setFriction(0.3),
  chassis,
);
synced.push({ body: chassis, obj: carGroup });

const vehicle = world.createVehicleController(chassis);
const wheelMeshes: THREE.Object3D[] = [];
const wheelSpots = [
  { x: 0.75, z: -0.65, front: true },
  { x: 0.75, z: 0.65, front: true },
  { x: -0.75, z: -0.65, front: false },
  { x: -0.75, z: 0.65, front: false },
];
const wheelGeo = new THREE.CylinderGeometry(CAR.wheelRadius, CAR.wheelRadius, 0.3, 10);
wheelGeo.rotateX(Math.PI / 2); // axis along Z, matching the axle
const wheelMat = flat(0x2b2b2b);
const hubMat = flat(0xcccccc);
for (const w of wheelSpots) {
  vehicle.addWheel(
    { x: w.x, y: -0.1, z: w.z },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 1 },
    CAR.suspensionRest,
    CAR.wheelRadius,
  );
  const i = vehicle.numWheels() - 1;
  vehicle.setWheelSuspensionStiffness(i, 28);
  vehicle.setWheelFrictionSlip(i, 2.2);
  vehicle.setWheelSideFrictionStiffness(i, 1.2);
  vehicle.setWheelMaxSuspensionTravel(i, 0.3);
  const pivot = new THREE.Group();
  const tire = new THREE.Mesh(wheelGeo, wheelMat);
  tire.castShadow = true;
  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.32), hubMat);
  tire.add(hub);
  pivot.add(tire);
  carGroup.add(pivot);
  wheelMeshes.push(pivot);
}

// ---------- Input ----------
const keys = new Set<string>();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'KeyR') flipUpright();
  if (e.code === 'Enter' && state !== 'playing') startGame();
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const pressed = (...codes: string[]) => codes.some((c) => keys.has(c));

// ---------- Game state ----------
type State = 'menu' | 'playing' | 'won' | 'lost';
let state: State = 'menu';
let timeLeft = ROUND_TIME;
let steer = 0;
const ui = {
  coins: document.getElementById('coins')!,
  time: document.getElementById('time')!,
  crates: document.getElementById('crates')!,
  speed: document.getElementById('speed')!,
  overlay: document.getElementById('overlay')!,
  title: document.getElementById('title')!,
  subtitle: document.getElementById('subtitle')!,
  start: document.getElementById('start')!,
};
ui.start.addEventListener('click', () => startGame());

function resetCar() {
  chassis.setTranslation({ x: SPAWN.x, y: SPAWN.y, z: SPAWN.z }, true);
  chassis.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
  chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
}

// Put the car back on its wheels where it is, keeping its heading.
function flipUpright() {
  const p = chassis.translation();
  const r = chassis.rotation();
  const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
  const yaw = Math.atan2(-fwd.z, fwd.x);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  chassis.setTranslation({ x: p.x, y: Math.max(p.y, 0) + 1.5, z: p.z }, true);
  chassis.setRotation(q, true);
  chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
  chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
}

let upsideDownTime = 0;

function startGame() {
  for (const c of coins) {
    c.taken = false;
    c.mesh.visible = true;
  }
  for (const c of crates) {
    c.body.setTranslation(c.start, true);
    c.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    c.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    c.knocked = false;
  }
  resetCar();
  timeLeft = ROUND_TIME;
  state = 'playing';
  ui.overlay.classList.add('hidden');
}

function endGame(won: boolean) {
  state = won ? 'won' : 'lost';
  const knocked = crates.filter((c) => c.knocked).length;
  ui.title.textContent = won ? 'You win!' : "Time's up!";
  ui.subtitle.innerHTML = won
    ? `All coins in ${(ROUND_TIME - timeLeft).toFixed(1)}s<br/>Crates smashed: ${knocked}`
    : `Coins: ${coins.filter((c) => c.taken).length}/${coins.length}<br/>Crates smashed: ${knocked}`;
  ui.start.textContent = 'Press Enter or click to play again';
  ui.overlay.classList.remove('hidden');
}

// ---------- Loop ----------
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const camTarget = new THREE.Vector3();
const forward = new THREE.Vector3();
const spinQ = new THREE.Quaternion();
const steerQ = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

function drive(dt: number) {
  const playing = state === 'playing';
  const up = playing && pressed('KeyW', 'ArrowUp');
  const down = playing && pressed('KeyS', 'ArrowDown');
  const left = playing && pressed('KeyA', 'ArrowLeft');
  const right = playing && pressed('KeyD', 'ArrowRight');
  const hand = playing && pressed('Space');

  const speed = vehicle.currentVehicleSpeed();
  let engine = 0,
    brake = 0;
  if (up) engine = speed < -1 ? 0 : CAR.engineForce;
  if (up && speed < -1) brake = CAR.brakeForce;
  if (down) {
    if (speed > 1) brake = CAR.brakeForce;
    else engine = -CAR.reverseForce;
  }
  if (!up && !down) brake = 0.05;

  // Less steering at high speed keeps the car stable.
  const steerTarget = (((left ? 1 : 0) - (right ? 1 : 0)) * CAR.maxSteer) / (1 + Math.abs(speed) * 0.04);
  steer += (steerTarget - steer) * Math.min(1, CAR.steerSpeed * dt);

  for (let i = 0; i < 4; i++) {
    const front = wheelSpots[i].front;
    vehicle.setWheelSteering(i, front ? steer : 0);
    vehicle.setWheelEngineForce(i, front ? 0 : engine);
    vehicle.setWheelBrake(i, brake + (!front && hand ? CAR.handbrake : 0));
    vehicle.setWheelFrictionSlip(i, !front && hand ? 0.9 : 2.2);
  }
  vehicle.updateVehicle(dt);
}

function update(dt: number) {
  drive(dt);
  world.step();

  // Fell into the sea
  if (chassis.translation().y < -4) resetCar();

  // Auto-flip if stuck upside down or on its side.
  const r = chassis.rotation();
  const upY = new THREE.Vector3(0, 1, 0).applyQuaternion(tmpQ.set(r.x, r.y, r.z, r.w)).y;
  upsideDownTime = upY < 0.3 && Math.abs(vehicle.currentVehicleSpeed()) < 2 ? upsideDownTime + dt : 0;
  if (upsideDownTime > 2) {
    flipUpright();
    upsideDownTime = 0;
  }

  if (state === 'playing') {
    timeLeft -= dt;
    const p = chassis.translation();
    for (const c of coins) {
      if (!c.taken && c.mesh.position.distanceTo(tmpV.set(p.x, p.y, p.z)) < 2.2) {
        c.taken = true;
        c.mesh.visible = false;
      }
    }
    for (const c of crates) {
      if (!c.knocked && c.start.distanceTo(c.body.translation() as THREE.Vector3) > 1.2) c.knocked = true;
    }
    if (coins.every((c) => c.taken)) endGame(true);
    else if (timeLeft <= 0) {
      timeLeft = 0;
      endGame(false);
    }
  }
}

function render(t: number) {
  for (const { body, obj } of synced) {
    const p = body.translation(),
      r = body.rotation();
    obj.position.set(p.x, p.y, p.z);
    obj.quaternion.set(r.x, r.y, r.z, r.w);
  }

  // Wheels: place at suspension length, then steer and spin.
  for (let i = 0; i < 4; i++) {
    const c = vehicle.wheelChassisConnectionPointCs(i)!;
    const len = vehicle.wheelSuspensionLength(i) ?? CAR.suspensionRest;
    wheelMeshes[i].position.set(c.x, c.y - len, c.z);
    steerQ.setFromAxisAngle(Y, vehicle.wheelSteering(i) ?? 0);
    spinQ.setFromAxisAngle(Z, vehicle.wheelRotation(i) ?? 0);
    wheelMeshes[i].quaternion.copy(steerQ);
    wheelMeshes[i].children[0].quaternion.copy(spinQ);
  }

  for (const c of coins) {
    c.mesh.rotation.y = t * 2.5;
    c.mesh.position.y += Math.sin(t * 3 + c.mesh.position.x) * 0.004;
  }

  // Chase camera: uses only the car's heading so flips don't spin the camera.
  tmpQ.copy(carGroup.quaternion);
  forward.set(1, 0, 0).applyQuaternion(tmpQ).setY(0);
  if (forward.lengthSq() < 0.01) forward.set(1, 0, 0);
  forward.normalize();
  camTarget
    .copy(carGroup.position)
    .addScaledVector(forward, -8)
    .add(tmpV.set(0, 3.6, 0));
  camera.position.lerp(camTarget, 0.08);
  camera.lookAt(
    tmpV
      .copy(carGroup.position)
      .addScaledVector(forward, 3)
      .add(new THREE.Vector3(0, 0.8, 0)),
  );

  // Shadow camera follows the car so shadows stay sharp.
  sun.position.copy(carGroup.position).add(tmpV.set(20, 40, 15));
  sun.target.position.copy(carGroup.position);

  ui.coins.textContent = `${coins.filter((c) => c.taken).length}/${coins.length}`;
  ui.time.textContent = Math.ceil(timeLeft).toString();
  ui.crates.textContent = crates.filter((c) => c.knocked).length.toString();
  ui.speed.textContent = `${Math.round(Math.abs(vehicle.currentVehicleSpeed()) * 3.6)} km/h`;

  renderer.render(scene, camera);
}

let last = performance.now();
let acc = 0;
world.timestep = FIXED_DT;
function frame(now: number) {
  acc += Math.min(0.1, (now - last) / 1000);
  last = now;
  while (acc >= FIXED_DT) {
    update(FIXED_DT);
    acc -= FIXED_DT;
  }
  render(now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Debug hook for automated testing.
(window as unknown as { game: unknown }).game = {
  get state() {
    return state;
  },
  get car() {
    return chassis.translation();
  },
  get speed() {
    return vehicle.currentVehicleSpeed();
  },
  get coins() {
    return coins.filter((c) => c.taken).length;
  },
  get crates() {
    return crates.filter((c) => c.knocked).length;
  },
  get timeLeft() {
    return timeLeft;
  },
  coinSpots,
  teleport(x: number, z: number, yaw = 0, y = 2) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    chassis.setTranslation({ x, y, z }, true);
    chassis.setRotation(q, true);
    chassis.setLinvel({ x: 0, y: 0, z: 0 }, true);
    chassis.setAngvel({ x: 0, y: 0, z: 0 }, true);
  },
};
