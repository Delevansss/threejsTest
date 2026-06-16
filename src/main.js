import './styles.css';
import * as THREE from 'three';

const canvas = document.querySelector('#game-canvas');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const speedEl = document.querySelector('#speed');
const overlay = document.querySelector('#overlay');
const overlayTitle = document.querySelector('#overlay-title');
const overlayText = document.querySelector('#overlay-text');
const startButton = document.querySelector('#start-button');

const LANES = [-3.2, 0, 3.2];
const PLAYER_Z = 5.2;
const GROUND_Y = 0;
const PLAYER_STANDING_HEIGHT = 2.45;
const PLAYER_CROUCH_HEIGHT = 1.22;
const PLAYER_WIDTH = 1.0;
const PLAYER_DEPTH = 0.95;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070707);
scene.fog = new THREE.Fog(0x070707, 20, 86);

const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 140);
camera.position.set(0, 6.3, 13.2);
camera.lookAt(0, 1.6, -8);

const clock = new THREE.Clock();

const materials = {
  runner: new THREE.MeshStandardMaterial({
    color: 0xf0cf62,
    roughness: 0.62,
    metalness: 0.08,
  }),
  runnerDark: new THREE.MeshStandardMaterial({
    color: 0x66501c,
    roughness: 0.8,
  }),
  jumpObstacle: new THREE.MeshStandardMaterial({
    color: 0xd66b43,
    roughness: 0.76,
  }),
  crouchObstacle: new THREE.MeshStandardMaterial({
    color: 0x5577d9,
    roughness: 0.7,
  }),
  lane: new THREE.MeshStandardMaterial({
    color: 0x342f22,
    roughness: 0.92,
  }),
  laneLine: new THREE.MeshStandardMaterial({
    color: 0xd8bf55,
    roughness: 0.85,
    emissive: 0x59440c,
    emissiveIntensity: 0.18,
  }),
  spark: new THREE.MeshStandardMaterial({
    color: 0xf2d36d,
    emissive: 0xb08a24,
    emissiveIntensity: 1.15,
  }),
};

function createLights() {
  const hemisphere = new THREE.HemisphereLight(0xe8f7ff, 0x272017, 1.35);
  scene.add(hemisphere);

  const key = new THREE.DirectionalLight(0xffdf92, 3.2);
  key.position.set(7, 12, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -22;
  key.shadow.camera.right = 22;
  key.shadow.camera.top = 22;
  key.shadow.camera.bottom = -22;
  scene.add(key);

  const rim = new THREE.PointLight(0x6c8cff, 3.6, 42);
  rim.position.set(-7, 4, -14);
  scene.add(rim);
}

function createTrack() {
  const group = new THREE.Group();

  const road = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.36, 180), materials.lane);
  road.position.set(0, -0.22, -48);
  road.receiveShadow = true;
  group.add(road);

  for (const x of [-1.6, 1.6]) {
    for (let i = 0; i < 26; i += 1) {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 2.3), materials.laneLine);
      marker.position.set(x, 0.04, 8 - i * 6);
      marker.castShadow = false;
      group.add(marker);
    }
  }

  const edgeGeometry = new THREE.BoxGeometry(0.18, 0.18, 180);
  for (const x of [-6.25, 6.25]) {
    const edge = new THREE.Mesh(edgeGeometry, materials.laneLine);
    edge.position.set(x, 0.02, -48);
    group.add(edge);
  }

  scene.add(group);
  return group;
}

