import './styles.css';
import * as THREE from 'three';

const canvas = document.querySelector('#game-canvas');
const app = document.querySelector('#app');
const scoreLabelEl = document.querySelector('#score-label');
const bestLabelEl = document.querySelector('#best-label');
const speedLabelEl = document.querySelector('#speed-label');
const coinsLabelEl = document.querySelector('#coins-label');
const healthLabelEl = document.querySelector('#health-label');
const scoreEl = document.querySelector('#score');
const bestEl = document.querySelector('#best');
const speedEl = document.querySelector('#speed');
const coinsEl = document.querySelector('#coins');
const healthEl = document.querySelector('#health');
const languageLabelEl = document.querySelector('#language-label');
const languageSelect = document.querySelector('#language-select');
const controlGridEl = document.querySelector('.control-grid');
const shopTitleEl = document.querySelector('#shop-title');
const buyHealthButton = document.querySelector('#buy-health-button');
const actionLabelEls = {
  left: document.querySelector('#label-left'),
  right: document.querySelector('#label-right'),
  jump: document.querySelector('#label-jump'),
  crouch: document.querySelector('#label-crouch'),
};
const keyEls = {
  left: document.querySelector('#key-left'),
  right: document.querySelector('#key-right'),
  jump: document.querySelector('#key-jump'),
  crouch: document.querySelector('#key-crouch'),
};
const lettersProgressLabelEl = document.querySelector('#letters-progress-label');
const lettersProgressFillEl = document.querySelector('#letters-progress-fill');
const controlCountdownEl = document.querySelector('#control-countdown');
const lastSwapEl = document.querySelector('#last-swap');
const swapAlertEl = document.querySelector('#swap-alert');
const feedbackEl = document.querySelector('#feedback');
const overlay = document.querySelector('#overlay');
const overlayTitle = document.querySelector('#overlay-title');
const overlayText = document.querySelector('#overlay-text');
const startButton = document.querySelector('#start-button');

const ACTIONS = ['left', 'right', 'jump', 'crouch'];
const RUNNER_ACTIONS = ['left', 'right', 'crouch'];
const INITIAL_BINDINGS = {
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'KeyS',
};
const LETTER_CODES = Array.from({ length: 26 }, (_, index) => `Key${String.fromCharCode(65 + index)}`);
const CONTROL_CHANGE_MIN_SECONDS = 20;
const CONTROL_CHANGE_MAX_SECONDS = 30;
const WRONG_KEY_PENALTY = 50;
const OBSTACLE_SCORE = 100;
const COIN_SCORE = 25;
const COIN_SPAWN_MIN_SECONDS = 1.1;
const COIN_SPAWN_MAX_SECONDS = 2.1;
const STARTING_HEALTH = 3;
const MAX_HEALTH = 6;
const HEALTH_COST = 5;
const HIT_COOLDOWN_SECONDS = 0.9;
const WRONG_KEY_STUN_SECONDS = 1.25;
const SWAP_ALERT_SECONDS = 1.6;
const DEFAULT_LANGUAGE = 'en';
const SUPPORTED_LANGUAGES = ['en', 'zh'];
const I18N = {
  en: {
    appTitle: '3D Runner Prototype',
    canvasLabel: 'Three.js runner game',
    score: 'Score',
    best: 'Best',
    speed: 'Speed',
    coins: 'Coins',
    health: 'Lives',
    language: 'Language',
    shop: 'Shop',
    buyHealth: 'Buy life - {cost} coins',
    buyHealthFull: 'Lives full',
    buyHealthPoor: 'Need {cost} coins',
    currentControls: 'Current controls',
    left: 'Left',
    right: 'Right',
    jump: 'Jump',
    crouch: 'Crouch',
    space: 'Space',
    lettersProgress: 'Letters {used} / {total}',
    startCountdown: 'Start to begin',
    paused: 'Paused',
    gameOverStatus: 'Game over',
    alphabetCleared: 'Alphabet cleared',
    nextSwap: 'Next key swap in {seconds}s',
    finalBoss: 'Final Boss: Space -> {key} in {seconds}s',
    controlChanged: '{action} -> {key}',
    lastSwapNone: 'No swaps yet',
    lastSwap: 'Last swap: {action} -> {key}',
    wrongKey: 'Wrong key {key} -{points}',
    coinCollected: 'Coin +{points}',
    obstacleCleared: 'Obstacle +{points}',
    lifeBought: 'Life +1',
    hitTaken: 'Hit -1 life',
    lifeEmpty: 'No lives. Restarting...',
    startText: 'Follow the live controls. Old keys cost 50 points.',
    startButton: 'Start',
    pausedTitle: 'Paused',
    pausedText: 'Press P, current jump key, or click to continue.',
    resumeButton: 'Resume',
    gameOverTitle: 'Game Over',
    gameOverText: 'Press R, Space, or click to restart.',
    restartButton: 'Restart',
    clearTitle: 'Clear!',
    clearText: 'You survived the full alphabet. The Space boss has fallen.',
    playAgainButton: 'Play Again',
  },
  zh: {
    appTitle: '3D 跑酷原型',
    canvasLabel: 'Three.js 跑酷游戏',
    score: '分数',
    best: '最佳',
    speed: '速度',
    coins: '金币',
    health: '生命',
    language: '语言',
    shop: '商店',
    buyHealth: '购买生命 - {cost} 金币',
    buyHealthFull: '生命已满',
    buyHealthPoor: '需要 {cost} 金币',
    currentControls: '当前按键',
    left: '左移',
    right: '右移',
    jump: '跳跃',
    crouch: '下蹲',
    space: '空格',
    lettersProgress: '字母 {used} / {total}',
    startCountdown: '开始后倒计时',
    paused: '暂停中',
    gameOverStatus: '游戏结束',
    alphabetCleared: '字母通关',
    nextSwap: '{seconds} 秒后换键',
    finalBoss: '最终 Boss：空格 -> {key}，{seconds} 秒后',
    controlChanged: '{action} -> {key}',
    lastSwapNone: '暂无换键',
    lastSwap: '上次换键：{action} -> {key}',
    wrongKey: '旧键 {key} -{points}',
    coinCollected: '金币 +{points}',
    obstacleCleared: '越过障碍 +{points}',
    lifeBought: '生命 +1',
    hitTaken: '撞击 -1 生命',
    lifeEmpty: '生命耗尽，重启中...',
    startText: '跟随实时按键操作。按到旧键会扣 50 分。',
    startButton: '开始',
    pausedTitle: '暂停',
    pausedText: '按 P、当前跳跃键或点击按钮继续。',
    resumeButton: '继续',
    gameOverTitle: '游戏结束',
    gameOverText: '按 R、空格或点击按钮重新开始。',
    restartButton: '重开',
    clearTitle: '通关！',
    clearText: '你用完了 26 个字母，击败了空格 Boss。',
    playAgainButton: '再来一局',
  },
};
let currentLanguage = SUPPORTED_LANGUAGES.includes(localStorage.getItem('threejsTestLanguage'))
  ? localStorage.getItem('threejsTestLanguage')
  : DEFAULT_LANGUAGE;

