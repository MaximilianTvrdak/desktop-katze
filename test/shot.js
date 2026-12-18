const { chromium } = require('playwright');
(async()=>{
  const b=await chromium.launch(); const p=await b.newPage({deviceScaleFactor:1});
  p.on('console',m=>console.log('console:',m.text())); p.on('pageerror',e=>console.log('ERR',e.message));
  await p.goto('file://'+process.argv[2]); await p.waitForTimeout(300);
  const el=await p.$('canvas'); await el.screenshot({path:process.argv[3]}); await b.close();
})();
