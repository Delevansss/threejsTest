import * as THREE from 'three';
import './styles.css';

const canvas = document.querySelector('#world');
const intro = document.querySelector('#intro');
const ending = document.querySelector('#ending');
const beginButton = document.querySelector('#begin');
const againButton = document.querySelector('#again');
const hud = document.querySelector('#hud');
const timeValue = document.querySelector('#time-value');
const whisper = document.querySelector('#whisper');
const cursor = document.querySelector('#cursor');
const revelation = document.querySelector('#revelation');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080a12);
scene.fog = new THREE.FogExp2(0x080a12, 0.036);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0.5, 18);

scene.add(new THREE.HemisphereLight(0xbcc8ff, 0x170f20, 1.2));
const keyLight = new THREE.PointLight(0xffffff, 18, 35, 2);
keyLight.position.set(0, 7, 8);
scene.add(keyLight);

const pointer = new THREE.Vector2(10, 10);
const pointerWorld = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
let playing = false;
let failed = false;
let elapsed = 0;
let lastTime = performance.now();
let spawnClock = 0;
let whisperTimer = 0;
let kissCooldown = 0;
let firstKiss = false;
let firstWound = false;

const bounds = { x: 7.2, y: 4.2 };
const events = [];
const fibers = [];
const particles = [];
const shards = [];

const worldPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(.18, 'rgba(255,255,255,.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const glowTexture = makeGlowTexture();

function createPerson(color, startX, velocityX) {
  const group = new THREE.Group();
  group.position.set(startX, THREE.MathUtils.randFloat(-1.4, 1.4), 0);

  const shellMaterial = new THREE.MeshPhysicalMaterial({
    color,
    transparent: true,
    opacity: .38,
    roughness: .15,
    metalness: .04,
    transmission: .12,
    thickness: .7,
    side: THREE.DoubleSide,
  });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.15, 1.05, 2, 2, 1), shellMaterial);
  shell.rotation.set(.08, .12, 0);
  group.add(shell);

  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(shell.geometry),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: .5 })
  );
  wire.rotation.copy(shell.rotation);
  group.add(wire);

  const core = new THREE.Group();
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xfffbf4, emissive: color, emissiveIntensity: 1.5, roughness: .35, transparent: true });
  const head = new THREE.Mesh(new THREE.SphereGeometry(.22, 18, 12), coreMat);
  head.position.y = .38;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.18, .58, 6, 12), coreMat);
  body.position.y = -.12;
  core.add(head, body);
  group.add(core);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color, transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(3.4, 3.4, 1);
  halo.position.z = -.5;
  group.add(halo);

  scene.add(group);
  return {
    group, shell, shellMaterial, wire, core, coreMat, halo,
    color: new THREE.Color(color),
    velocity: new THREE.Vector2(velocityX, THREE.MathUtils.randFloat(-.55, .55)),
    vitality: .78,
    scale: 1,
    hurt: 0,
    phase: Math.random() * Math.PI * 2,
  };
}

const blue = createPerson(0x6f9dff, -3.15, .72);
const rose = createPerson(0xff739d, 3.15, -.64);

const relationGeometry = new THREE.BufferGeometry();
const relationPositions = new Float32Array(2400 * 3);
relationGeometry.setAttribute('position', new THREE.BufferAttribute(relationPositions, 3));
relationGeometry.setDrawRange(0, 0);
const relationMaterial = new THREE.LineBasicMaterial({ color: 0xd5b7ff, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false });
const relationLines = new THREE.LineSegments(relationGeometry, relationMaterial);
relationLines.position.z = -1.2;
scene.add(relationLines);
let relationCursor = 0;

function addFiber(a, b, strength = 1) {
  const life = 12 + Math.random() * 18;
  fibers.push({
    a: a.clone().add(new THREE.Vector3(THREE.MathUtils.randFloatSpread(.22), THREE.MathUtils.randFloatSpread(.22), -1.2)),
    b: b.clone().add(new THREE.Vector3(THREE.MathUtils.randFloatSpread(.22), THREE.MathUtils.randFloatSpread(.22), -1.2)),
    life, maxLife: life, strength,
  });
  if (fibers.length > 390) fibers.shift();
}

function updateFibers(dt) {
  for (let i = fibers.length - 1; i >= 0; i--) {
    fibers[i].life -= dt;
    if (fibers[i].life <= 0) fibers.splice(i, 1);
  }
  let n = 0;
  for (const f of fibers) {
    const wobble = Math.sin(elapsed * .35 + n) * .035;
    relationPositions[n * 6] = f.a.x + wobble;
    relationPositions[n * 6 + 1] = f.a.y;
    relationPositions[n * 6 + 2] = f.a.z;
    relationPositions[n * 6 + 3] = f.b.x - wobble;
    relationPositions[n * 6 + 4] = f.b.y;
    relationPositions[n * 6 + 5] = f.b.z;
    n++;
  }
  relationGeometry.setDrawRange(0, n * 2);
  relationGeometry.attributes.position.needsUpdate = true;
  relationMaterial.opacity = failed ? Math.min(.85, relationMaterial.opacity + dt * .28) : .12 + Math.min(.28, fibers.length / 900);
}