function t(key, params = {}) {
  const template = I18N[currentLanguage][key] ?? I18N[DEFAULT_LANGUAGE][key] ?? key;
  return Object.entries(params).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    template,
  );
}

const LANES = [-2.35, 2.35];
const START_LANE = 0;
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
  dodgeObstacle: new THREE.MeshStandardMaterial({
    color: 0x8b5cf6,
    roughness: 0.66,
    emissive: 0x24114f,
    emissiveIntensity: 0.18,
  }),
  coin: new THREE.MeshStandardMaterial({
    color: 0xffd54d,
    roughness: 0.35,
    metalness: 0.55,
    emissive: 0x9b6900,
    emissiveIntensity: 0.45,
  }),
  waste: new THREE.MeshStandardMaterial({
    color: 0x6b3f1d,
    roughness: 0.9,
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

  const road = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.36, 180), materials.lane);
  road.position.set(0, -0.22, -48);
  road.receiveShadow = true;
  group.add(road);

  for (let i = 0; i < 26; i += 1) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 2.35), materials.laneLine);
    marker.position.set(0, 0.04, 8 - i * 6);
    marker.castShadow = false;
    group.add(marker);
  }

  const edgeGeometry = new THREE.BoxGeometry(0.18, 0.18, 180);
  for (const x of [-4.7, 4.7]) {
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

function createDodgeObstacle() {
  const group = new THREE.Group();
  const width = 1.8;
  const height = 4.4;
  const depth = 5.8;

  const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials.dodgeObstacle);
  wall.position.y = height / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  for (const z of [-2.25, 0, 2.25]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.18, 0.36), materials.laneLine);
    band.position.set(0, height - 0.42, z);
    band.castShadow = true;
    group.add(band);
  }

  group.userData.kind = 'dodge';
  group.userData.collider = { width, height, depth, y: height / 2 };
  return group;
}