function createRunner() {
  const group = new THREE.Group();
  const body = new THREE.Group();

  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.18, 0.74), materials.runner);
  torso.position.set(0, 1.23, 0);
  torso.castShadow = true;
  body.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.66, 0.68), materials.runner);
  head.position.set(0.36, 2.05, 0.02);
  head.castShadow = true;
  body.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.28, 0.46), materials.runner);
  snout.position.set(0.88, 1.98, 0.02);
  snout.castShadow = true;
  body.add(snout);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.22, 0.3), materials.runner);
  tail.position.set(-0.85, 1.24, 0);
  tail.rotation.z = 0.28;
  tail.castShadow = true;
  body.add(tail);

  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.04), materials.runnerDark);
  eye.position.set(0.72, 2.16, 0.38);
  body.add(eye);

  const legGeometry = new THREE.BoxGeometry(0.22, 0.72, 0.24);
  const frontLeg = new THREE.Mesh(legGeometry, materials.runnerDark);
  frontLeg.position.set(0.28, 0.5, 0.22);
  frontLeg.castShadow = true;
  body.add(frontLeg);

  const backLeg = new THREE.Mesh(legGeometry, materials.runnerDark);
  backLeg.position.set(-0.28, 0.5, -0.2);
  backLeg.castShadow = true;
  body.add(backLeg);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.05), materials.runnerDark);
  badge.position.set(0.52, 1.37, 0.4);
  body.add(badge);

  group.add(body);
  group.position.set(0, GROUND_Y, PLAYER_Z);
  group.userData.body = body;
  group.userData.frontLeg = frontLeg;
  group.userData.backLeg = backLeg;
  return group;
}

function createJumpObstacle() {
  const group = new THREE.Group();
  const width = 1.4 + Math.random() * 0.55;
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, 1.05, 1.0), materials.jumpObstacle);
  body.position.y = 0.52;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.25, 0.2, 1.1), materials.jumpObstacle);
  cap.position.y = 1.15;
  cap.castShadow = true;
  group.add(cap);

  group.userData.kind = 'jump';
  group.userData.collider = { width, height: 1.25, depth: 1.08, y: 0.62 };
  return group;
}

function createCrouchObstacle() {
  const group = new THREE.Group();

  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 1.0), materials.crouchObstacle);
  crossbar.position.y = 2.18;
  crossbar.castShadow = true;
  crossbar.receiveShadow = true;
  group.add(crossbar);

  for (const x of [-1.05, 1.05]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.0, 0.8), materials.crouchObstacle);
    post.position.set(x, 1.0, 0);
    post.castShadow = true;
    group.add(post);
  }

  group.userData.kind = 'crouch';
  group.userData.collider = { width: 2.5, height: 0.52, depth: 1.06, y: 2.18 };
  return group;
}

function createSparkField() {
  const sparks = [];
  for (let i = 0; i < 48; i += 1) {
    const spark = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), materials.spark);
    spark.position.set((Math.random() - 0.5) * 14, 0.4 + Math.random() * 5.8, 8 - Math.random() * 92);
    scene.add(spark);
    sparks.push(spark);
  }
  return sparks;
}

createLights();
const track = createTrack();
const runner = createRunner();
const sparks = createSparkField();
scene.add(runner);

const state = {
  started: false,
  paused: false,
  gameOver: false,
  targetLane: 1,
  currentLane: 1,
  targetX: LANES[1],
  jumpVelocity: 0,
  grounded: true,
  crouching: false,
  speed: 13,
  distance: 0,
  score: 0,
  best: Number(localStorage.getItem('threejsTestBest') ?? 0),
  spawnTimer: 0,
};

const activeObstacles = [];
const obstaclePool = {
  jump: [],
  crouch: [],
};

bestEl.textContent = String(state.best);

function getObstacle(kind) {
  const pool = obstaclePool[kind];
  const obstacle = pool.pop() ?? (kind === 'jump' ? createJumpObstacle() : createCrouchObstacle());
  obstacle.visible = true;
  scene.add(obstacle);
  return obstacle;
}

function releaseObstacle(obstacle) {
  obstacle.visible = false;
  scene.remove(obstacle);
  obstaclePool[obstacle.userData.kind].push(obstacle);
}

function showOverlay(title, text, buttonText) {
  overlay.hidden = false;
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  startButton.textContent = buttonText;
}

function hideOverlay() {
  overlay.hidden = true;
}

