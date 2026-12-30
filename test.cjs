const assert = require('node:assert/strict');
const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
assert(!/<script[^>]+src=/i.test(html));
assert.equal(html.match(/<\/script>/gi).length, 1);
const elements = {},
  noop = () => {};
const document = {
  querySelector: (k) =>
    (elements[k] ??= {
      selectedIndex: 0,
      style: {},
      getContext: () => ({ fillText: noop, fillRect: noop }),
    }),
  querySelectorAll: () => [],
  createElement: () => ({
    getContext: () => ({ fillText: noop, fillRect: noop }),
  }),
};
const window = {
  dispatchEvent() {
    this.onresize();
  },
};
class Renderer {
  setPixelRatio() {}
  setSize() {}
  render(scene, camera) {
    scene.updateMatrixWorld();
    assert(scene.children.length > 20);
    scene.traverse((o) => {
      if (!o.geometry) return;
      assert(o.matrixWorld.elements.every(Number.isFinite));
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      assert(o.geometry.boundingSphere.radius > 0);
    });
  }
}
const tests = `
for(const width of [360,1366]){
 innerWidth=width;window.onresize();draw();toggle()
 for(let i=0;i<1000&&mode==='ride';i++)tick(1/90)
 assert.equal(mode,'over');assert(best>0)
 toggle();assert.equal(d,0)
 keys.ArrowRight=true;keys.Space=true
 for(let i=0;i<180;i++)tick(1/90)
 assert(x>3&&n<100&&lean<0&&v>40)
 const boosted=v;keys={ArrowDown:true}
 for(let i=0;i<15;i++)tick(1/90)
 assert(v<boosted)
 toggle();const before=d;frame(last+16);assert.equal(d,before);toggle()
 for(let i=0;i<5;i++){
  reset();mode='ride';v=100
  const car=traffic[i];x=car.lane*3.6
  car.z=car.length/2+.98;tick(.01);assert.equal(mode,'over',car.kind)
  reset();mode='ride';v=100
  x=car.lane*3.6+(car.lane>0?-1:1)*(car.width/2+.58)
  car.z=-car.length/2-.98;tick(.01);tick(.01)
  assert.equal(coins,5);assert.equal(mode,'ride')
  car.z=-14;tick(.01);assert(car.z>200&&!car.passed)
 }
 mode='ready';reset()
}
for(let i=0;i<5;i++){
 select('#route').selectedIndex=i;select('#weather').selectedIndex=i
 configure();draw()
 assert.equal(rain.visible,i===3);assert.equal(headlight.visible,i===2)
 assert.equal(route,i)
}
function startRun(index){
 mode='ready';select('#race').selectedIndex=index;configure();toggle()
 assert.equal(mode,'ride')
}
startRun(4);keys.KeyW=true
for(let i=0;i<900;i++)tick(1/90)
assert(lift>.4&&d>100);draw();assert(cars.every(car=>!car.visible))
startRun(1);elapsed=59.999;tick(.01);assert.equal(mode,'over')
assert($('#info').textContent.includes('Time up'))
startRun(1);d=1500;tick(.01);assert($('#info').textContent.includes('won'))
startRun(2);lead=.01;elapsed=10;tick(.01);assert($('#info').textContent.includes('Caught'))
startRun(2);d=2000;tick(.01);assert($('#info').textContent.includes('escaped'))
for(let i=0;i<5;i++){
 startRun(3);assert.equal(route,i);d=distances[i];tick(.01)
 assert.equal(mode,'over');assert.equal(stage,i+1);assert.equal(JSON.parse(localStorage.rush).stage,stage)
}
startRun(0);traffic[0].z=90;traffic[0].dest=0;traffic[0].decided=true
tick(.01);assert(traffic[0].lane>-1&&traffic[0].lane<0)
window.onblur();assert.equal(mode,'paused')
`;
const source = fs
  .readFileSync('game.ts', 'utf8')
  .replace('new T.WebGLRenderer', 'new Renderer');
const code = require('esbuild').buildSync({
  stdin: { contents: source + tests, loader: 'ts', resolveDir: __dirname },
  bundle: true,
  platform: 'node',
  write: false,
}).outputFiles[0].text;
require('node:vm').runInNewContext(code, {
  AbortController,
  performance,
  document,
  window,
  Renderer,
  Event,
  innerWidth: 360,
  innerHeight: 740,
  devicePixelRatio: 1,
  requestAnimationFrame: noop,
  localStorage: {},
  assert,
  console,
});
console.log('Scene and simulation checks passed');