function createCoin() {
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 28), materials.coin);
  coin.rotation.x = Math.PI / 2;
  coin.castShadow = true;
  coin.userData.collider = { width: 0.9, height: 1.1, depth: 0.9, y: 0.95 };
  return coin;
}

function createWastePile() {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), materials.waste);
  base.scale.set(1.25, 0.5, 1);
  base.castShadow = true;
  group.add(base);

  const middle = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), materials.waste);
  middle.position.set(0.02, 0.2, 0);
  middle.scale.set(1.05, 0.65, 0.9);
  middle.castShadow = true;
  group.add(middle);

  const top = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 6), materials.waste);
  top.position.set(-0.04, 0.38, 0.02);
  top.castShadow = true;
  group.add(top);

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

function getInitialUsedLetters() {
  return new Set(
    Object.values(INITIAL_BINDINGS).filter((code) => LETTER_CODES.includes(code)),
  );
}

function getRandomControlDelay() {
  return THREE.MathUtils.randFloat(CONTROL_CHANGE_MIN_SECONDS, CONTROL_CHANGE_MAX_SECONDS);
}

function getKeyLabel(code) {
  if (code === 'Space') {
    return t('space');
  }
  if (code.startsWith('Key')) {
    return code.slice(3);
  }
  return code;
}

const state = {
  started: false,
  paused: false,
  gameOver: false,
  cleared: false,
  targetLane: START_LANE,
  currentLane: START_LANE,
  targetX: LANES[START_LANE],
  jumpVelocity: 0,
  grounded: true,
  crouching: false,
  speed: 13,
  distance: 0,
  earnedScore: 0,
  score: 0,
  coins: 0,
  health: STARTING_HEALTH,
  penalty: 0,
  best: Number(localStorage.getItem('threejsTestBest') ?? 0),
  spawnTimer: 0,
  coinSpawnTimer: 0,
  hitCooldown: 0,
  stunTimer: 0,
  restartTimer: 0,
  bindings: { ...INITIAL_BINDINGS },
  usedLetters: getInitialUsedLetters(),
  staleKeys: new Set(),
  swappableActions: [...RUNNER_ACTIONS],
  controlTimer: 0,
  feedbackTimer: 0,
  flashTimer: 0,
  hitFlashTimer: 0,
  feedbackContent: null,
  swapNotice: null,
  swapAlertTimer: 0,
  swapNoticeInHud: false,
  overlayContent: null,
};

const activeObstacles = [];
const activeCoins = [];
const activeWastePiles = [];
const obstaclePool = {
  jump: [],
  crouch: [],
  dodge: [],
};
const coinPool = [];
const wastePool = [];

bestEl.textContent = String(state.best);

function applyLanguage() {
  document.documentElement.lang = currentLanguage === 'zh' ? 'zh-CN' : 'en';
  canvas.setAttribute('aria-label', t('canvasLabel'));
  languageSelect.querySelector('option[value="en"]').textContent = 'English';
  languageSelect.querySelector('option[value="zh"]').textContent = '\u4e2d\u6587';
  languageSelect.value = currentLanguage;
  languageSelect.setAttribute('aria-label', t('language'));
  controlGridEl.setAttribute('aria-label', t('currentControls'));
  scoreLabelEl.textContent = t('score');
  bestLabelEl.textContent = t('best');
  speedLabelEl.textContent = t('speed');
  coinsLabelEl.textContent = t('coins');
  healthLabelEl.textContent = t('health');
  languageLabelEl.textContent = t('language');
  shopTitleEl.textContent = t('shop');

  ACTIONS.forEach((action) => {
    actionLabelEls[action].textContent = t(action);
  });

  if (state.feedbackContent && !feedbackEl.hidden) {
    feedbackEl.textContent = getFeedbackText(state.feedbackContent);
  }

  if (state.overlayContent && !overlay.hidden) {
    overlayTitle.textContent = t(state.overlayContent.titleKey);
    overlayText.textContent = t(state.overlayContent.textKey);
    startButton.textContent = t(state.overlayContent.buttonKey);
  }

  updateControlsUI();
  updateVitalsUI();
  updateShopUI();
  updateSwapNoticeUI();
}

function getUnusedLetterCodes() {
  return LETTER_CODES.filter((code) => !state.usedLetters.has(code));
}

function getScore() {
  return Math.max(0, state.earnedScore - state.penalty);
}

function updateScoreUI() {
  state.score = getScore();
  scoreEl.textContent = String(state.score);
}

function updateBestScore() {
  state.best = Math.max(state.best, state.score);
  localStorage.setItem('threejsTestBest', String(state.best));
  bestEl.textContent = String(state.best);
}

