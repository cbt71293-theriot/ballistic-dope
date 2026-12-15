'use strict';
const B = require('../ballistic-math.js');
let pass=0, fail=0;
function approx(name, got, want, tol){ const ok=Math.abs(got-want)<=tol; console.log((ok?'PASS':'FAIL')+` ${name}: got ${got}, want ${want} ±${tol}`); ok?pass++:fail++; }
function ok(name, cond, extra){ console.log((cond?'PASS':'FAIL')+` ${name}${extra?' '+extra:''}`); cond?pass++:fail++; }

approx('1 MOA in MIL', B.moaToMil(1), 0.2909, 0.001);
approx('1 MIL in MOA', B.milToMoa(1), 3.43775, 0.001);
approx('energy 150gr@2700', B.energyFtLb(150,2700), 2428, 3);
approx('1/4 MOA click at 100yd (in)', B.inchesPerClick('1/4 MOA',100), 0.2618, 0.001);
approx('0.1 MIL click at 100yd (in)', B.inchesPerClick('0.1 MIL',100), 0.36, 0.002);
approx('1 MOA at 100yd (in)', B.moaToInches(1,100), 1.0472, 0.001);

const ex = { sightHeightIn:1.5, shortDistanceYd:10, zeroDistanceYd:100, muzzleVelocityFps:2700, bc:0.475, click:'1/4 MOA' };
const z = B.zeroCalculator(ex);
console.log('WORKED EXAMPLE zero calc:', JSON.stringify(z,null,1));
ok('10yd print is LOW', z.predictedImpactIn < 0, `=${z.predictedImpactIn} in`);
// NOTE: pure-geometry rule of thumb gives -1.35 in (sight height x 0.9), but it ignores the
// launch angle needed to offset gravity drop at 100 yd (~2.5 in). True trajectory: ~-1.1 in.
ok('10yd print in -0.9..-1.5 range', z.predictedImpactIn >= -1.5 && z.predictedImpactIn <= -0.9, `=${z.predictedImpactIn}`);
const angle = B.solveAngle({sightHeightIn:1.5, muzzleVelocityFps:2700, bc:0.475, zeroDistanceYd:100});
approx('impact at zero distance = 0', B.yAt({sightHeightIn:1.5,muzzleVelocityFps:2700,bc:0.475,zeroDistanceYd:100}, angle, 100), 0, 0.15);

// Correction: measured group exactly 1.0 in below desired print point at 10 yd.
// desired ≈ predicted; measured = predicted - 1.0 (vertical, + = up). Windage 0.
const z2 = B.zeroCalculator({...ex, measuredVerticalIn: z.predictedImpactIn - 1.0, measuredHorizontalIn: 0});
const ipc = B.inchesPerClick('1/4 MOA', 10); // ~0.02618 in/click at 10yd
const expectedClicks = Math.round(1.0/ipc);
ok('correction direction UP', z2.correction.directionUpDown==='UP', z2.correction.plain);
approx('correction clicks for 1.0in at 10yd', z2.correction.clicksUpDown, expectedClicks, 1);
ok('no windage change', z2.correction.directionLeftRight==='none', z2.correction.plain);

// Right group -> LEFT
const z3 = B.zeroCalculator({...ex, measuredVerticalIn: z.predictedImpactIn, measuredHorizontalIn: 0.5});
ok('group right -> dial LEFT', z3.correction.directionLeftRight==='LEFT', z3.correction.plain);

const traj = B.trajectory({sightHeightIn:1.5, muzzleVelocityFps:2700, bc:0.475, zeroDistanceYd:100, bulletWeightGr:150, windMph:10, windAngleDeg:90}, 500, 100);
const at100 = traj.find(p=>p.distanceYd===100), at500 = traj.find(p=>p.distanceYd===500);
approx('traj path at 100yd ~0', at100.pathIn, 0, 0.2);
ok('velocity retained falls with distance', at500.velocityFps < at100.velocityFps && at500.velocityFps > 1500, `500yd=${at500.velocityFps} fps`);
ok('wind drift grows with distance', at500.windDriftIn > at100.windDriftIn && at100.windDriftIn>0, `100=${at100.windDriftIn} 500=${at500.windDriftIn}`);
ok('energy at muzzle ~2428', traj[0].energyFtLb > 2400 && traj[0].energyFtLb < 2460, `=${traj[0].energyFtLb}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
