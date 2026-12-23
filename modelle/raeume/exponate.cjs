// Exportiert je Raum die Dreiecke des Exponats (Raumkoordinaten) und Hüllquader aus dem laufenden Entwicklungsserver (npm run dev -- --port 5181)
const { chromium } = require('playwright'); const fs=require('fs');
(async()=>{
 const out=process.argv[2]; fs.mkdirSync(out,{recursive:true});
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:320,height:180}});
 await p.route('https://api.github.com/**',r=>r.fulfill({status:200,contentType:'application/json',body:'[]'}));
 await p.addInitScript(()=>{localStorage.setItem('nexus.view','3d');localStorage.setItem('nexus.quality','low');localStorage.setItem('nexus.motion','reduced');});
 await p.goto(process.env.URL||'http://localhost:5181/');
 await p.waitForFunction(()=>window.__nexus&&document.querySelector('.intro .btn-primary')&&!document.querySelector('.intro .btn-primary').disabled,null,{timeout:180000,polling:500});
 await p.evaluate(()=>window.__nexus.engine.enter(null));
 await p.waitForFunction(()=>window.__nexus.hall.bays.filter(b=>b.exhibit).length>=11,null,{timeout:120000,polling:500}).catch(()=>{});
 const n=await p.evaluate(()=>window.__nexus.hall.bays.length);
 for(let i=0;i<n;i++){
  const r=await p.evaluate(async(i)=>{
   const bay=window.__nexus.hall.bays[i]; if(!bay.exhibit) return {id:bay.project.id,missing:true};
   const ex=bay.exhibit, root=ex.root; root.updateMatrixWorld(true); const V=root.position.constructor, M=root.matrixWorld.constructor;
   const inv=root.matrixWorld.clone().invert(); const tris=[]; const boxes=[];
   const vis=o=>{for(;o&&o!==root;o=o.parent)if(!o.visible||o.name==='mobile')return false;return true;};
   root.traverse(o=>{ if(!o.isMesh||!vis(o))return; const m=Array.isArray(o.material)?o.material[0]:o.material; if(m.transparent||m.transmission>0||m.visible===false)return;
    const g=o.geometry,pos=g.attributes.position,ix=g.index; const n=ix?ix.count:pos.count; const mats=[]; if(o.isInstancedMesh){for(let k=0;k<o.count;k++){const a=new M();o.getMatrixAt(k,a);mats.push(a);}}else mats.push(new M());
    if(n*mats.length>240000) {}
    const v=new V(); const c=m.color?[m.color.r,m.color.g,m.color.b]:[.5,.5,.5];
    for(const a of mats){const t=inv.clone().multiply(o.matrixWorld).multiply(a); let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]; for(let k=0;k<n;k++){v.fromBufferAttribute(pos,ix?ix.getX(k):k); v.applyMatrix4(t); tris.push(v.x,v.y,v.z); [v.x,v.y,v.z].forEach((q,j)=>{lo[j]=Math.min(lo[j],q);hi[j]=Math.max(hi[j],q)});} boxes.push([...lo,...hi].map(q=>+q.toFixed(2)));}
   });
   const f=new Uint8Array(new Float32Array(tris).buffer); let s='';for(let k=0;k<f.length;k+=32768)s+=String.fromCharCode(...f.subarray(k,k+32768));
   const w=a=>a.toArray().map(q=>+q.toFixed(2));
   return {id:bay.project.id,view:w(ex.view),focus:w(ex.focus),light:{pos:w(ex.light.pos),target:w(ex.light.target),color:'#'+new ((new M()).constructor===M?window.__nexus.scene?.background?.constructor??Object:Object)(ex.light.color).getHexString?.(),intensity:ex.light.intensity,angle:ex.light.angle},boxes,b64:btoa(s)};
  },i);
  if(r.missing){console.log(r.id,'fehlt');continue;}
  fs.writeFileSync(`${out}/${r.id}.tri`,Buffer.from(r.b64,'base64')); const nt=Buffer.from(r.b64,'base64').length/36; delete r.b64;
  fs.writeFileSync(`${out}/${r.id}.json`,JSON.stringify(r));
  const big=r.boxes.filter(q=>Math.max(q[3]-q[0],q[4]-q[1],q[5]-q[2])>.7);
  const all=r.boxes.reduce((a,q)=>[0,1,2].map(j=>Math.min(a[j],q[j])).concat([3,4,5].map(j=>Math.max(a[j],q[j]))),[9,9,9,-9,-9,-9]);
  console.log(r.id,nt,'tri view',r.view,'focus',r.focus,'light',JSON.stringify(r.light),'\n  gesamt',all.join(' '),'\n  gross',big.slice(0,26).map(q=>q.join(',')).join(' | '));
 }
 await b.close();
})();