function updateVitalsUI() {
  coinsEl.textContent = String(state.coins);
  healthEl.textContent = `${state.health}/${MAX_HEALTH}`;
}

function updateShopUI() {
  const isFull = state.health >= MAX_HEALTH;
  const canAfford = state.coins >= HEALTH_COST;
  buyHealthButton.disabled = isFull || !canAfford;

  if (isFull) {
    buyHealthButton.textContent = t('buyHealthFull');
    return;
  }

  if (!canAfford) {
    buyHealthButton.textContent = t('buyHealthPoor', { cost: HEALTH_COST });
    return;
  }

  buyHealthButton.textContent = t('buyHealth', { cost: HEALTH_COST });
}

function addScore(points, feedbackKey) {
  state.earnedScore += points;
  updateScoreUI();

  if (feedbackKey) {
    showFeedback(feedbackKey, { points });
  }
}

function addCoin() {
  state.coins += 1;
  updateVitalsUI();
  updateShopUI();
  addScore(COIN_SCORE, 'coinCollected');
}

function buyHealth() {
  if (state.health >= MAX_HEALTH || state.coins < HEALTH_COST) {
    return;
  }

  state.coins -= HEALTH_COST;
  state.health += 1;
  updateVitalsUI();
  updateShopUI();
  showFeedback('lifeBought');
}

function isGameplayActive() {
  return state.started && !state.paused && !state.gameOver && !state.cleared;
}

function isControlLocked() {
  return state.stunTimer > 0 || state.restartTimer > 0;
}

function getActionForKey(code) {
  return ACTIONS.find((action) => state.bindings[action] === code);
}

function updateControlsUI() {
  ACTIONS.forEach((action) => {
    keyEls[action].textContent = getKeyLabel(state.bindings[action]);
  });

  lettersProgressLabelEl.textContent = t('lettersProgress', {
    used: state.usedLetters.size,
    total: LETTER_CODES.length,
  });
  const progressRatio = THREE.MathUtils.clamp(state.usedLetters.size / LETTER_CODES.length, 0, 1);
  lettersProgressFillEl.style.transform = `scaleX(${progressRatio})`;

  if (!state.started && !state.gameOver && !state.cleared) {
    controlCountdownEl.textContent = t('startCountdown');
    return;
  }

  if (state.paused) {
    controlCountdownEl.textContent = t('paused');
    return;
  }

  if (state.gameOver) {
    controlCountdownEl.textContent = t('gameOverStatus');
    return;
  }

  if (state.cleared) {
    controlCountdownEl.textContent = t('alphabetCleared');
    return;
  }

  const remainingLetters = getUnusedLetterCodes();
  const seconds = Math.max(0, Math.ceil(state.controlTimer));

  if (remainingLetters.length === 1) {
    controlCountdownEl.textContent = t('finalBoss', {
      key: getKeyLabel(remainingLetters[0]),
      seconds,
    });
    return;
  }

  controlCountdownEl.textContent = t('nextSwap', { seconds });
}

function getSwapNoticeText(notice) {
  if (!notice) {
    return t('lastSwapNone');
  }

  return t('lastSwap', {
    action: t(notice.actionKey),
    key: getKeyLabel(notice.keyCode),
  });
}

function getControlChangedText(notice) {
  if (!notice) {
    return '';
  }

  return t('controlChanged', {
    action: t(notice.actionKey),
    key: getKeyLabel(notice.keyCode),
  });
}

function updateSwapNoticeUI() {
  if (state.swapNotice && !state.swapNoticeInHud) {
    swapAlertEl.textContent = getControlChangedText(state.swapNotice);
    swapAlertEl.hidden = false;
  } else {
    swapAlertEl.hidden = true;
  }

  lastSwapEl.textContent = state.swapNoticeInHud
    ? getSwapNoticeText(state.swapNotice)
    : t('lastSwapNone');
}

function showSwapNotice(actionKey, keyCode) {
  state.swapNotice = { actionKey, keyCode };
  state.swapAlertTimer = SWAP_ALERT_SECONDS;
  state.swapNoticeInHud = false;
  updateSwapNoticeUI();
}

function updateSwapAlert(delta) {
  if (!state.swapNotice || state.swapNoticeInHud) {
    return;
  }

  state.swapAlertTimer -= delta;
  if (state.swapAlertTimer <= 0) {
    state.swapNoticeInHud = true;
    updateSwapNoticeUI();
  }
}

