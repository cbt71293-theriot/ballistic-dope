'use strict';
/* Boot-stage markers: lib loaded -> core opened -> bridge ready -> UI loaded.
   Written to localStorage 'bd_boot'; any failure shows a plain error screen, never a blank page. */
var APP_VERSION = '0.1.0';
function boot(stage){ try{ var b=JSON.parse(localStorage.getItem('bd_boot')||'[]'); b.push({stage:stage, at:new Date().toISOString()}); localStorage.setItem('bd_boot', JSON.stringify(b.slice(-20))); }catch(e){} }
window.addEventListener('error', function(e){ var d=document.getElementById('boot-error'); if(d){ d.classList.remove('hidden'); document.getElementById('boot-error-msg').textContent='The app hit a problem starting up. Your saved data was not changed.'; var b=[]; try{b=JSON.parse(localStorage.getItem('bd_boot')||'[]');}catch(x){} document.getElementById('boot-stage').textContent=b.length?b[b.length-1].stage:'(none)'; } });
boot('lib loaded');

var B = window.BallisticMath;
var currentUser = null, isAdmin = false;
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
async function hashPw(pw){ try{ var buf=await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bd::'+pw)); return Array.from(new Uint8Array(buf)).map(function(x){return x.toString(16).padStart(2,'0');}).join(''); }catch(e){ var h=0; for(var i=0;i<pw.length;i++) h=(h*31+pw.charCodeAt(i))>>>0; return 'weak-'+h; } }
function users(){ return JSON.parse(localStorage.getItem('bd_users')||'{}'); }
function saveUsers(u){ localStorage.setItem('bd_users', JSON.stringify(u)); }
function dataKey(){ return 'bd_data_'+currentUser; }
function data(){ return JSON.parse(localStorage.getItem(dataKey())||'{"rifles":[],"loads":[],"zeros":[],"sessions":[],"profile":{},"tokens":[]}'); }
function saveData(d){ localStorage.setItem(dataKey(), JSON.stringify(d)); }
function sysLog(phase, cause){ var all=JSON.parse(localStorage.getItem('bd_syslog')||'[]'); all.push({at:new Date().toISOString(), user:currentUser||'(none)', phase:phase, cause:cause}); localStorage.setItem('bd_syslog', JSON.stringify(all.slice(-200))); }
function audit(action, fields){ var all=JSON.parse(localStorage.getItem('bd_audit')||'[]'); all.push({at:new Date().toISOString(), who:currentUser||'(none)', what:action, fields:fields}); localStorage.setItem('bd_audit', JSON.stringify(all.slice(-500))); }

async function register(){
  var u=$('auth-user').value.trim(), p=$('auth-pass').value; if(!u||!p){ $('auth-msg').textContent='Enter a username and password.'; return; }
  var us=users(); if(us[u]){ $('auth-msg').textContent='That username already exists — sign in instead.'; return; }
  us[u]={pw:await hashPw(p), created:new Date().toISOString(), resetPending:false}; saveUsers(us);
  sysLog('auth','account created'); $('auth-msg').textContent='Account created. Now sign in.';
}
async function login(){
  var u=$('auth-user').value.trim(), p=$('auth-pass').value; var us=users();
  if(!us[u]){ // first-use admin bootstrap
    if(u==='admin'){ us[u]={pw:await hashPw(p), created:new Date().toISOString(), admin:true}; saveUsers(us); }
    else { $('auth-msg').textContent='No such account — create one first.'; return; }
  }
  if(us[u].pw !== await hashPw(p)){ sysLog('auth','sign-in failed: bad password'); $('auth-msg').textContent='Wrong password.'; return; }
  currentUser=u; isAdmin=!!us[u].admin || u==='admin'; boot('core opened');
  $('auth-view').classList.add('hidden'); $('app-view').classList.remove('hidden');
  $('who').textContent='Signed in as '+u+(isAdmin?' (admin)':''); $('app-version').textContent=APP_VERSION;
  if(isAdmin) $('admin-banner').classList.remove('hidden');
  buildTabs(); renderAll(); sysLog('auth','sign-in ok'); audit('sign-in',[]);
  boot('bridge ready'); boot('UI loaded'); checkUpdate();
}
function logout(){ currentUser=null; location.reload(); }

var TABS=['Zero Calculator','Trajectory','Conversions','Energy','Profiles','Zeros','Sessions','Stretch','My Profile','Logs'];
function buildTabs(){
  $('tabs').innerHTML=TABS.map(function(t,i){ return '<button class="'+(i===0?'active':'')+'" onclick="showTab(this,\''+t+'\')">'+t+'</button>'; }).join('');
}
function showTab(btn,name){
  document.querySelectorAll('#tabs button').forEach(function(b){b.classList.remove('active');}); btn.classList.add('active');
  document.querySelectorAll('.tabpage').forEach(function(p){ p.classList.toggle('hidden', p.getAttribute('data-tab')!==name); });
  if(name==='Logs') renderLogs();
}
async function checkUpdate(){
  try{ var r=await fetch('version.json',{cache:'no-store'}); var v=await r.json();
    if(v.version && v.version!==APP_VERSION){ $('update-banner').classList.remove('hidden'); $('update-changelog').textContent=v.changelog||''; sysLog('update','newer version '+v.version+' available'); }
  }catch(e){ sysLog('update','check failed: offline or no version file'); }
}
function dismissUpdate(){ $('update-banner').classList.add('hidden'); }

/* Calculators */
function num(id){ return parseFloat($(id).value); }
function runZero(){
  try{
    var r=B.zeroCalculator({ sightHeightIn:num('z-sight'), shortDistanceYd:num('z-short'), zeroDistanceYd:num('z-zero'),
      muzzleVelocityFps:num('z-mv'), bc:num('z-bc'), click:$('z-click').value,
      measuredVerticalIn: $('z-measv').value===''?null:num('z-measv'), measuredHorizontalIn: $('z-meash').value===''?null:num('z-meash') });
    var html='<p class="big">At '+num('z-short')+' yd your group should print: '+esc(r.predictedDescription)+' ('+r.predictedImpactIn+' in)</p>';
    if(r.correction) html+='<p class="big">Correction: dial '+esc(r.correction.directionUpDown==='none'?'':r.correction.directionUpDown+' '+r.correction.clicksUpDown+' clicks')+(r.correction.directionUpDown!=='none'&&r.correction.directionLeftRight!=='none'?', ':'')+esc(r.correction.directionLeftRight==='none'?'':r.correction.directionLeftRight+' '+r.correction.clicksLeftRight+' clicks')+'</p><p>'+esc(r.correction.plain)+'</p>';
    html+='<h4>Worked math (verify it by hand)</h4><ol>'+r.steps.map(function(s){return '<li>'+esc(s)+'</li>';}).join('')+'</ol>';
    html+='<p class="muted">Honest geometry note: the simple rule of thumb (sight height × short÷zero) would say ~'+(num('z-sight')*(1-num('z-short')/num('z-zero'))).toFixed(2)+' in low, but it ignores the launch angle needed to offset gravity drop at the far zero. The integrated trajectory above is the number to trust.</p>';
    $('z-out').innerHTML=html; audit('zero-calculator run',['sightHeightIn','shortDistanceYd','zeroDistanceYd','muzzleVelocityFps','bc','click']);
  }catch(e){ $('z-out').innerHTML='<p>Check your inputs — every value must be a positive number.</p>'; sysLog('error','zero calculator: invalid input'); }
}
function runTraj(){
  try{
    var rows=B.trajectory({ sightHeightIn:num('t-sight'), muzzleVelocityFps:num('t-mv'), bc:num('t-bc'), zeroDistanceYd:num('t-zero'),
      bulletWeightGr:num('t-gr'), windMph:num('t-wind'), windAngleDeg:num('t-windang') }, num('t-max'), parseInt($('t-step').value,10));
    $('t-out').innerHTML='<table><tr><th>Dist (yd)</th><th>Path (in)</th><th>Velocity (fps)</th><th>Energy (ft-lb)</th><th>Wind drift (in)</th><th>Dial MOA</th><th>Dial MIL</th><th>Time (s)</th></tr>'+
      rows.map(function(r){return '<tr><td>'+r.distanceYd+'</td><td>'+r.pathIn+'</td><td>'+r.velocityFps+'</td><td>'+r.energyFtLb+'</td><td>'+r.windDriftIn+'</td><td>'+r.dialMOA+'</td><td>'+r.dialMIL+'</td><td>'+r.timeSec+'</td></tr>';}).join('')+'</table>';
    audit('trajectory run',['muzzleVelocityFps','bc','bulletWeightGr','zeroDistanceYd','windMph']);
  }catch(e){ $('t-out').innerHTML='<p>Check your inputs.</p>'; sysLog('error','trajectory: invalid input'); }
}
function runConv(){
  var v=num('c-val'), d=num('c-dist'), from=$('c-from').value;
  var moa = from==='MOA'? v : B.milToMoa(v), mil = from==='MIL'? v : B.moaToMil(v);
  var inches = B.angularToInches(v, from, d), ipc=B.inchesPerClick($('c-click').value, d);
  $('c-out').innerHTML='<p class="big">'+v+' '+from+' = '+moa.toFixed(3)+' MOA = '+mil.toFixed(3)+' MIL = '+inches.toFixed(3)+' in at '+d+' yd</p><p>One '+esc($('c-click').value)+' click at '+d+' yd moves impact '+ipc.toFixed(4)+' in.</p>';
}
function runEnergy(){
  var e=B.energyFtLb(num('e-gr'), num('e-fps'));
  $('e-out').innerHTML='<p class="big">'+num('e-gr')+' gr × '+num('e-fps')+'² fps ÷ 450,240 = '+Math.round(e)+' ft-lb</p>';
}
function runStretch(){
  var d=B.spinDriftIn(num('sd-sg'), num('sd-tof'), $('sd-twist').value);
  $('sd-out').innerHTML='<p class="big">Approx spin drift: '+Math.abs(d).toFixed(1)+' in '+(d>=0?'RIGHT':'LEFT')+' at that time of flight — APPROXIMATE.</p>';
}
/* CRUD */
function listHtml(list, items, fields){ if(!items.length) return '<p class="muted">None yet.</p>'; return items.map(function(it,i){ return '<div class="item">'+fields.map(function(f){return '<b>'+f+':</b> '+esc(it[f]);}).join(' · ')+' <button class="secondary" onclick="delItem(\''+list+'\','+i+')">Delete</button></div>'; }).join(''); }
function renderAll(){ var d=data();
  $('r-list').innerHTML=listHtml('rifles', d.rifles,['name','caliber','barrel','scope','click','sightHeightIn']);
  $('l-list').innerHTML=listHtml('loads', d.loads,['name','bullet','weightGr','bc','muzzleVelocityFps','powder']);
  $('zero-list').innerHTML=listHtml('zeros', d.zeros,['rifle','load','zeroDistanceYd','printInAtShort','shortDistanceYd','dateConfirmed','notes']);
  $('s-list').innerHTML=listHtml('sessions', d.sessions,['date','rifle','load','distanceYd','tempF','wind','altitudeFt','group','impactVsAim','corrections','zeroConfirmed','notes']);
  var t=$('token-list'); if(t) t.innerHTML=d.tokens.map(function(tk,i){return '<div class="item"><b>token:</b> '+esc(tk.label)+' · created '+esc(tk.created)+' <button class="secondary" onclick="revokeToken('+i+')">Revoke</button></div>';}).join('')||'<p class="muted">No tokens.</p>';
  if(d.profile){ $('p-name').value=d.profile.displayName||''; $('p-notes').value=d.profile.notes||''; if(d.profile.units) $('p-units').value=d.profile.units; }
  if(isAdmin) renderAdmin();
}
function delItem(list,i){ var d=data(); var removed=d[list].splice(i,1)[0]; saveData(d); audit('delete '+list, Object.keys(removed||{})); renderAll(); }
function addRifle(){ var d=data(); d.rifles.push({name:$('r-name').value,caliber:$('r-cal').value,barrel:$('r-barrel').value,scope:$('r-scope').value,click:$('r-click').value,sightHeightIn:$('r-sight').value}); saveData(d); audit('create rifle',['name','caliber','barrel','scope','click','sightHeightIn']); renderAll(); }
function addLoad(){ var d=data(); d.loads.push({name:$('l-name').value,bullet:$('l-bullet').value,weightGr:$('l-gr').value,bc:$('l-bc').value,muzzleVelocityFps:$('l-mv').value,powder:$('l-powder').value}); saveData(d); audit('create load',['name','bullet','weightGr','bc','muzzleVelocityFps','powder']); renderAll(); }
function addZero(){ var d=data(); d.zeros.push({rifle:$('zero-rifle').value,load:$('zero-load').value,zeroDistanceYd:$('zero-dist').value,printInAtShort:$('zero-print').value,shortDistanceYd:$('zero-short').value,dateConfirmed:$('zero-date').value,notes:$('zero-notes').value}); saveData(d); audit('create zero',['rifle','load','zeroDistanceYd','printInAtShort','shortDistanceYd','dateConfirmed','notes']); renderAll(); }
function addSession(){ var d=data(); d.sessions.push({date:$('s-date').value,rifle:$('s-rifle').value,load:$('s-load').value,distanceYd:$('s-dist').value,tempF:$('s-temp').value,wind:$('s-wind').value,altitudeFt:$('s-alt').value,group:$('s-group').value,impactVsAim:$('s-impact').value,corrections:$('s-corr').value,zeroConfirmed:$('s-conf').value,notes:$('s-notes').value}); saveData(d); audit('create session',['date','rifle','load','distanceYd','tempF','wind','altitudeFt','group','impactVsAim','corrections','zeroConfirmed','notes']); renderAll(); }
/* Profile + tokens */
function saveProfile(){ var d=data(); d.profile={displayName:$('p-name').value, units:$('p-units').value, notes:$('p-notes').value}; saveData(d); audit('update profile',['displayName','units','notes']); }
async function changePassword(){ var np=$('p-pass').value; if(!np) return; var us=users(); us[currentUser].pw=await hashPw(np); saveUsers(us); audit('change password',[]); sysLog('auth','password changed'); $('p-pass').value=''; }
function createToken(){ var d=data(); var label='tok-'+Math.random().toString(36).slice(2,10); d.tokens.push({label:label, created:new Date().toISOString(), scope:'own-data-only'}); saveData(d); audit('create api token',[]); renderAll(); alert('Token created: '+label+' — store it securely; it is shown in your token list label for this local demo build.'); }
function revokeToken(i){ var d=data(); d.tokens.splice(i,1); saveData(d); audit('revoke api token',[]); renderAll(); }
/* Logs / admin */
function renderLogs(){
  var sl=JSON.parse(localStorage.getItem('bd_syslog')||'[]'), al=JSON.parse(localStorage.getItem('bd_audit')||'[]');
  $('syslog').innerHTML=sl.slice().reverse().map(function(e){return '<div class="item">'+esc(e.at)+' · '+esc(e.user)+' · <b>'+esc(e.phase)+'</b> · '+esc(e.cause)+'</div>';}).join('')||'<p class="muted">Empty.</p>';
  $('auditlog').innerHTML=al.slice().reverse().map(function(e){return '<div class="item">'+esc(e.at)+' · '+esc(e.who)+' · <b>'+esc(e.what)+'</b> · fields: '+esc((e.fields||[]).join(', '))+'</div>';}).join('')||'<p class="muted">Empty.</p>';
  if(isAdmin) renderAdmin();
}
function renderAdmin(){ var p=$('admin-panel'); if(!p) return; p.classList.remove('hidden'); var us=users();
  $('admin-users').innerHTML=Object.keys(us).map(function(u){return '<div class="item"><b>'+esc(u)+'</b> · created '+esc(us[u].created||'')+(us[u].resetPending?' · reset pending':'')+' <button class="secondary" onclick="adminReset(\''+esc(u)+'\')">Send password reset</button></div>';}).join(''); }
function adminReset(u){ var us=users(); if(us[u]){ us[u].resetPending=true; saveUsers(us); audit('admin password reset sent',[]); sysLog('auth','admin sent password reset for '+u); renderAdmin(); } }
function exportLogs(){
  var payload={exportedAt:new Date().toISOString(), by:currentUser, systemLog:JSON.parse(localStorage.getItem('bd_syslog')||'[]'), auditTrail:JSON.parse(localStorage.getItem('bd_audit')||'[]'), boot:JSON.parse(localStorage.getItem('bd_boot')||'[]')};
  var a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,1)],{type:'application/json'})); a.download='ballistic-dope-logs.json'; a.click(); audit('export logs',[]);
}
boot('core opened');
