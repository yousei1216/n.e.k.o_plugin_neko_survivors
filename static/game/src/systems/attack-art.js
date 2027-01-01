import { sprites } from '../core/assets.js';

const TAU = Math.PI * 2;
const schools = {
  boss_void_lord: 'cast_void', boss_pandora: 'cast_void', mid_witch: 'cast_void',
  mid_panther: 'cast_void', boss_nono: 'cast_ice', boss_acid_cat: 'cast_ice',
  mid_mech: 'cast_ice',
};

// 贴图只做装饰，危险区轮廓独立画，低画质或素材未到时仍能读招。
export function stamp(ctx, id, x, y, radius, angle, alpha) {
  const img = sprites.get('fx', id);
  if (!img || !(radius > 0 && alpha > 0)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= Math.min(1, alpha);
  ctx.drawImage(img, -radius, -radius, 2 * radius, 2 * radius);
  ctx.restore();
}

// 只标弹墙每列的第一颗，缺口保持空白。导线在抵达玩家原位置前淡出。
export function drawIncoming(ctx, b) {
  const k = Math.min(1, (390 - b.traveled) / 130);
  if (!(k > 0)) return;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  ctx.globalAlpha = 0.56 * k;
  ctx.strokeStyle = b.color;
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 9]);
  ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(183, 0); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(175, -5); ctx.lineTo(182, 0); ctx.lineTo(175, 5); ctx.stroke();
  ctx.restore();
}

function lane(ctx, angle, length, half, progress, tracking, water) {
  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = water ? '#00bfff' : '#ff2449';
  ctx.globalAlpha = 0.09 + progress * 0.15;
  ctx.fillRect(0, -half, length, half * 2);
  ctx.globalAlpha = 0.62 + progress * 0.35;
  if (tracking) ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(0, -half); ctx.lineTo(length, -half);
  ctx.moveTo(0, half); ctx.lineTo(length, half);
  ctx.strokeStyle = water ? '#052753' : '#510c32';
  ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = water ? '#85faff' : '#ff987a';
  ctx.lineWidth = 2; ctx.stroke();
  ctx.setLineDash([]);
  const h = Math.min(11, half * 0.8);
  ctx.beginPath();
  for (let x = 21 + (progress * 108) % 36; x < length; x += 36) {
    ctx.moveTo(x - h, -h); ctx.lineTo(x, 0); ctx.lineTo(x - h, h);
  }
  ctx.strokeStyle = '#fff9d6'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.restore();
}

export function drawAttackCue(ctx, e, decorate) {
  if (e.dead || e.flandreHidden) return;
  const boss = e.boss || e.midboss;
  const jet = e.def.phaseWaterJet;
  const t = e.age, r = e.radius;
  const school = schools[e.def.id] || 'cast_sun';
  if (jet && e.jetPhase) {
    const retreat = e.jetPhase === 'retreat';
    const angle = retreat ? e.facing : Math.atan2(e.jetDirY, e.jetDirX);
    const p = 1 - (e.jetTimer + (retreat ? jet.windup : 0)) / (jet.retreatDuration + jet.windup);
    lane(ctx, angle, jet.jetLength, jet.jetWidth / 2, p, true, true);
    if (decorate) stamp(ctx, 'cast_ice', 0, 0, r * (2.6 - p), -t * 3, 0.85);
    return;
  }
  if (e.state === 'windup' || e.state === 'charge') {
    const angle = Math.atan2(e.chargeDirY, e.chargeDirX);
    if (e.state === 'windup') {
      const p = 1 - e.stateTimer / (e._cueDuration || 1);
      const length = (e.def.chargeSpeed ?? 260) * (e._chargeDuration ?? 0.55);
      lane(ctx, angle, length, r, p, e.behavior === 'charger' || e.behavior === 'boss', false);
      if (boss && decorate) stamp(ctx, school, 0, 0, r * (2.3 - p * 0.7), t * 3, 0.8);
    } else {
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = '#ff785388';
      ctx.beginPath(); ctx.moveTo(0, -r * 0.8);
      ctx.lineTo(-Math.min(r * 3, e.chargeSpeed * 0.24), 0);
      ctx.lineTo(0, r * 0.8); ctx.fill();
      ctx.restore();
    }
    return;
  }
  if (!boss || e.def.id?.startsWith('flandre')) return;
  const sig = e._sig;
  const next = Math.min(e.midboss ? Infinity : e.attackCooldown,
    sig?.drop ?? Infinity, sig?.rain ?? Infinity, sig?.fan ?? Infinity, sig?.wall ?? Infinity);
  if (!(next >= 0 && next < 0.65)) return;
  const p = 1 - next / 0.65;
  if (decorate) stamp(ctx, school, 0, 0, r * (2.45 - 0.65 * p), t * 1.6, 0.25 + 0.72 * p);
  ctx.save();
  ctx.globalAlpha = 0.5 + 0.5 * p;
  ctx.strokeStyle = '#fff6bc'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.25, -Math.PI / 2, TAU * p - Math.PI / 2);
  ctx.stroke();
  if (e.behavior === 'meleeBoss') {
    const half = e.def.projectileSpread * Math.PI / 360;
    ctx.rotate(e.facing);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 3.4, -half, half); ctx.closePath();
    ctx.fillStyle = '#ff673532'; ctx.fill();
    ctx.setLineDash([8, 6]); ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.restore();
}
