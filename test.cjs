const assert=require('node:assert/strict')
const html=require('fs').readFileSync(__dirname+'/index.html','utf8')
const source=html.split('<script>')[1].split('</script>')[0]
const elements={}, noop=()=>{}
const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop})
const document={querySelector:k=>elements[k]??={getContext:()=>ctx},querySelectorAll:()=>[]}
require('node:vm').runInNewContext(source+`
for(const width of [360,1366]){
 innerWidth=width;resize();draw();toggle()
 for(let i=0;i<300&&mode==='ride';i++)frame(last+16)
 assert.equal(mode,'over');assert(best>0)
 toggle();assert.equal(d,0)
 keys.ArrowRight=true;keys.Space=true
 for(let i=0;i<20;i++)tick(.016)
 assert(x>.7&&n<100)
 toggle();const before=d;frame(last+16);assert.equal(d,before);toggle()
 x=.6;traffic[0].z=-2.55;tick(.016);assert.equal(coins,5)
 mode='ready';reset()
}`,{document,innerWidth:360,innerHeight:740,requestAnimationFrame:noop,localStorage:{},assert})