function burst(position, color, count = 18, force = 1, shardMode = false) {
  for (let i = 0; i < count; i++) {
    const geometry = shardMode ? new THREE.TetrahedronGeometry(THREE.MathUtils.randFloat(.035, .11), 0) : new THREE.SphereGeometry(THREE.MathUtils.randFloat(.018, .052), 6, 4);
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    scene.add(mesh);
    const item = {
      mesh,
      velocity: new THREE.Vector3(THREE.MathUtils.randFloatSpread(force), THREE.MathUtils.randFloatSpread(force), THREE.MathUtils.randFloatSpread(force * .45)),
      life: THREE.MathUtils.randFloat(.7, 1.8),
      maxLife: 1.8,
      spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()),
    };
    (shardMode ? shards : particles).push(item);
  }
}

function updateDebris(list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    p.mesh.position.addScaledVector(p.velocity, dt);
    p.velocity.multiplyScalar(Math.pow(.16, dt));
    p.mesh.rotation.x += p.spin.x * dt * 4;
    p.mesh.rotation.y += p.spin.y * dt * 4;
    p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
    p.mesh.scale.setScalar(Math.max(.01, p.life / p.maxLife));
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
      list.splice(i, 1);
    }
  }
}

function createEvent() {
  const hostile = Math.random() < .22;
  const palette = [0x73e5c1, 0xe7ca70, 0xa889ff, 0x83cfff];
  const color = hostile ? 0x11131b : palette[Math.floor(Math.random() * palette.length)];
  const radius = hostile ? .48 : THREE.MathUtils.randFloat(.28, .48);
  const geometry = hostile ? new THREE.IcosahedronGeometry(radius, 1) : new THREE.SphereGeometry(radius, 18, 12);
  const material = new THREE.MeshPhysicalMaterial({
    color,
    emissive: hostile ? 0x16070d : color,
    emissiveIntensity: hostile ? .3 : 1.4,
    roughness: hostile ? .92 : .18,
    transparent: true,
    opacity: hostile ? .9 : .7,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(THREE.MathUtils.randFloatSpread(bounds.x * 1.8), bounds.y + 1, THREE.MathUtils.randFloat(-1.2, .5));
  scene.add(mesh);
  events.push({ mesh, hostile, radius, velocity: new THREE.Vector2(THREE.MathUtils.randFloatSpread(.25), THREE.MathUtils.randFloat(-.72, -.35)), consumed: false });
}

function consumeEvent(event, byPointer = false) {
  if (event.consumed) return;
  event.consumed = true;
  const color = event.mesh.material.color;
  burst(event.mesh.position, color, event.hostile ? 24 : 12, event.hostile ? 2.2 : 1.2, event.hostile);
  if (byPointer && !event.hostile) {
    rose.vitality -= .055;
    rose.hurt = .7;
    showWhisper('an intervention always lands somewhere');
  }
  scene.remove(event.mesh);
  event.mesh.geometry.dispose();
  event.mesh.material.dispose();
}

function collideEvent(person, event) {
  if (event.consumed) return;
  const distance = person.group.position.distanceTo(event.mesh.position);
  if (distance > person.scale * 1.08 + event.radius) return;
  if (event.hostile) {
    person.vitality -= .16;
    person.hurt = 1;
    burst(person.group.position, person.color, 26, 2.4, true);
    if (!firstWound) {
      firstWound = true;
      showWhisper('damage enters the whole shape');
    }
  } else if (person === blue) {
    person.vitality = Math.min(1, person.vitality + .18);
    person.scale = Math.min(1.24, person.scale + .07);
    burst(person.group.position, event.mesh.material.color, 10, .8);
  } else {
    person.vitality = Math.min(1, person.vitality + .035);
    person.scale = Math.min(1.18, person.scale + .018);
    burst(person.group.position, event.mesh.material.color, 7, .55);
  }
  consumeEvent(event);
}

function showWhisper(text) {
  whisper.textContent = text;
  whisper.classList.add('show');
  whisperTimer = 3.4;
}

function movePerson(person, dt) {
  person.group.position.x += person.velocity.x * dt;
  person.group.position.y += person.velocity.y * dt;
  const half = person.scale * 1.04;
  if (Math.abs(person.group.position.x) > bounds.x - half) {
    person.group.position.x = Math.sign(person.group.position.x) * (bounds.x - half);
    person.velocity.x *= -1;
  }
  if (Math.abs(person.group.position.y) > bounds.y - half) {
    person.group.position.y = Math.sign(person.group.position.y) * (bounds.y - half);
    person.velocity.y *= -1;
  }
}

function updatePerson(person, dt) {
  person.hurt = Math.max(0, person.hurt - dt * 1.4);
  person.vitality = THREE.MathUtils.clamp(person.vitality, 0, 1);
  const targetScale = person.scale * (.66 + person.vitality * .48);
  const pulse = 1 + Math.sin(elapsed * 1.1 + person.phase) * .012;
  person.group.scale.lerp(new THREE.Vector3(targetScale * pulse, targetScale * pulse, targetScale * pulse), dt * 3);
  person.shellMaterial.opacity = .07 + person.vitality * .37;
  person.wire.material.opacity = .12 + person.vitality * .5;
  person.coreMat.opacity = .1 + person.vitality * .9;
  person.coreMat.emissiveIntensity = .5 + person.vitality * 1.8 + person.hurt * 3;
  person.halo.material.opacity = .04 + person.vitality * .2;
  person.core.position.x = Math.sin(elapsed * .7 + person.phase) * (1 - person.vitality) * .24;
  person.core.rotation.z = Math.sin(elapsed * .5 + person.phase) * (1 - person.vitality) * .15;
  person.shell.rotation.y += dt * (.04 + person.hurt * .18);

  if (person.vitality < .42 && Math.random() < dt * (1.4 - person.vitality)) {
    const p = person.group.position.clone().add(new THREE.Vector3(THREE.MathUtils.randFloatSpread(1.1), THREE.MathUtils.randFloatSpread(1.1), 0));
    burst(p, person.color, 1, .32, true);
  }
}

function handlePointer(dt) {
  raycaster.setFromCamera(pointer, camera);
  raycaster.ray.intersectPlane(worldPlane, pointerWorld);
  const blueD = pointerWorld.distanceTo(blue.group.position);
  const roseD = pointerWorld.distanceTo(rose.group.position);
  const overPerson = Math.min(blueD / blue.scale, roseD / rose.scale) < 1.35;
  cursor.classList.toggle('active', overPerson);
  if (overPerson) {
    const delta = rose.group.position.clone().sub(blue.group.position);
    const distance = delta.length();
    if (distance > .1) {
      delta.normalize();
      blue.group.position.addScaledVector(delta, dt * 1.1);
      rose.group.position.addScaledVector(delta, -dt * 1.1);
      blue.velocity.multiplyScalar(Math.pow(.8, dt));
      rose.velocity.multiplyScalar(Math.pow(.8, dt));
      blue.vitality -= dt * .025;
      addFiber(blue.group.position, rose.group.position, .3);
    }
  }
  for (const event of events) {
    if (!event.consumed && pointerWorld.distanceTo(event.mesh.position) < event.radius * 1.35) consumeEvent(event, true);
  }
}

function handleKiss(dt) {
  kissCooldown -= dt;
  const distance = blue.group.position.distanceTo(rose.group.position);
  const edge = blue.group.scale.x * 1.04 + rose.group.scale.x * 1.04;
  const overlap = distance < edge * .53;
  if (distance < edge && !overlap && kissCooldown <= 0) {
    kissCooldown = .32;
    blue.vitality -= .035;
    rose.vitality = Math.min(1, rose.vitality + .085);
    rose.scale = Math.min(1.2, rose.scale + .01);
    const midpoint = blue.group.position.clone().lerp(rose.group.position, .5);
    burst(midpoint, 0xdabaff, 14, .9);
    for (let i = 0; i < 7; i++) addFiber(blue.group.position, rose.group.position, 1);
    if (!firstKiss) {
      firstKiss = true;
      showWhisper('contact is not the same as overlap');
    }
  }
  if (overlap) {
    blue.vitality -= dt * .06;
    rose.vitality -= dt * .025;
    blue.velocity.add(new THREE.Vector2(-.05, .03));
    rose.velocity.add(new THREE.Vector2(.05, -.03));
  }
}

function fail(person) {
  if (failed) return;
  failed = true;
  playing = false;
  document.body.classList.remove('playing');
  cursor.style.opacity = '0';
  burst(person.group.position, person.color, 70, 3.2, true);
  person.shell.visible = false;
  person.wire.visible = false;
  person.core.visible = false;
  person.halo.visible = false;

  const survivor = person === blue ? rose : blue;
  survivor.velocity.multiplyScalar(.05);
  for (let i = 0; i < 90; i++) {
    const a = person.group.position.clone().add(new THREE.Vector3(THREE.MathUtils.randFloatSpread(2.2), THREE.MathUtils.randFloatSpread(2.2), -1.2));
    const b = survivor.group.position.clone().add(new THREE.Vector3(THREE.MathUtils.randFloatSpread(2.2), THREE.MathUtils.randFloatSpread(2.2), -1.2));
    addFiber(a, b, 2);
  }
  setTimeout(() => {
    revelation.textContent = elapsed > 55
      ? 'A third life had been growing between them.'
      : 'You kept looking at two lives. Something between them was alive.';
    ending.classList.add('visible');
  }, 2600);
}

function clearWorld() {
  for (const e of events) {
    scene.remove(e.mesh);
    e.mesh.geometry.dispose();
    e.mesh.material.dispose();
  }
  events.length = 0;
  fibers.length = 0;
  for (const list of [particles, shards]) {
    for (const p of list) {
      scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
    list.length = 0;
  }
}

function reset() {
  clearWorld();
  failed = false;
  elapsed = 0;
  spawnClock = 0;
  kissCooldown = 0;
  firstKiss = false;
  firstWound = false;
  relationMaterial.opacity = .16;
  Object.assign(blue, { vitality: .78, scale: 1, hurt: 0 });
  Object.assign(rose, { vitality: .78, scale: 1, hurt: 0 });
  blue.group.position.set(-3.15, -.5, 0);
  rose.group.position.set(3.15, .7, 0);
  blue.velocity.set(.72, .26);
  rose.velocity.set(-.64, -.18);
  for (const p of [blue, rose]) {
    p.group.visible = true;
    p.shell.visible = p.wire.visible = p.core.visible = p.halo.visible = true;
  }
  ending.classList.remove('visible');
  hud.classList.add('visible');
  document.body.classList.add('playing');
  playing = true;
  lastTime = performance.now();
  for (let i = 0; i < 5; i++) createEvent();
}

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min((now - lastTime) / 1000, .034);
  lastTime = now;

  if (playing) {
    elapsed += dt;
    spawnClock -= dt;
    rose.vitality -= dt * .0115;
    blue.vitality -= dt * .0018;
    if (spawnClock <= 0) {
      spawnClock = THREE.MathUtils.randFloat(1.3, 2.3);
      createEvent();
    }

    handlePointer(dt);
    movePerson(blue, dt);
    movePerson(rose, dt);
    handleKiss(dt);
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (e.consumed) { events.splice(i, 1); continue; }
      e.mesh.position.x += e.velocity.x * dt;
      e.mesh.position.y += e.velocity.y * dt;
      e.mesh.rotation.x += dt * .3;
      e.mesh.rotation.y += dt * .5;
      collideEvent(blue, e);
      collideEvent(rose, e);
      if (e.mesh.position.y < -bounds.y - 1.5) {
        scene.remove(e.mesh);
        e.mesh.geometry.dispose();
        e.mesh.material.dispose();
        events.splice(i, 1);
      }
    }

    updatePerson(blue, dt);
    updatePerson(rose, dt);
    if (blue.vitality <= .008) fail(blue);
    if (rose.vitality <= .008) fail(rose);

    const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
    const s = Math.floor(elapsed % 60).toString().padStart(2, '0');
    timeValue.textContent = `${m}:${s}`;
  } else if (!failed) {
    blue.group.rotation.z = Math.sin(now * .00025) * .04;
    rose.group.rotation.z = -Math.sin(now * .00023) * .04;
  }

  if (whisperTimer > 0) {
    whisperTimer -= dt;
    if (whisperTimer <= 0) whisper.classList.remove('show');
  }

  updateFibers(dt);
  updateDebris(particles, dt);
  updateDebris(shards, dt);

  camera.position.x += ((pointer.x || 0) * .42 - camera.position.x) * dt * .5;
  camera.position.y += ((pointer.y || 0) * .22 + .5 - camera.position.y) * dt * .5;
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
}

function updatePointer(clientX, clientY) {
  pointer.x = (clientX / innerWidth) * 2 - 1;
  pointer.y = -(clientY / innerHeight) * 2 + 1;
  cursor.style.left = `${clientX}px`;
  cursor.style.top = `${clientY}px`;
}

addEventListener('pointermove', e => updatePointer(e.clientX, e.clientY), { passive: true });
addEventListener('pointerdown', e => updatePointer(e.clientX, e.clientY), { passive: true });
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
});

beginButton.addEventListener('click', () => {
  intro.classList.remove('visible');
  setTimeout(reset, 650);
});
againButton.addEventListener('click', reset);

requestAnimationFrame(tick);
