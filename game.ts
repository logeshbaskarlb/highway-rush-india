import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const canvas = $('canvas') as HTMLCanvasElement;
if (!canvas.getContext('webgl2', { alpha: true, antialias: true })) {
  $('#info').textContent = 'Enable WebGL 2 in a modern browser to ride.';
  $('#go').hidden = true;
  throw Error('WebGL 2 required');
}
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(57, 1, 0.1, 230);
scene.fog = new T.Fog(0xffd5b3, 45, 168);
const ambient = new T.HemisphereLight(0xfff6ed, 0xb8a0bd, 1.75);
scene.add(ambient);
const sun = new T.DirectionalLight(0xffe4bc, 2.1);
sun.position.set(6, 8, 3);
scene.add(sun);
window.onresize = () => {
  dirty = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio, [1.25, 0.85, 2][quality]));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};

// Simulation uses metres, seconds and km/h on the speedometer.
const fleet = [
  { kind: 'auto', width: 1.46, length: 2.7 },
  { kind: 'bus', width: 2.45, length: 10 },
  { kind: 'truck', width: 2.5, length: 7.6 },
  { kind: 'bike', width: 0.76, length: 2 },
  { kind: 'car', width: 1.8, length: 4.2 },
];
let mode = 'ready',
  x = 0,
  d = 0,
  v = 0,
  n = 100,
  coins = 0,
  best = 0,
  lean = 0,
  boost = false;
let lateral = 0,
  pitch = 0,
  last = 0,
  keys: Record<string, boolean> = {};
const traffic = Array.from({ length: 12 }, (_, i) => ({
  ...fleet[i % 5],
  z: 0,
  lane: 0,
  passed: false,
  decided: false,
  dest: 0,
  speed: [36, 42, 38, 51, 48][i % 5],
}));
try {
  best = Number(localStorage.ecrBest) || 0;
} catch {}
const select = (id: string) => $(id) as HTMLSelectElement;
let race = 0,
  route = 0,
  weather = 0,
  quality = 0,
  stage = 0,
  muted = false;
let elapsed = 0,
  lift = 0,
  lead = 35,
  dirty = true;
const routes = [
  'Chennai ECR',
  'Bengaluru',
  'Ooty hills',
  'Kerala coast',
  'NH 44',
];
const distances = [500, 750, 1000, 1250, 1500];
function save() {
  try {
    localStorage.rush = JSON.stringify({
      stage,
      route,
      race,
      weather,
      quality,
      muted,
    });
  } catch {}
}
function restore() {
  try {
    const prefs = JSON.parse(localStorage.rush || '{}');
    const option = (key: string, max = 4) =>
      Number.isInteger(prefs[key]) && prefs[key] >= 0 && prefs[key] <= max
        ? prefs[key]
        : 0;
    stage = option('stage', 5);
    muted = !!prefs.muted;
    for (const id of ['race', 'route', 'weather', 'quality'])
      select('#' + id).selectedIndex = option(id, id === 'quality' ? 2 : 4);
  } catch {}
}
function configure() {
  race = select('#race').selectedIndex;
  route = select('#route').selectedIndex;
  weather = select('#weather').selectedIndex;
  quality = select('#quality').selectedIndex;
  select('#route').disabled = race === 3;
  if (race === 3) {
    route = stage % 5;
    select('#route').selectedIndex = route;
  }
  $('#info').textContent = [
    'Close passes earn 5 coins. Beat ' + best + ' m.',
    'Cover 1,500 m in 60 seconds.',
    'Escape over 2 km. Keep your lead above zero.',
    (stage === 5 ? 'Tour complete! Replay' : 'Stage ' + (stage + 1) + '/5') +
      ' · ' +
      routes[route] +
      ' · ' +
      distances[route] +
      ' m',
    'No traffic or timer. Hold W to wheelie above 55 km/h.',
  ][race];
  $('#sound').textContent = muted ? 'Sound off' : 'Sound on';
  applyScene();
  save();
}
let audio: AudioContext,
  engine: OscillatorNode,
  siren: OscillatorNode,
  volume: GainNode,
  alarm: GainNode;
