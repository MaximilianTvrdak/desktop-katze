const { chromium } = require('playwright');
(async()=>{
  const [,, url, out, w, h] = process.argv;
  const b=await chromium.launch(); const p=await b.newPage({viewport:{width:+w||1600,height:+h||900},deviceScaleFactor:1});
  p.on('pageerror',e=>console.log('ERR',e.message)); p.on('console',m=>{ if(m.type()==='error') console.log('console:',m.text()); });
  await p.goto('file://'+url); await p.waitForFunction(()=>document.body && document.body.dataset.ready==='1',null,{timeout:20000}).catch(()=>console.log('timeout'));
  await p.waitForTimeout(300);
  await p.screenshot({path:out, fullPage:true}); await b.close();
})();
