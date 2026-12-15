'use strict';
/* HTTP API stub (same math + token scope as MCP). Run: node api.js  (PORT env, default 8787)
   Auth: Authorization: Bearer <token label from the app> — validated against BALLISTIC_TOKENS
   (comma-separated env) for this stub; production pass moves this to server-side user auth.
   Clients get plain generic errors only — never stack traces. */
const http = require('http');
const B = require('./ballistic-math.js');
const tokens = (process.env.BALLISTIC_TOKENS||'').split(',').filter(Boolean);
const server = http.createServer((req,res)=>{
  const send=(code,obj)=>{ res.writeHead(code,{'Content-Type':'application/json'}); res.end(JSON.stringify(obj)); };
  if (tokens.length && (req.headers.authorization||'') !== 'Bearer '+tokens.find(t=>'Bearer '+t===(req.headers.authorization||''))) {
    // simple check: any configured token accepted
    if (!tokens.some(t=>req.headers.authorization==='Bearer '+t)) return send(401,{error:'unauthorized'});
  }
  let body=''; req.on('data',c=>body+=c); req.on('end',()=>{
    let a={}; try{ a=body?JSON.parse(body):{}; }catch(e){ return send(400,{error:'bad request'}); }
    try{
      if (req.url==='/api/zero') return send(200, B.zeroCalculator(a));
      if (req.url==='/api/trajectory') return send(200, B.trajectory({sightHeightIn:a.sightHeightIn||1.5,muzzleVelocityFps:a.muzzleVelocityFps,bc:a.bc,zeroDistanceYd:a.zeroDistanceYd,bulletWeightGr:a.bulletWeightGr||150,windMph:a.windMph||0,windAngleDeg:a.windAngleDeg==null?90:a.windAngleDeg}, a.maxYd||1000, a.stepYd||50));
      if (req.url==='/api/energy') return send(200,{energyFtLb: Math.round(B.energyFtLb(a.weightGr,a.velocityFps)*10)/10});
      if (req.url==='/api/convert') return send(200,{moa: a.unit==='MIL'?B.milToMoa(a.value):a.value, mil: a.unit==='MOA'?B.moaToMil(a.value):a.value, inchesAtDistance:B.angularToInches(a.value,a.unit,a.distanceYd), inchesPerClick: a.click?B.inchesPerClick(a.click,a.distanceYd):undefined});
      if (req.url==='/api/version') return send(200, require('./version.json'));
      return send(404,{error:'not found'});
    }catch(e){ return send(400,{error:'invalid input'}); }
  });
});
server.listen(process.env.PORT||8787, ()=>console.log('ballistic-dope API on '+(process.env.PORT||8787)));