function soundStart() {
  if (muted || !window.AudioContext) return;
  try {
    if (!audio) {
      audio = new AudioContext();
      volume = audio.createGain();
      volume.gain.value = 0;
      alarm = audio.createGain();
      alarm.gain.value = 0;
      const filter = audio.createBiquadFilter();
      filter.frequency.value = 450;
      engine = audio.createOscillator();
      engine.type = 'sawtooth';
      engine.connect(filter).connect(volume).connect(audio.destination);
      engine.start();
      siren = audio.createOscillator();
      siren.connect(alarm).connect(audio.destination);
      siren.start();
    }
    void audio.resume();
  } catch {}
}
function soundUpdate() {
  if (!engine) return;
  const active = !muted && mode === 'ride',
    t = audio.currentTime;
  engine.frequency.setTargetAtTime(
    42 + v * 0.44 + (v % 42) * 1.2 + (boost ? 38 : 0),
    t,
    0.045,
  );
  volume.gain.setTargetAtTime(active ? (boost ? 0.17 : 0.105) : 0, t, 0.04);
  siren.frequency.setTargetAtTime(730 + 210 * Math.sin(elapsed * 7), t, 0.03);
  alarm.gain.setTargetAtTime(active && race === 2 ? 0.035 : 0, t, 0.04);
}
function effect(hz: number) {
  if (!audio || muted) return;
  const osc = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  osc.type = hz < 200 ? 'sawtooth' : 'sine';
  osc.frequency.value = hz;
  osc.frequency.exponentialRampToValueAtTime(hz * 0.38, t + 0.24);
  g.gain.value = 0.13;
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  osc.connect(g).connect(audio.destination);
  osc.start();
  osc.stop(t + 0.25);
}
function display() {
  const ride = mode === 'ride';
  $('section').hidden = ride;
  $('header').hidden = $('footer').hidden = !ride;
  $('#options').hidden = mode !== 'ready';
  $('#back').hidden = mode === 'ready';
  dirty = true;
  soundUpdate();
}
function reset() {
  x = d = v = coins = lean = lateral = pitch = elapsed = lift = 0;
  lead = 35;
  n = 100;
  boost = false;
  keys = {};
  traffic.forEach((car, i) => {
    car.z = [16, 33, 50, 67][i] ?? i * 22;
    car.dest = car.lane = [-1, 1, 0, -1, 1, 0][i % 6];
    car.passed = false;
    car.decided = false;
  });
}
function finish(reason: string, won = false) {
  mode = 'over';
  keys = {};
  if (race === 0) {
    best = Math.max(best, Math.floor(d));
    try {
      localStorage.ecrBest = best;
    } catch {}
  }
  if (race === 3 && won) {
    stage = route + 1;
    save();
  }
  $('#info').textContent =
    reason +
    ' · ' +
    Math.floor(d) +
    ' m · ' +
    coins +
    ' coins' +
    (race === 0 ? ' · Best ' + best + ' m' : '');
  $('#go').textContent =
    race === 3 && won
      ? stage === 5
        ? 'REPLAY TOUR'
        : 'NEXT STAGE'
      : 'RIDE AGAIN';
  effect(won ? 920 : 120);
  display();
}
function toggle() {
  if (mode === 'ride') {
    mode = 'paused';
    keys = {};
    $('#info').textContent = Math.floor(d) + ' m · Ride paused';
    $('#go').textContent = 'RESUME ➜';
  } else {
    if (mode !== 'paused') {
      if (race === 3) {
        route = stage % 5;
        applyScene();
      }
      reset();
    }
    mode = 'ride';
    last = performance.now();
    soundStart();
  }
  display();
}
$('#back').onclick = () => {
  mode = 'ready';
  reset();
  configure();
  $('#go').textContent = 'START RIDE ➜';
  display();
};
$('#sound').onclick = () => {
  muted = !muted;
  save();
  $('#sound').textContent = muted ? 'Sound off' : 'Sound on';
  soundUpdate();
};
for (const id of ['#race', '#route', '#weather', '#quality'])
  select(id).onchange = configure;
