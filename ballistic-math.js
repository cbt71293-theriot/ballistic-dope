/* ballistic-math.js — shared UMD module: web UI + Node (tests, MCP, API).
   Model: point-mass, stepwise numeric integration, G1 drag via Cd_G1(v) table.
   Drag decel derivation (DETAIL STANDARD):
     BC = SD / i, i = Cd / Cd_G1  =>  Cd/SD = Cd_G1/BC
     a_drag = 0.5 * rho * v^2 * (A_std/m_std) * Cd_G1(v) / BC
     A_std/m_std for the 1 lb, 1 in standard projectile = 0.1755 ft^2/slug,
     rho = 0.002378 slugs/ft^3 (standard sea-level air), BC in lb/in^2.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BallisticMath = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var G_FTPS2 = 32.174, RHO = 0.002378, STD_AM = 0.1755;
  var G1_TABLE = [[0,0.13],[500,0.13],[700,0.14],[800,0.16],[900,0.24],[1000,0.37],[1100,0.48],[1200,0.47],[1400,0.44],[1600,0.42],[1800,0.40],[2000,0.38],[2200,0.36],[2400,0.345],[2600,0.33],[2800,0.32],[3000,0.31],[3500,0.29],[4000,0.28]];
  function cdG1(v) {
    if (v <= G1_TABLE[0][0]) return G1_TABLE[0][1];
    for (var i = 1; i < G1_TABLE.length; i++) {
      if (v <= G1_TABLE[i][0]) {
        var a = G1_TABLE[i-1], b = G1_TABLE[i];
        return a[1] + (b[1]-a[1]) * (v-a[0])/(b[0]-a[0]);
      }
    }
    return G1_TABLE[G1_TABLE.length-1][1];
  }
  function dragDecel(v, bc) { return 0.5 * RHO * v * v * STD_AM * cdG1(v) / bc; }

  // Integrate one shot at launch angle (deg). Returns samples every stepYd up to maxYd.
  function integrate(opts, angleDeg, maxYd, stepYd) {
    var dt = 0.0005;
    var th = angleDeg * Math.PI/180;
    var x = 0, y = -opts.sightHeightIn/12; // ft, relative to line of sight
    var vx = opts.muzzleVelocityFps * Math.cos(th), vy = opts.muzzleVelocityFps * Math.sin(th);
    var t = 0, nextMark = 0, pts = [], maxSteps = 200000;
    for (var s = 0; s < maxSteps; s++) {
      var distYd = x/3;
      if (distYd >= nextMark - 1e-9 && nextMark <= maxYd) {
        pts.push({ distanceYd: Math.round(nextMark*100)/100, yIn: y*12, velocityFps: Math.hypot(vx,vy), timeSec: t });
        nextMark += stepYd;
      }
      if (distYd > maxYd) break;
      var v = Math.hypot(vx,vy), ad = dragDecel(v, opts.bc);
      var ax = -ad * vx/v, ay = -G_FTPS2 - ad * vy/v;
      vx += ax*dt; vy += ay*dt; x += vx*dt; y += vy*dt; t += dt;
    }
    return pts;
  }
  function yAt(opts, angleDeg, distYd) {
    var pts = integrate(opts, angleDeg, distYd, distYd || 1);
    var p = pts[pts.length-1];
    // integrate steps may overshoot the mark slightly in sampling; re-integrate fine:
    return p ? p.yIn : NaN;
  }
  // Solve launch angle so y(zeroYd)=0 via bisection.
  function solveAngle(opts) {
    var lo = -1, hi = 3, i, mid;
    // ensure bracket
    if (yAt(opts, lo, opts.zeroDistanceYd) > 0) lo = -3;
    if (yAt(opts, hi, opts.zeroDistanceYd) < 0) hi = 6;
    for (i = 0; i < 40; i++) {
      mid = (lo+hi)/2;
      if (yAt(opts, mid, opts.zeroDistanceYd) > 0) hi = mid; else lo = mid;
    }
    return (lo+hi)/2;
  }
  function trajectory(opts, maxYd, stepYd) {
    maxYd = maxYd || 1000; stepYd = stepYd || 50;
    var angle = solveAngle(opts);
    var pts = integrate(opts, angle, maxYd, stepYd);
    var windFps = (opts.windMph||0) * 1.46667 * Math.sin((opts.windAngleDeg==null?90:opts.windAngleDeg)*Math.PI/180);
    var wGr = opts.bulletWeightGr || 150;
    return pts.map(function(p){
      var lag = p.timeSec - (p.distanceYd*3)/opts.muzzleVelocityFps;
      var driftIn = windFps * Math.max(0,lag) * 12;
      var dropFromLOSIn = -p.yIn;
      var moa = Math.atan(Math.abs(p.yIn)/(p.distanceYd*36)) * 180/Math.PI * 60;
      return { distanceYd:p.distanceYd, pathIn:Math.round(p.yIn*100)/100,
        dropIn:Math.round(dropFromLOSIn*100)/100, velocityFps:Math.round(p.velocityFps),
        energyFtLb:Math.round(energyFtLb(wGr,p.velocityFps)),
        windDriftIn:Math.round(driftIn*100)/100, timeSec:Math.round(p.timeSec*1000)/1000,
        dialMOA: p.distanceYd? Math.round(moa*100)/100 : 0,
        dialMIL: p.distanceYd? Math.round(moa/3.43775*100)/100 : 0,
        holdDirection: p.yIn<0?'hold/dial UP':(p.yIn>0?'hold/dial DOWN':'on') };
    });
  }

  var CLICKS = {'1/4 MOA':{value:0.25,unit:'MOA'},'1/8 MOA':{value:0.125,unit:'MOA'},'1/2 MOA':{value:0.5,unit:'MOA'},'0.1 MIL':{value:0.1,unit:'MIL'},'1/4 MIL':{value:0.25,unit:'MIL'}};
  function clickSpec(spec) {
    if (typeof spec === 'string' && CLICKS[spec]) return CLICKS[spec];
    if (spec && typeof spec === 'object') return spec;
    if (typeof spec === 'string') { var m = spec.match(/([\d.]+)\s*(MOA|MIL)/i); if (m) return {value:parseFloat(m[1]),unit:m[2].toUpperCase()}; }
    return CLICKS['1/4 MOA'];
  }
  function angularToInches(angleValue, unit, distanceYd) {
    var rad = unit==='MOA' ? angleValue*Math.PI/(180*60) : angleValue/1000;
    return Math.tan(rad) * distanceYd * 36;
  }
  function inchesToAngular(inches, distanceYd, unit) {
    var rad = Math.atan(Math.abs(inches)/(distanceYd*36));
    return unit==='MOA' ? rad*180/Math.PI*60 : rad*1000;
  }
  function inchesPerClick(click, distanceYd) { var s=clickSpec(click); return angularToInches(s.value, s.unit, distanceYd); }

  function zeroCalculator(input) {
    var opts = { sightHeightIn:input.sightHeightIn, muzzleVelocityFps:input.muzzleVelocityFps, bc:input.bc,
      zeroDistanceYd:input.zeroDistanceYd, bulletWeightGr:input.bulletWeightGr||150 };
    if (!(opts.sightHeightIn>0 && opts.muzzleVelocityFps>0 && opts.bc>0 && opts.zeroDistanceYd>0 && input.shortDistanceYd>0))
      throw new Error('All of sight height, muzzle velocity, BC, short distance and zero distance must be positive numbers.');
    var angle = solveAngle(opts);
    var predictedIn = yAt(opts, angle, input.shortDistanceYd);
    var spec = clickSpec(input.click);
    var result = { launchAngleDeg: Math.round(angle*10000)/10000,
      predictedImpactIn: Math.round(predictedIn*100)/100,
      predictedDescription: predictedIn < -0.005 ? Math.abs(Math.round(predictedIn*100)/100)+' in LOW' :
        (predictedIn > 0.005 ? Math.round(predictedIn*100)/100+' in HIGH' : 'dead on'),
      click: spec, inchesPerClickAtShort: Math.round(inchesPerClick(spec, input.shortDistanceYd)*10000)/10000,
      steps: [] };
    result.steps.push('1. Bullet starts '+opts.sightHeightIn+' in below the line of sight (sight height).');
    result.steps.push('2. Solve launch angle so the bullet crosses the line of sight at '+opts.zeroDistanceYd+' yd: angle = '+result.launchAngleDeg+' degrees (numeric integration, G1 drag, BC '+opts.bc+', MV '+opts.muzzleVelocityFps+' fps).');
    result.steps.push('3. Evaluate that same shot at '+input.shortDistanceYd+' yd: bullet is at '+result.predictedImpactIn+' in relative to aim — so the group should print '+result.predictedDescription+'.');
    if (input.measuredVerticalIn != null || input.measuredHorizontalIn != null) {
      var mv = input.measuredVerticalIn||0, mh = input.measuredHorizontalIn||0;
      var errV = mv - predictedIn;           // + = group is above where it should print
      var errH = mh - 0;                     // + = group is right of aim
      var corrVang = inchesToAngular(errV, input.shortDistanceYd, spec.unit);
      var corrHang = inchesToAngular(errH, input.shortDistanceYd, spec.unit);
      var clicksV = Math.round(corrVang/spec.value), clicksH = Math.round(corrHang/spec.value);
      var dirV = errV < -0.005 ? 'UP' : (errV > 0.005 ? 'DOWN' : 'none');
      var dirH = errH > 0.005 ? 'LEFT' : (errH < -0.005 ? 'RIGHT' : 'none');
      result.correction = { errorVerticalIn:Math.round(errV*100)/100, errorHorizontalIn:Math.round(errH*100)/100,
        clicksUpDown: Math.abs(clicksV), directionUpDown: dirV, clicksLeftRight: Math.abs(clicksH), directionLeftRight: dirH,
        plain: 'Dial '+(dirV==='none'?'no elevation change':dirV+' '+Math.abs(clicksV)+' clicks')+', '+(dirH==='none'?'no windage change':dirH+' '+Math.abs(clicksH)+' clicks')+'.' };
      result.steps.push('4. Vertical error = measured ('+mv+' in) − desired print point ('+result.predictedImpactIn+' in) = '+result.correction.errorVerticalIn+' in at '+input.shortDistanceYd+' yd.');
      result.steps.push('5. One click at '+input.shortDistanceYd+' yd moves impact '+result.inchesPerClickAtShort+' in, so clicks = error ÷ inches-per-click, rounded to whole clicks; dial opposite the error (group low → UP, group right → LEFT).');
      result.steps.push('6. Correction: '+result.correction.plain);
    }
    return result;
  }

  function moaToMil(moa){return moa/3.43775;} function milToMoa(mil){return mil*3.43775;}
  function moaToInches(moa,d){return angularToInches(moa,'MOA',d);} function milToInches(mil,d){return angularToInches(mil,'MIL',d);}
  function energyFtLb(gr,fps){return gr*fps*fps/450240;}
  // STRETCH approximations — labelled approximate in UI.
  function spinDriftIn(sg, tofSec, twistDirection){ var d = 1.25*( (sg||1.5) +1.2)*Math.pow(tofSec,1.83); return (twistDirection==='left'?-1:1)*d; }
  function coriolisIn(opts){
    var lat=(opts.latitudeDeg||30)*Math.PI/180, az=(opts.azimuthDeg||0)*Math.PI/180, tof=opts.timeSec, dFt=opts.distanceYd*3;
    var omega=7.2921e-5;
    var horizFt = omega*Math.sin(lat)* (opts.muzzleVelocityFps*tof - dFt) * 1; // order-of-magnitude approx
    var vertFt = omega*Math.cos(lat)*Math.sin(az)*dFt*tof*0.5;
    return { horizontalIn: Math.round(horizFt*12*100)/100, verticalIn: Math.round(vertFt*12*100)/100, approximate:true };
  }
  return { cdG1:cdG1, solveAngle:solveAngle, yAt:yAt, trajectory:trajectory, zeroCalculator:zeroCalculator,
    clickSpec:clickSpec, inchesPerClick:inchesPerClick, inchesToAngular:inchesToAngular, angularToInches:angularToInches,
    moaToMil:moaToMil, milToMoa:milToMoa, moaToInches:moaToInches, milToInches:milToInches,
    energyFtLb:energyFtLb, spinDriftIn:spinDriftIn, coriolisIn:coriolisIn, CLICKS:Object.keys(CLICKS) };
});