function getFeedbackText(content) {
  if (content.key === 'controlChanged') {
    return t(content.key, {
      action: t(content.params.actionKey),
      key: getKeyLabel(content.params.keyCode),
    });
  }

  if (content.key === 'wrongKey') {
    return t(content.key, {
      key: getKeyLabel(content.params.keyCode),
      points: content.params.points,
    });
  }

  return t(content.key, content.params);
}

function showFeedback(key, params = {}, kind = 'notice') {
  state.feedbackContent = { key, params };
  feedbackEl.textContent = getFeedbackText(state.feedbackContent);
  feedbackEl.dataset.kind = kind;
  feedbackEl.hidden = false;
  state.feedbackTimer = 1.25;

  if (kind === 'wrong') {
    app.classList.add('wrong-key-flash');
    state.flashTimer = 0.25;
  }
}

function updateFeedback(delta) {
  if (state.feedbackTimer > 0) {
    state.feedbackTimer -= delta;
    if (state.feedbackTimer <= 0) {
      feedbackEl.hidden = true;
      state.feedbackContent = null;
    }
  }

  if (state.flashTimer > 0) {
    state.flashTimer -= delta;
    if (state.flashTimer <= 0) {
      app.classList.remove('wrong-key-flash');
    }
  }

  if (state.hitFlashTimer > 0) {
    state.hitFlashTimer -= delta;
    if (state.hitFlashTimer <= 0) {
      app.classList.remove('hit-flash');
    }
  }
}

function updateGlobalTimers(delta) {
  if (state.stunTimer > 0) {
    state.stunTimer = Math.max(0, state.stunTimer - delta);
  }

  if (state.hitCooldown > 0) {
    state.hitCooldown = Math.max(0, state.hitCooldown - delta);
  }

  updateSwapAlert(delta);

  if (state.restartTimer > 0) {
    state.restartTimer -= delta;
    if (state.restartTimer <= 0) {
      resetGame();
    }
  }
}

function resetControlSystem() {
  state.bindings = { ...INITIAL_BINDINGS };
  state.usedLetters = getInitialUsedLetters();
  state.staleKeys = new Set();
  state.swappableActions = [...RUNNER_ACTIONS];
  state.controlTimer = getRandomControlDelay();
  state.penalty = 0;
  state.feedbackTimer = 0;
  state.flashTimer = 0;
  state.hitFlashTimer = 0;
  state.feedbackContent = null;
  state.swapNotice = null;
  state.swapAlertTimer = 0;
  state.swapNoticeInHud = false;
  feedbackEl.hidden = true;
  swapAlertEl.hidden = true;
  app.classList.remove('wrong-key-flash');
  app.classList.remove('hit-flash');
  updateControlsUI();
  updateSwapNoticeUI();
}

function addStaleKey(code) {
  if (!Object.values(state.bindings).includes(code)) {
    state.staleKeys.add(code);
  }
}

function replaceControl(action, nextCode) {
  const previousCode = state.bindings[action];
  state.bindings[action] = nextCode;
  state.usedLetters.add(nextCode);
  addStaleKey(previousCode);

  if (action === 'crouch') {
    state.crouching = false;
  }

  showSwapNotice(action, nextCode);
  updateControlsUI();
}

function setClear() {
  state.started = false;
  state.cleared = true;
  state.crouching = false;
  updateScoreUI();
  updateBestScore();
  updateControlsUI();
  showOverlay('clearTitle', 'clearText', 'playAgainButton');
}

function performControlChange() {
  const remainingLetters = getUnusedLetterCodes();

  if (remainingLetters.length === 0) {
    setClear();
    return;
  }

  if (remainingLetters.length === 1) {
    replaceControl('jump', remainingLetters[0]);
    addStaleKey('Space');
    setClear();
    return;
  }

  if (state.swappableActions.length === 0) {
    state.swappableActions = [...RUNNER_ACTIONS];
  }

  const actionIndex = Math.floor(Math.random() * state.swappableActions.length);
  const [action] = state.swappableActions.splice(actionIndex, 1);
  const nextCode = remainingLetters[Math.floor(Math.random() * remainingLetters.length)];
  replaceControl(action, nextCode);
  state.controlTimer = getRandomControlDelay();
}

function updateControlTimer(delta) {
  if (!isGameplayActive()) {
    return;
  }

  state.controlTimer -= delta;
  if (state.controlTimer <= 0) {
    performControlChange();
  }
}

function applyWrongKeyPenalty(code) {
  if (!isGameplayActive()) {
    return;
  }

  state.penalty += WRONG_KEY_PENALTY;
  state.stunTimer = WRONG_KEY_STUN_SECONDS;
  state.crouching = false;
  spawnWastePile();
  updateScoreUI();
  showFeedback('wrongKey', {
    keyCode: code,
    points: WRONG_KEY_PENALTY,
  }, 'wrong');
}