$('#go').onclick = $('#pause').onclick = toggle;
window.onkeydown = (e) => {
  if (
    (e.target instanceof HTMLSelectElement && mode !== 'ride') ||
    ![
      'KeyW',
      'ArrowLeft',
      'ArrowRight',
      'ArrowDown',
      'Space',
      'Enter',
      'KeyP',
      'Escape',
    ].includes(e.code)
  )
    return;
  e.preventDefault();
  if (!e.repeat && ['Enter', 'KeyP', 'Escape'].includes(e.code)) toggle();
  else keys[e.code] = true;
};
window.onkeyup = (e) => (keys[e.code] = false);
document.onvisibilitychange = () => {
  if (document.hidden && mode === 'ride') toggle();
};
window.onblur = () => {
  keys = {};
  if (mode === 'ride') toggle();
};
for (const b of document.querySelectorAll<HTMLButtonElement>('footer button')) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    keys[b.dataset.k] = true;
  };
  b.onlostpointercapture = () => (keys[b.dataset.k] = false);
  b.oncontextmenu = (e) => e.preventDefault();
}
function tick(dt: number) {
  const steer = +!!keys.ArrowRight - +!!keys.ArrowLeft;
  const brake = !!keys.ArrowDown;
  boost = !!keys.Space && n > 0 && !brake;
  n = T.MathUtils.clamp(n + dt * (boost ? -32 : keys.Space ? 0 : 7), 0, 100);
  const target = brake ? 54 : boost ? 205 : Math.min(160, 108 + d / 45);
  const acceleration = T.MathUtils.clamp(
    (target - v) * 0.65,
    brake ? (weather === 3 ? -24 : -34) : -13,
    boost ? 35 : 23,
  );
  v += dt * acceleration;
  pitch += (-acceleration * 0.0015 - pitch) * dt * 7;
  const grip = Math.min(1, v / 38);
  lateral += T.MathUtils.clamp(
    steer * 6.6 * grip * (1 - lift * 0.65) * (weather === 3 ? 0.83 : 1) -
      lateral,
    -19 * dt,
    19 * dt,
  );
  x = T.MathUtils.clamp(x + lateral * dt, -4.85, 4.85);
  if (Math.abs(x) >= 4.85) lateral = 0;
  lean += (-lateral * 0.075 - lean) * dt * 9;
  d += (v * dt) / 3.6;
  elapsed += dt;
  const wheelie = keys.KeyW && !brake && v > 55;
  lift += ((wheelie ? 0.53 : 0) - lift) * dt * 6;
  if (race === 1) {
    if (d >= 1500)
      return finish('Time attack won · ' + elapsed.toFixed(1) + ' s', true);
    if (elapsed >= 60) return finish('Time up');
  }
  if (race === 2) {
    lead = T.MathUtils.clamp(
      lead + (dt * (v - Math.min(166, elapsed * 17, 114 + d * 0.026))) / 3.6,
      0,
      75,
    );
    if (lead <= 0) return finish('Caught by patrol');
    if (d >= 2000) return finish('Patrol escaped', true);
  }
  if (race === 3 && d >= distances[route])
    return finish(route === 4 ? 'Tour complete' : 'Stage clear', true);
  if (race !== 4)
    for (const car of traffic) {
      // Reserve adjacent lanes only at a distance, leaving a clear path past nearby traffic.
      const ahead = traffic.find(
        (other) =>
          other !== car &&
          other.z > car.z &&
          other.z - car.z < 17 &&
          (Math.abs(other.lane - car.lane) < 0.9 || other.dest === car.dest),
      );
      if (!car.decided && car.z < 100 && car.z > 68) {
        car.decided = true;
        const next = car.lane === 0 ? (Math.random() < 0.5 ? -1 : 1) : 0;
        if (
          (ahead || Math.random() < 0.35) &&
          !traffic.some(
            (other) =>
              other !== car &&
              Math.abs(other.z - car.z) < 23 &&
              (other.dest === next || Math.abs(other.lane - next) < 0.95),
          )
        )
          car.dest = next;
      }
      car.lane += T.MathUtils.clamp(car.dest - car.lane, -0.64 * dt, 0.64 * dt);
      const speed = ahead
        ? Math.min(
            car.speed,
            ahead.speed,
            Math.max(0, (ahead.z - car.z - 10) * 6),
          )
        : car.speed;
      car.z -= ((v - speed) * dt) / 3.6;
      const clearance = Math.abs(car.lane * 3.6 - x) - car.width / 2 - 0.38;
      const reach = car.length / 2 + 1;
      if (Math.abs(car.z) < reach && clearance < 0) return finish('Collision');
      if (car.z < -reach && !car.passed) {
        coins += clearance < 0.85 ? 5 : 1;
        car.passed = true;
        if (clearance < 0.85) effect(1200);
      }
      if (car.z < -14) {
        car.z = Math.max(205, ...traffic.map((o) => o.z)) + 22;
        car.dest = car.lane = Math.floor(Math.random() * 3) - 1;
        car.decided = car.passed = false;
      }
    }
}
function hud() {
  $('#stats').textContent = Math.round(v) + ' km/h · ' + Math.floor(d) + ' m';
  $('#points').textContent = '● ' + coins + '  ⚡ ' + Math.floor(n) + '%';
  $('#goal').textContent = [
    routes[route] + ' · Best ' + best + ' m',
    Math.ceil(60 - elapsed) + ' s · ' + Math.ceil(1500 - d) + ' m left',
    'Patrol ' +
      Math.round(lead) +
      ' m behind · ' +
      Math.ceil(2000 - d) +
      ' m left',
    routes[route] + ' · ' + Math.ceil(distances[route] - d) + ' m left',
    routes[route] + ' · Free ride',
  ][race];
}
// Bake each rigid model into one vertex-coloured mesh.
const material = new T.MeshLambertMaterial({
  vertexColors: true,
  flatShading: true,
});
const dark = 0x172137,
  glass = 0x25465c,
  yellow = 0xffbb15,
  white = 0xfff1d7,
  red = 0xf52f29;