function resetGame() {
  while (activeObstacles.length > 0) {
    releaseObstacle(activeObstacles.pop());
  }

  state.started = true;
  state.paused = false;
  state.gameOver = false;
  state.targetLane = 1;
  state.currentLane = 1;
  state.targetX = LANES[1];
  state.jumpVelocity = 0;
  state.grounded = true;
  state.crouching = false;
  state.speed = 13;
  state.distance = 0;
  state.score = 0;
  state.spawnTimer = 0.8;
  runner.position.set(LANES[1], GROUND_Y, PLAYER_Z);
  runner.userData.body.scale.y = 1;
  runner.userData.body.position.y = 0;
  scoreEl.textContent = '0';
  speedEl.textContent = '13';
  hideOverlay();
}

function moveLane(direction) {
  if (!state.started || state.gameOver || state.paused) {
    return;
  }

  state.targetLane = THREE.MathUtils.clamp(state.targetLane + direction, 0, LANES.length - 1);
  state.targetX = LANES[state.targetLane];
}

function jump() {
  if (!state.started || state.gameOver) {
    resetGame();
    return;
  }

  if (state.paused) {
    state.paused = false;
    hideOverlay();
    return;
  }

  if (state.grounded && !state.crouching) {
    state.jumpVelocity = 10.2;
    state.grounded = false;
  }
}

function setCrouch(enabled) {
  if (!state.started || state.gameOver || state.paused) {
    return;
  }
  state.crouching = enabled && state.grounded;
}

function togglePause() {
  if (!state.started || state.gameOver) {
    return;
  }

  state.paused = !state.paused;
  if (state.paused) {
    showOverlay('Paused', 'Press P, Space, or click to continue.', 'Resume');
  } else {
    hideOverlay();
  }
}

function spawnObstacle() {
  const kind = Math.random() < 0.58 ? 'jump' : 'crouch';
  const obstacle = getObstacle(kind);
  const lane = Math.floor(Math.random() * LANES.length);
  obstacle.position.set(LANES[lane], 0, -64 - Math.random() * 9);
  obstacle.rotation.y = (Math.random() - 0.5) * 0.12;
  obstacle.userData.lane = lane;
  activeObstacles.push(obstacle);
}

function setGameOver() {
  state.started = false;
  state.gameOver = true;
  state.best = Math.max(state.best, state.score);
  localStorage.setItem('threejsTestBest', String(state.best));
  bestEl.textContent = String(state.best);
  showOverlay('Game Over', 'Press R, Space, or click to restart.', 'Restart');
}

function getPlayerCollider() {
  const height = state.crouching ? PLAYER_CROUCH_HEIGHT : PLAYER_STANDING_HEIGHT;
  return {
    x: runner.position.x,
    y: runner.position.y + height / 2,
    z: PLAYER_Z,
    width: PLAYER_WIDTH,
    height,
    depth: PLAYER_DEPTH,
  };
}

function collidesWithPlayer(obstacle) {
  const player = getPlayerCollider();
  const collider = obstacle.userData.collider;
  const obstacleBox = {
    x: obstacle.position.x,
    y: collider.y,
    z: obstacle.position.z,
    width: collider.width,
    height: collider.height,
    depth: collider.depth,
  };

  const overlapX = Math.abs(player.x - obstacleBox.x) < (player.width + obstacleBox.width) / 2;
  const overlapY = Math.abs(player.y - obstacleBox.y) < (player.height + obstacleBox.height) / 2;
  const overlapZ = Math.abs(player.z - obstacleBox.z) < (player.depth + obstacleBox.depth) / 2;
  return overlapX && overlapY && overlapZ;
}

function updatePlayer(delta, elapsed) {
  runner.position.x = THREE.MathUtils.damp(runner.position.x, state.targetX, 15, delta);

  state.jumpVelocity -= 28 * delta;
  runner.position.y += state.jumpVelocity * delta;
  if (runner.position.y <= GROUND_Y) {
    runner.position.y = GROUND_Y;
    state.jumpVelocity = 0;
    state.grounded = true;
  }

  if (!state.grounded) {
    state.crouching = false;
  }

  const targetScaleY = state.crouching ? 0.52 : 1;
  const targetBodyY = state.crouching ? -0.55 : 0;
  runner.userData.body.scale.y = THREE.MathUtils.damp(runner.userData.body.scale.y, targetScaleY, 18, delta);
  runner.userData.body.position.y = THREE.MathUtils.damp(runner.userData.body.position.y, targetBodyY, 18, delta);

  const gaitStrength = state.grounded ? (state.crouching ? 0.15 : 0.72) : 0.18;
  const gait = Math.sin(elapsed * 17) * gaitStrength;
  runner.userData.frontLeg.rotation.x = gait;
  runner.userData.backLeg.rotation.x = -gait;
  runner.rotation.z = THREE.MathUtils.damp(runner.rotation.z, (state.targetX - runner.position.x) * -0.08, 10, delta);
}

