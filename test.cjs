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