const sides = [-1, 1];
function model(build: (...args: any[]) => void) {
  const parts: T.BufferGeometry[] = [];
  function bake(
    g: T.BufferGeometry,
    color: number,
    a: number,
    b: number,
    z: number,
  ) {
    const rgb = new T.Color(color),
      colors = [];
    for (let i = 0; i < g.attributes.position.count; i++)
      colors.push(rgb.r, rgb.g, rgb.b);
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    parts.push(g.translate(a, b, z));
  }
  function box(
    color: number,
    a: number,
    b: number,
    z: number,
    w: number,
    h: number,
    l: number,
    rz = 0,
    rx = 0,
  ) {
    bake(new T.BoxGeometry(w, h, l).rotateZ(rz).rotateX(rx), color, a, b, z);
  }
  function wheel(a: number, z: number, r: number, thick: number) {
    for (const [radius, width, color] of [
      [r, thick, 0x101423],
      [r * 0.56, thick + 0.025, 0x94a3ad],
    ])
      bake(
        new T.CylinderGeometry(radius, radius, width, 12).rotateZ(Math.PI / 2),
        color,
        a,
        r,
        z,
      );
  }
  build(box, wheel, bake);
  return new T.Mesh(mergeGeometries(parts), material);
}
function vehicle(kind: string, paint = 0xf13522) {
  return model((box, wheel, bake) => {
    if (kind === 'bike') {
      for (const z of [-0.7, 0.7]) wheel(0, z, 0.31, 0.22);
      box(dark, 0, 0.48, 0, 0.38, 0.38, 1.22);
      box(paint, 0, 0.74, 0, 0.49, 0.36, 1.39, 0, -0.1);
      box(dark, 0, 0.93, 0.1, 0.46, 0.12, 0.66);
      box(red, 0, 0.84, 0.72, 0.39, 0.1, 0.05);
      box(white, 0, 0.68, 0.73, 0.25, 0.11, 0.03);
      box(dark, 0, 1.03, -0.53, 0.87, 0.065, 0.09);
      for (const s of sides) {
        box(dark, s * 0.24, 0.64, -0.04, 0.16, 0.66, 0.25, 0, -0.22);
        box(0x8091a4, s * 0.25, 0.39, 0.39, 0.13, 0.15, 0.72);
        box(paint, s * 0.29, 1.18, -0.27, 0.16, 0.17, 0.62, s * 0.18, -0.58);
        box(dark, s * 0.4, 1.15, -0.54, 0.15, 0.12, 0.08);
      }
      box(dark, 0, 1.22, -0.04, 0.52, 0.62, 0.37, 0, -0.35);
      box(paint, 0, 1.36, 0.11, 0.51, 0.16, 0.09, 0, -0.35);
      box(white, 0, 1.3, 0.16, 0.22, 0.04, 0.04);
      bake(new T.SphereGeometry(0.23, 12, 8), yellow, 0, 1.68, -0.22);
      box(dark, 0, 1.69, -0.22, 0.082, 0.42, 0.43, 0, -0.28);
      return;
    }
    const { width: w, length: l } = fleet.find((f) => f.kind === kind)!;
    const auto = kind === 'auto',
      bus = kind === 'bus',
      truck = kind === 'truck';
    const h = bus ? 3.2 : truck ? 3.45 : auto ? 1.87 : 1.48;
    const r = bus || truck ? 0.44 : 0.27;
    for (const s of sides) {
      wheel(s * (w / 2 - 0.14), l * 0.32, r, 0.27);
      if (!auto) wheel(s * (w / 2 - 0.14), -l * 0.32, r, 0.27);
    }
    if (auto) wheel(0, -0.98, r, 0.23);
    box(dark, 0, r + 0.14, 0, w * 0.96, 0.22, l);
    if (truck) {
      box(0x17a699, 0, 1.55, -2.74, w, 2.24, 2);
      box(glass, 0, 2, -2.76, w + 0.02, 0.68, 1.68);
      box(0xb9552d, 0, 2, 0.98, w, 2.86, 5.55);
      for (let i = -5; i <= 5; i++)
        box(0xe2823c, i * 0.21, 2, 3.77, 0.074, 2.6, 0.06);
      for (const y of [1, 2.95]) box(yellow, 0, y, 3.81, w, 0.11, 0.04);
    } else {
      const body = auto ? yellow : bus ? 0xb82c38 : 0x14adbc;
      const roof = auto ? dark : bus ? white : body;
      box(body, 0, (r + h * 0.6) / 2, 0, w, h * 0.6 - r, l);
      box(roof, 0, h * 0.78, 0, w * 0.95, h * 0.44, bus || auto ? l : l * 0.65);
      box(
        glass,
        0,
        h * 0.79,
        0,
        w * 0.965,
        h * 0.27,
        bus || auto ? l + 0.02 : l * 0.66,
      );
      if (auto) box(dark, 0, 1.46, 1.37, 1.42, 0.78, 0.04);
      if (auto) box(glass, 0, 1.51, 1.4, 0.9, 0.33, 0.04);
      if (bus) {
        for (let i = -4; i <= 4; i++) box(white, 0, 2.53, i, w, 0.94, 0.09);
        box(white, 0, 1.5, 0, w + 0.02, 0.23, l + 0.02);
        box(dark, 0, 2.92, 5.04, 1.7, 0.35, 0.05);
      }
    }
    for (const s of sides)
      box(red, s * w * 0.39, r + 0.4, l / 2 + 0.03, 0.18, 0.22, 0.07);
    box(yellow, 0, r + 0.29, l / 2 + 0.06, 0.47, 0.13, 0.04);
  });
}
function label(text: string, width: number) {
  const board = document.createElement('canvas');
  board.width = 512;
  board.height = 96;
  const ctx = board.getContext('2d')!;
  ctx.fillStyle = '#133c40';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#fff2b3';
  ctx.font = 'bold 61px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(text, 256, 70, 488);
  const map = new T.CanvasTexture(board);
  map.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(
    new T.PlaneGeometry(width, (width * 96) / 512),
    new T.MeshBasicMaterial({ map }),
  );
}
const rider = vehicle('bike');
scene.add(rider);
const cars = traffic.map(({ kind }) => {
  const car = vehicle(kind, 0x2385ce);
  if (kind === 'bus' || kind === 'truck') {
    const bus = kind === 'bus',
      sign = label(bus ? '21G  CHENNAI' : 'SOUND HORN', bus ? 1.66 : 2.18);
    sign.position.set(0, bus ? 2.92 : 1.86, bus ? 5.08 : 3.84);
    car.add(sign);
  }
  scene.add(car);
  return car;
});
const shadow = new T.Mesh(
  new T.CircleGeometry(1, 16),
  new T.MeshBasicMaterial({
    color: 0x141329,
    transparent: true,
    opacity: 0.45,
  }),
);
shadow.rotation.x = -Math.PI / 2;
const shadows = [rider, ...cars].map(() => {
  const s = shadow.clone();
  scene.add(s);
  return s;
});
const road = model((box) => {
  box(0x41455a, 0, -0.11, -92, 11.4, 0.22, 214);
  box(0xe7a661, 0, -0.18, -92, 28, 0.2, 214);
  box(0x229dad, 88, -0.35, -92, 150, 0.3, 214);
  for (const s of sides) box(white, s * 5.42, 0.009, -92, 0.11, 0.015, 214);
});
scene.add(road);
const segment = model((box) => {
  for (const s of sides) {
    for (let j = 0; j < 24; j += 8)
      box(white, s * 1.8, 0.012, j, 0.12, 0.018, 3);
    for (let j = 0; j < 24; j += 2)
      box(j % 4 ? white : dark, s * 5.76, 0.16, j, 0.36, 0.4, 2);
    box(0x724332, s * 8, 2.6, 0, 0.35, 5.6, 0.36, s * 0.09);
    for (let j = 0; j < 7; j++) {
      const a = (j * Math.PI * 2) / 7;
      box(
        j % 2 ? 0x17634e : 0x278459,
        s * 7.76 + Math.cos(a) * 1.1,
        5.45 + Math.sin(a) * 0.48,
        Math.sin(a) * 1.24,
        2.9,
        0.28,
        0.83,
        Math.cos(a) * 0.52,
      );
    }
  }
  for (let j = 0; j < 3; j++) {
    const height = [5, 10, 7][j];
    box(
      [0xd27a64, 0x97729a, 0xf9bf79][j],
      -16,
      height / 2,
      j * 8,
      7,
      height,
      7,
    );
    for (let y = 2; y < height; y += 2)
      for (let k = -1; k <= 1; k++)
        box(glass, -12.46, y, j * 8 + k * 2, 0.1, 1, 1.1);
  }
  for (let j = 0; j < 10; j++)
    box(0x8fdfdb, 16 + j * 2, 0.01, j * 2, 2, 0.03, 0.1);
});
const sections = Array.from({ length: 9 }, (_, i) => {
  const piece = segment.clone();
  scene.add(piece);
  return piece;
});
const landscapes = routes.map((name, i) => {
  const group = new T.Group();
  const mesh = model((box) => {
    if (i === 0) box(0xffefd1, -9, 0.55, 6, 0.6, 1.1, 0.6);
    if (i !== 0 && i !== 3) box(0x517949, 35, -0.08, 12, 56, 0.12, 24);
    if (i === 1) {
      for (let j = 0; j < 3; j++) {
        const height = [19, 12, 24][j];
        box(0x566783, 13, height / 2, j * 8, 7, height, 7);
        for (let k = 2; k < height; k += 2)
          box(0xffdc8a, 9.46, k, j * 8, 0.1, 0.65, 6);
      }
      box(0xaba69d, 7, 3, 10, 0.6, 6, 0.6);
      box(0xccc2b1, 7, 6, 12, 2, 0.45, 24);
    }
    if (i === 2)
      for (const s of sides) {
        box(0x486653, s * 26, 1, 12, 21, 22, 24, 0.64 * s);
        for (let k = 0; k < 4; k++)
          for (let y = 0; y < 3; y++)
            box(
              0x184c38,
              s * 10,
              1 + y * 1.6,
              k * 6,
              3 - y * 0.8,
              2,
              3 - y * 0.8,
            );
      }
    if (i === 3) {
      box(0xffede0, 19, 0.66, 8, 2, 1.1, 7);
      box(0xb86a30, 19, 1.64, 8, 2.6, 0.6, 6);
      box(0x418158, -13, 1, 10, 5, 3, 24);
    }
    if (i === 4) {
      box(0xf8db81, 12, 1.4, 8, 4, 2.8, 6);
      box(0xe95931, 12, 2.94, 8, 5, 0.35, 7);
      box(dark, 8, 3, 16, 0.12, 6, 0.12);
      box(white, 7.2, 6, 16, 1.8, 0.16, 0.3);
    }
  });
  group.add(mesh);
  const sign = label(name + ' ↑', 4.6);
  sign.position.set(-8.5, 2.4, 10);
  group.add(sign);
  group.add(model((box) => box(dark, -8.5, 1.2, 9.94, 0.14, 2.4, 0.14)));
  return group;
});
const districts = sections.map(() => {
  const g = new T.Group();
  scene.add(g);
  return g;
});
const drops = new Float32Array(450 * 6);
for (let i = 0; i < drops.length; i += 6) {
  drops[i] = drops[i + 3] = Math.random() * 22 - 11;
  drops[i + 1] = Math.random() * 12;
  drops[i + 4] = drops[i + 1] + 0.48;
  drops[i + 2] = Math.random() * -30 + 5;
  drops[i + 5] = drops[i + 2] - 0.36;
}
const rainGeo = new T.BufferGeometry();
rainGeo.setAttribute('position', new T.BufferAttribute(drops, 3));
const rain = new T.LineSegments(
  rainGeo,
  new T.LineBasicMaterial({
    color: 0xc7eaff,
    transparent: true,
    opacity: 0.58,
  }),
);
rain.frustumCulled = false;
scene.add(rain);
const police = vehicle('car');
const beacon = new T.Mesh(
  new T.BoxGeometry(1.3, 0.21, 0.43),
  new T.MeshBasicMaterial(),
);
beacon.position.y = 1.6;
police.add(beacon);
scene.add(police);
const headlight = new T.SpotLight(0xffefca, 340, 36, 0.47, 0.68, 1.3);
scene.add(headlight, headlight.target);
function applyScene() {
  const night = weather === 2;
  canvas.style.background = [
    '',
    'linear-gradient(#368acd,#c2ecff 43%)',
    'linear-gradient(#04091b,#1d3258 45%)',
    'linear-gradient(#435269,#8eabbc 46%)',
    'linear-gradient(#a0b2bf,#d3dcda 43%)',
  ][weather];
  scene.fog = new T.Fog(
    [0xffd5b3, 0xc2ecff, 0x1d3258, 0x8eabbc, 0xd3dcda][weather],
    weather === 4 ? 6 : 36,
    [168, 168, 105, 105, 67][weather],
  );
  sun.intensity = [2.1, 2.6, 0.12, 0.65, 1][weather];
  ambient.intensity = night ? 0.62 : 1.75;
  rain.visible = weather === 3;
  headlight.visible = night;
  districts.forEach((g) => {
    g.clear();
    g.add(landscapes[route].clone());
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, [1.25, 0.85, 2][quality]));
  dirty = true;
}
restore();
reset();
configure();
display();
window.dispatchEvent(new Event('resize'));
function draw() {
  headlight.position.set(x, 1.15, -1);
  headlight.target.position.set(x, 0, -12);
  rain.position.y = -((elapsed * 12) % 6);
  police.visible = race === 2 && lead < 23;
  police.position.set(x * 0.6, 0, 2.25 + lead * 0.11);
  beacon.material.color.set(Math.floor(elapsed * 8) % 2 ? 0xff1427 : 0x087cff);
  if (mode === 'ride') {
    hud();
    soundUpdate();
  }

  const portrait = camera.aspect < 0.85;
  const chase = race === 2 ? Math.max(0, 1 - lead / 32) : 0;
  camera.position.set(
    x * 0.78,
    (portrait ? 3.55 : 2.95) + chase * 2,
    (portrait ? 7.6 : 5.35) + chase * 6,
  );
  camera.lookAt(x * 0.82, 1, -11);
  camera.fov = boost ? 64 : 57;
  camera.updateProjectionMatrix();
  rider.position.set(x, 0.7 * Math.sin(lift), 0);
  rider.rotation.set(
    pitch + lift,
    -Math.atan2(lateral, Math.max(12, v / 3.6)),
    lean,
    'YXZ',
  );
  shadows[0].position.set(x, 0.033, 0);
  shadows[0].scale.set(0.58, 1.28, 1);
  sections.forEach((piece, i) => {
    const z = ((d + 24 * i) % 216) - 200;
    piece.position.z = districts[i].position.z = z;
    piece.visible = districts[i].visible =
      z < 12 && z > -(quality === 1 ? 130 : 200);
  });
  traffic.forEach(({ z, lane, width, length }, i) => {
    const car = cars[i],
      s = shadows[i + 1];
    car.visible = s.visible = race !== 4 && z < 165 && z > -length / 2 - 1.5;
    car.position.set(lane * 3.6, 0, -z);
    car.rotation.y = (lane - traffic[i].dest) * 0.15;
    s.position.set(car.position.x, 0.032, -z);
    s.scale.set(width * 0.66, length * 0.66, 1);
  });
  renderer.render(scene, camera);
}
function frame(now: number) {
  if (quality === 1 && now - last < 32) {
    requestAnimationFrame(frame);
    return;
  }
  let dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1);
  last = now;
  while (mode === 'ride' && dt > 0) {
    const step = Math.min(dt, 1 / 90);
    tick(step);
    dt -= step;
  }
  if (dirty || mode === 'ride') {
    draw();
    dirty = false;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