function getObstacle(kind) {
  const pool = obstaclePool[kind];
  const factories = {
    jump: createJumpObstacle,
    crouch: createCrouchObstacle,
    dodge: createDodgeObstacle,
  };
  const obstacle = pool.pop() ?? factories[kind]();
  obstacle.visible = true;
  scene.add(obstacle);
  return obstacle;
}

function getCoin() {
  const coin = coinPool.pop() ?? createCoin();
  coin.visible = true;
  scene.add(coin);
  return coin;
}

function getWastePile() {
  const pile = wastePool.pop() ?? createWastePile();
  pile.visible = true;
  scene.add(pile);
  return pile;
}

function releaseObstacle(obstacle) {
  obstacle.visible = false;
  scene.remove(obstacle);
  obstaclePool[obstacle.userData.kind].push(obstacle);
}

function releaseCoin(coin) {
  coin.visible = false;
  scene.remove(coin);
  coinPool.push(coin);
}

function releaseWastePile(pile) {
  pile.visible = false;
  scene.remove(pile);
  wastePool.push(pile);
}

function showOverlay(titleKey, textKey, buttonKey) {
  state.overlayContent = { titleKey, textKey, buttonKey };
  overlay.hidden = false;
  overlayTitle.textContent = t(titleKey);
  overlayText.textContent = t(textKey);
  startButton.textContent = t(buttonKey);
}

function hideOverlay() {
  overlay.hidden = true;
}

function resetGame() {
  while (activeObstacles.length > 0) {
    releaseObstacle(activeObstacles.pop());
  }
  while (activeCoins.length > 0) {
    releaseCoin(activeCoins.pop());
  }
  while (activeWastePiles.length > 0) {
    releaseWastePile(activeWastePiles.pop());
  }

  state.started = true;
  state.paused = false;
  state.gameOver = false;
  state.cleared = false;
  state.targetLane = START_LANE;
  state.currentLane = START_LANE;
  state.targetX = LANES[START_LANE];
  state.jumpVelocity = 0;
  state.grounded = true;
  state.crouching = false;
  state.speed = 13;
  state.distance = 0;
  state.earnedScore = 0;
  state.score = 0;
  state.coins = 0;
  state.health = STARTING_HEALTH;
  state.penalty = 0;
  state.spawnTimer = 0.8;
  state.coinSpawnTimer = 0.6;
  state.hitCooldown = 0;
  state.stunTimer = 0;
  state.restartTimer = 0;
  runner.position.set(LANES[START_LANE], GROUND_Y, PLAYER_Z);
  runner.userData.body.scale.y = 1;
  runner.userData.body.position.y = 0;
  resetControlSystem();
  updateScoreUI();
  updateVitalsUI();
  updateShopUI();
  speedEl.textContent = '13';
  hideOverlay();
}

function moveLane(direction) {
  if (!state.started || state.gameOver || state.paused || isControlLocked()) {
    return;
  }

  state.targetLane = THREE.MathUtils.clamp(state.targetLane + direction, 0, LANES.length - 1);
  state.currentLane = state.targetLane;
  state.targetX = LANES[state.targetLane];
}

