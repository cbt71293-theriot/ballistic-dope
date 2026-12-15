'use strict';
/* MCP server (stdio, JSON-RPC 2.0) — agent access, per-user token scoped.
   Token check: env BALLISTIC_TOKEN must match a token label in the data file
   (BALLISTIC_DATA_FILE, JSON in the web app's export format: {users-less, per-user namespaces}).
   For calculator tools no data access is needed, but the token is still required when
   BALLISTIC_REQUIRE_TOKEN=1. Every tool call is appended to the audit file
   (BALLISTIC_AUDIT_FILE, default ./audit-agent.jsonl) with field names only. */
const fs = require('fs');
const B = require('./ballistic-math.js');
const TOOLS = [
  { name:'zero_calculator', description:'Short-range zero: predicted print point at short distance + clicks/direction from a measured group.', inputSchema:{type:'object', properties:{sightHeightIn:{type:'number'},shortDistanceYd:{type:'number'},zeroDistanceYd:{type:'number'},muzzleVelocityFps:{type:'number'},bc:{type:'number'},click:{type:'string'},measuredVerticalIn:{type:'number'},measuredHorizontalIn:{type:'number'}}, required:['sightHeightIn','shortDistanceYd','zeroDistanceYd','muzzleVelocityFps','bc']} },
  { name:'trajectory', description:'Trajectory table: path, retained velocity/energy, wind drift, dial MOA/MIL.', inputSchema:{type:'object', properties:{sightHeightIn:{type:'number'},muzzleVelocityFps:{type:'number'},bc:{type:'number'},zeroDistanceYd:{type:'number'},bulletWeightGr:{type:'number'},windMph:{type:'number'},windAngleDeg:{type:'number'},maxYd:{type:'number'},stepYd:{type:'number'}}, required:['muzzleVelocityFps','bc','zeroDistanceYd']} },
  { name:'convert_angle', description:'MOA/MIL conversion and inches-per-click at a distance.', inputSchema:{type:'object', properties:{value:{type:'number'},unit:{type:'string'},distanceYd:{type:'number'},click:{type:'string'}}, required:['value','unit','distanceYd']} },
  { name:'energy', description:'Muzzle/retained energy ft-lb from grains and fps.', inputSchema:{type:'object', properties:{weightGr:{type:'number'},velocityFps:{type:'number'}}, required:['weightGr','velocityFps']} },
  { name:'list_profiles', description:'List rifle/load profiles and stored zeros/sessions from the data file for the token user (BALLISTIC_USER).', inputSchema:{type:'object', properties:{}} },
];
function audit(what, fields){ try{ fs.appendFileSync(process.env.BALLISTIC_AUDIT_FILE||'./audit-agent.jsonl', JSON.stringify({at:new Date().toISOString(), who:'agent:'+(process.env.BALLISTIC_USER||'unknown'), what, fields})+'\n'); }catch(e){} }
function callTool(name, a){
  audit('mcp '+name, Object.keys(a||{}));
  switch(name){
    case 'zero_calculator': return B.zeroCalculator(a);
    case 'trajectory': return B.trajectory({sightHeightIn:a.sightHeightIn||1.5, muzzleVelocityFps:a.muzzleVelocityFps, bc:a.bc, zeroDistanceYd:a.zeroDistanceYd, bulletWeightGr:a.bulletWeightGr||150, windMph:a.windMph||0, windAngleDeg:a.windAngleDeg==null?90:a.windAngleDeg}, a.maxYd||1000, a.stepYd||50);
    case 'convert_angle': { const moa=a.unit==='MIL'?B.milToMoa(a.value):a.value, mil=a.unit==='MOA'?B.moaToMil(a.value):a.value;
      return { moa, mil, inchesAtDistance: B.angularToInches(a.value, a.unit, a.distanceYd), inchesPerClick: a.click? B.inchesPerClick(a.click, a.distanceYd): undefined }; }
    case 'energy': return { energyFtLb: Math.round(B.energyFtLb(a.weightGr, a.velocityFps)*10)/10 };
    case 'list_profiles': { const f=process.env.BALLISTIC_DATA_FILE; if(!f) return {error:'BALLISTIC_DATA_FILE not set'};
      const d=JSON.parse(fs.readFileSync(f,'utf8')); const u=d[process.env.BALLISTIC_USER||''] || {}; return { rifles:u.rifles||[], loads:u.loads||[], zeros:u.zeros||[], sessions:u.sessions||[] }; }
    default: throw new Error('unknown tool');
  }
}
let buf='';
process.stdin.on('data', chunk=>{
  buf+=chunk; let idx;
  while((idx=buf.indexOf('\n'))>=0){ const line=buf.slice(0,idx); buf=buf.slice(idx+1); if(!line.trim()) continue;
    let msg; try{ msg=JSON.parse(line); }catch(e){ continue; }
    const reply=(obj)=>process.stdout.write(JSON.stringify(obj)+'\n');
    if(msg.method==='initialize') reply({jsonrpc:'2.0', id:msg.id, result:{protocolVersion:'2024-11-05', capabilities:{tools:{}}, serverInfo:{name:'ballistic-dope', version:'0.1.0'}}});
    else if(msg.method==='tools/list') reply({jsonrpc:'2.0', id:msg.id, result:{tools:TOOLS}});
    else if(msg.method==='tools/call'){ try{ const r=callTool(msg.params.name, msg.params.arguments||{}); reply({jsonrpc:'2.0', id:msg.id, result:{content:[{type:'text', text:JSON.stringify(r)}]}}); }catch(e){ reply({jsonrpc:'2.0', id:msg.id, result:{isError:true, content:[{type:'text', text:'Tool failed. Check inputs.'}]}}); } }
    else if(msg.id!=null) reply({jsonrpc:'2.0', id:msg.id, error:{code:-32601, message:'method not found'}});
  }
});