function updateWorld(delta) {
  state.distance += state.speed * delta;
  state.speed = Math.min(34, 13 + state.distance * 0.028);
  state.score = Math.floor(state.distance * 4.2);
  scoreEl.textContent = String(state.score);
  speedEl.textContent = state.speed.toFixed(0);

  state.spawnTimer -= delta;
  if (state.spawnTimer <= 0) {
    spawnObstacle();
    const difficultyDelay = Math.max(0.44, 1.28 - state.speed * 0.022);
    state.spawnTimer = difficultyDelay + Math.random() * 0.42;
  }

  for (let i = activeObstacles.length - 1; i >= 0; i -= 1) {
    const obstacle = activeObstacles[i];
    obstacle.position.z += state.speed * delta;

    if (collidesWithPlayer(obstacle)) {
      setGameOver();
      return;
    }

    if (obstacle.position.z > 13) {
      activeObstacles.splice(i, 1);
      releaseObstacle(obstacle);
    }
  }

  track.children.forEach((part) => {
    if (part.geometry.parameters.depth && part.geometry.parameters.depth < 4) {
      part.position.z += state.speed * delta;
      if (part.position.z > 12) {
        part.position.z -= 156;
      }
    }
  });

  sparks.forEach((spark, index) => {
    spark.position.z += state.speed * delta * (0.36 + (index % 6) * 0.025);
    spark.rotation.x += delta * 1.4;
    spark.rotation.y += delta * 1.8;
    if (spark.position.z > 12) {
      spark.position.z = -88 - Math.random() * 30;
      spark.position.x = (Math.random() - 0.5) * 14;
      spark.position.y = 0.4 + Math.random() * 5.8;
    }
  });
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.04);
  const elapsed = clock.elapsedTime;

  if (state.started && !state.paused && !state.gameOver) {
    updatePlayer(delta, elapsed);
    updateWorld(delta);
  } else {
    runner.rotation.y = Math.sin(elapsed * 0.8) * 0.1;
  }

  const cameraTargetX = runner.position.x * 0.18;
  camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraTargetX, 4, delta);
  camera.lookAt(runner.position.x * 0.2, 1.55 + runner.position.y * 0.18, -8);
  renderer.render(scene, camera);
}

startButton.addEventListener('click', jump);

window.addEventListener('pointerdown', (event) => {
  if (event.target === startButton) {
    return;
  }
  jump();
});

window.addEventListener('keydown', (event) => {
  if (event.repeat) {
    return;
  }

  if (event.code === 'KeyA' || event.code === 'ArrowLeft') {
    moveLane(-1);
  }
  if (event.code === 'KeyD' || event.code === 'ArrowRight') {
    moveLane(1);
  }
  if (event.code === 'Space') {
    event.preventDefault();
    jump();
  }
  if (event.code === 'KeyS' || event.code === 'ArrowDown' || event.code === 'ControlLeft') {
    event.preventDefault();
    setCrouch(true);
  }
  if (event.code === 'KeyP') {
    togglePause();
  }
  if (event.code === 'KeyR' && state.gameOver) {
    resetGame();
  }
});

window.addEventListener('keyup', (event) => {
  if (event.code === 'KeyS' || event.code === 'ArrowDown' || event.code === 'ControlLeft') {
    setCrouch(false);
  }
});

window.addEventListener('blur', () => {
  setCrouch(false);
});

window.addEventListener('resize', resize);

resize();
showOverlay('3D Runner Prototype', 'A / D move lanes, Space jumps, S or Down crouches.', 'Start');
animate();