function jump() {
  if (!state.started || state.gameOver || state.cleared) {
    resetGame();
    return;
  }

  if (isControlLocked()) {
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
  if (!state.started || state.gameOver || state.paused || isControlLocked()) {
    return;
  }
  state.crouching = enabled && state.grounded;
}

function togglePause() {
  if (!state.started || state.gameOver || state.cleared) {
    return;
  }

  state.paused = !state.paused;
  if (state.paused) {
    showOverlay('pausedTitle', 'pausedText', 'resumeButton');
  } else {
    hideOverlay();
  }
  updateControlsUI();
}

function spawnObstacle() {
  const roll = Math.random();
  const kind = roll < 0.45 ? 'jump' : roll < 0.82 ? 'crouch' : 'dodge';
  const obstacle = getObstacle(kind);
  const lane = Math.floor(Math.random() * LANES.length);
  obstacle.position.set(LANES[lane], 0, -64 - Math.random() * 9);
  obstacle.rotation.y = (Math.random() - 0.5) * 0.12;
  obstacle.userData.lane = lane;
  obstacle.userData.scored = false;
  activeObstacles.push(obstacle);
}

function spawnCoin() {
  const coin = getCoin();
  const lane = Math.floor(Math.random() * LANES.length);
  coin.position.set(LANES[lane], 0.9, -56 - Math.random() * 20);
  coin.rotation.y = Math.random() * Math.PI;
  coin.userData.lane = lane;
  activeCoins.push(coin);
}

function spawnWastePile() {
  const pile = getWastePile();
  pile.position.set(runner.position.x - 0.42, 0.08, PLAYER_Z + 0.72);
  pile.rotation.y = Math.random() * Math.PI;
  pile.scale.setScalar(0.2);
  pile.userData.life = 2.1;
  activeWastePiles.push(pile);
}

function setGameOver() {
  state.started = false;
  state.gameOver = true;
  state.crouching = false;
  updateScoreUI();
  updateBestScore();
  updateControlsUI();
  showOverlay('gameOverTitle', 'gameOverText', 'restartButton');
}

function scheduleRestart() {
  state.started = false;
  state.crouching = false;
  state.restartTimer = 1.0;
  showFeedback('lifeEmpty', {}, 'wrong');
}

function handleObstacleHit() {
  if (state.hitCooldown > 0 || state.restartTimer > 0) {
    return;
  }

  state.health = Math.max(0, state.health - 1);
  state.hitCooldown = HIT_COOLDOWN_SECONDS;
  state.hitFlashTimer = 0.28;
  app.classList.add('hit-flash');
  updateVitalsUI();
  updateShopUI();

  if (state.health <= 0) {
    scheduleRestart();
    return;
  }

  showFeedback('hitTaken', {}, 'wrong');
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

function collidesWithPlayerObject(object) {
  const player = getPlayerCollider();
  const collider = object.userData.collider;
  const objectBox = {
    x: object.position.x,
    y: collider.y,
    z: object.position.z,
    width: collider.width,
    height: collider.height,
    depth: collider.depth,
  };

  const overlapX = Math.abs(player.x - objectBox.x) < (player.width + objectBox.width) / 2;
  const overlapY = Math.abs(player.y - objectBox.y) < (player.height + objectBox.height) / 2;
  const overlapZ = Math.abs(player.z - objectBox.z) < (player.depth + objectBox.depth) / 2;
  return overlapX && overlapY && overlapZ;
}

function collidesWithPlayer(obstacle) {
  return collidesWithPlayerObject(obstacle);
}

function hasPassedPlayer(object) {
  const collider = object.userData.collider;
  return object.position.z > PLAYER_Z + (collider.depth + PLAYER_DEPTH) / 2;
}

function isInPlayerLane(object) {
  return Math.abs(runner.position.x - object.position.x) < 1.15;
}

function updatePlayer(delta, elapsed) {
  const stunned = state.stunTimer > 0;

  if (!stunned) {
    runner.position.x = THREE.MathUtils.damp(runner.position.x, state.targetX, 15, delta);
  }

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

  const targetScaleY = stunned ? 0.48 : state.crouching ? 0.52 : 1;
  const targetBodyY = stunned ? -0.58 : state.crouching ? -0.55 : 0;
  runner.userData.body.scale.y = THREE.MathUtils.damp(runner.userData.body.scale.y, targetScaleY, 18, delta);
  runner.userData.body.position.y = THREE.MathUtils.damp(runner.userData.body.position.y, targetBodyY, 18, delta);

  const gaitStrength = stunned ? 0 : state.grounded ? (state.crouching ? 0.15 : 0.72) : 0.18;
  const gait = Math.sin(elapsed * 17) * gaitStrength;
  runner.userData.frontLeg.rotation.x = gait;
  runner.userData.backLeg.rotation.x = -gait;
  runner.rotation.x = THREE.MathUtils.damp(runner.rotation.x, stunned ? -0.18 : 0, 10, delta);
  runner.rotation.z = THREE.MathUtils.damp(runner.rotation.z, stunned ? 0.08 : (state.targetX - runner.position.x) * -0.08, 10, delta);
}

function updateWorld(delta) {
  updateControlTimer(delta);
  if (!isGameplayActive()) {
    return;
  }

  state.distance += state.speed * delta;
  state.speed = Math.min(34, 13 + state.distance * 0.028);
  speedEl.textContent = state.speed.toFixed(0);

  state.spawnTimer -= delta;
  if (state.spawnTimer <= 0) {
    spawnObstacle();
    const difficultyDelay = Math.max(0.44, 1.28 - state.speed * 0.022);
    state.spawnTimer = difficultyDelay + Math.random() * 0.42;
  }

  state.coinSpawnTimer -= delta;
  if (state.coinSpawnTimer <= 0) {
    spawnCoin();
    state.coinSpawnTimer = THREE.MathUtils.randFloat(COIN_SPAWN_MIN_SECONDS, COIN_SPAWN_MAX_SECONDS);
  }

  for (let i = activeObstacles.length - 1; i >= 0; i -= 1) {
    const obstacle = activeObstacles[i];
    obstacle.position.z += state.speed * delta;

    if (collidesWithPlayer(obstacle)) {
      activeObstacles.splice(i, 1);
      releaseObstacle(obstacle);
      handleObstacleHit();
      if (state.restartTimer > 0) {
        return;
      }
      continue;
    }

    if (!obstacle.userData.scored && hasPassedPlayer(obstacle)) {
      obstacle.userData.scored = true;
      if (obstacle.userData.kind !== 'dodge' && isInPlayerLane(obstacle)) {
        addScore(OBSTACLE_SCORE, 'obstacleCleared');
      }
    }

    if (obstacle.position.z > 13) {
      activeObstacles.splice(i, 1);
      releaseObstacle(obstacle);
    }
  }

  for (let i = activeCoins.length - 1; i >= 0; i -= 1) {
    const coin = activeCoins[i];
    coin.position.z += state.speed * delta;
    coin.rotation.z += delta * 7.5;

    if (collidesWithPlayerObject(coin)) {
      activeCoins.splice(i, 1);
      releaseCoin(coin);
      addCoin();
      continue;
    }

    if (coin.position.z > 13) {
      activeCoins.splice(i, 1);
      releaseCoin(coin);
    }
  }

  for (let i = activeWastePiles.length - 1; i >= 0; i -= 1) {
    const pile = activeWastePiles[i];
    pile.userData.life -= delta;
    pile.position.z += state.speed * delta;
    pile.scale.setScalar(THREE.MathUtils.damp(pile.scale.x, 1, 9, delta));

    if (pile.userData.life <= 0 || pile.position.z > 13) {
      activeWastePiles.splice(i, 1);
      releaseWastePile(pile);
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
  updateFeedback(delta);
  updateGlobalTimers(delta);

  if (isGameplayActive()) {
    updatePlayer(delta, elapsed);
    updateWorld(delta);
  } else {
    runner.rotation.y = Math.sin(elapsed * 0.8) * 0.1;
  }

  const cameraTargetX = runner.position.x * 0.18;
  camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraTargetX, 4, delta);
  camera.lookAt(runner.position.x * 0.2, 1.55 + runner.position.y * 0.18, -8);
  renderer.render(scene, camera);
  updateControlsUI();
}

function activateOverlayAction() {
  if (state.paused) {
    state.paused = false;
    hideOverlay();
    updateControlsUI();
    return;
  }

  resetGame();
}

function handleControlAction(action) {
  if (action === 'left') {
    moveLane(-1);
  }
  if (action === 'right') {
    moveLane(1);
  }
  if (action === 'jump') {
    jump();
  }
  if (action === 'crouch') {
    setCrouch(true);
  }
}

startButton.addEventListener('click', activateOverlayAction);
buyHealthButton.addEventListener('click', buyHealth);

languageSelect.addEventListener('change', (event) => {
  const nextLanguage = event.target.value;
  if (!SUPPORTED_LANGUAGES.includes(nextLanguage)) {
    return;
  }

  currentLanguage = nextLanguage;
  localStorage.setItem('threejsTestLanguage', currentLanguage);
  applyLanguage();
});

window.addEventListener('keydown', (event) => {
  if (event.repeat) {
    return;
  }

  if (event.code === 'KeyP') {
    togglePause();
    return;
  }

  if (event.code === 'KeyR' && (state.gameOver || state.cleared)) {
    resetGame();
    return;
  }

  if (!state.started && (event.code === 'Space' || event.code === 'Enter')) {
    event.preventDefault();
    resetGame();
    return;
  }

  if (state.paused && (event.code === state.bindings.jump || event.code === 'Space')) {
    event.preventDefault();
    state.paused = false;
    hideOverlay();
    updateControlsUI();
    return;
  }

  if (!isGameplayActive()) {
    return;
  }

  const action = getActionForKey(event.code);
  if (action) {
    event.preventDefault();
    handleControlAction(action);
    return;
  }

  if (state.staleKeys.has(event.code)) {
    event.preventDefault();
    applyWrongKeyPenalty(event.code);
  }
});

window.addEventListener('keyup', (event) => {
  if (event.code === state.bindings.crouch) {
    setCrouch(false);
  }
});

window.addEventListener('blur', () => {
  setCrouch(false);
});

window.addEventListener('resize', resize);

resize();
showOverlay('appTitle', 'startText', 'startButton');
applyLanguage();
animate();
