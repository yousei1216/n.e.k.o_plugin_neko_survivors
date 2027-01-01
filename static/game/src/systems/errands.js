import { hazardAt } from '../data/hazards.js';
import { getEliteEnemies } from '../data/enemies.js';
import { RNG } from '../core/rng.js';
import { rollUpgrades } from '../data/upgrades.js';

export const ERRANDS = {
  parcel: ['丢失的快递','取回包裹，再送到纸箱','每人一次指定流派找货（购买需付费）'],
  fish: ['贪吃的小猫','依次找到三条小鱼干','每人最大生命 +5'],
  guard: ['猫娘的勇气','在标记圈中累计坚守 12 秒','每人获得一次稀有升级'],
  escort: ['护送小小猫娘','带小小猫娘走过三处路标，在每处停留 2 秒','本局小小猫娘伤害 +50%'],
  hunt: ['危险采购','击败带标记的精英','每人下家店免费刷新一次，首次普通购买九折'],
};

export function offeredErrand(seed, waveIndex) {
  const i = [3,7,13].indexOf(waveIndex);
  if (i < 0) return null;
  return new RNG(seed ^ 0x317aa).shuffle(Object.keys(ERRANDS))[i];
}

// 从玩家出发沿无障碍线段设置路标，保证可以原路抵达。
export function beginErrand(g) {
  const w=g.world, id=g._pendingErrand ?? g.shop.order;
  w.errand=null;
  if (!Object.hasOwn(ERRANDS,id)) return;
  if (w.waveConfig?.isBoss || w.terrain?.maze || w.specialWave) {
    g._pendingErrand=id;
    g.ui.toast('委托顺延至下个普通地图','good');
    return;
  }
  g._pendingErrand=null;
  g.shop.order=id;
  const rng = new RNG(g.rng.seed ^ (g.waveIndex * 311));
  const points=[];
  const need = id==='fish' || id==='escort' ? 3 : 1;
  let start=g.player;
  for (let n=0;n<need;n++) {
    let point;
    for (let i=0;i<48 && !point;i++) {
      const a=rng.next()*Math.PI*2, len=i<24?420:180;
      for (let d=12;d<=len;d+=12) {
        const x=start.x+Math.cos(a)*d,y=start.y+Math.sin(a)*d;
        if (Math.max(Math.abs(x),Math.abs(y))>w.halfSize-60 || w.isBlocked(x,y,24)) break;
        if (d===len && !['lava','poison'].includes(w.hazards && hazardAt(w.hazards,x,y,16)?.k)) point={x,y};
      }
    }
    if (!point) { g.ui.toast('附近没有安全路线，委托取消，无惩罚'); return; }
    points.push(point); start=point;
  }
  if (id==='parcel') points.push({x:g.player.x,y:g.player.y});
  const q=w.errand={id,points,stage:0,time:0};
  if (id==='hunt') {
    const e=rng.pick(getEliteEnemies());
    q.target=e && w.spawnEnemyById(e.id,start.x,start.y);
    if (!q.target) { w.errand=null; return; }
    q.target.errandTarget=true;
  }
  g.ui.toast(`${ERRANDS[id][0]} · ${ERRANDS[id][1]}`,'good',4800);
}

export function tickErrand(g, dt) {
  const w=g.world, q=w.errand;
  if (!q || dt<=0) return;
  const pos=q.target ?? q.points[q.stage];
  const inside=w.players().some(p=>!p.downed && !p.dead && (p.x-pos.x)**2+(p.y-pos.y)**2 <= (q.id==='guard'?120:62)**2);
  if (q.id==='hunt') {
    if (!q.target.errandKilled) return;
  } else {
    if (!inside) { if (q.id==='escort') q.time=0; return; }
    if (q.id==='escort' && w.pet && (w.pet.x-pos.x)**2+(w.pet.y-pos.y)**2>120**2) return;
    q.time+=dt;
    if (q.id==='guard' && q.time<12 || q.id==='escort' && q.time<2) return;
    q.time=0;
    if (++q.stage<q.points.length) {
      w.fx.sparkle(pos.x,pos.y,'#ffbf58',10);
      g.ui.toast(q.id==='parcel'?'拿到了！送回纸箱吧':`路标 ${q.stage} / ${q.points.length}`,'good');
      return;
    }
  }
  w.errand=null;
  const gains=[];
  for (const p of w.players()) {
    if (q.id==='parcel') p.findTicket=true;
    if (q.id==='fish') { p.stats.addFlat('maxHp',5); p._refreshMaxHp(); }
    if (q.id==='hunt') p.huntReward=true;
    if (q.id==='guard') {
      const [u]=rollUpgrades(g.rng,p.upgradesTaken,1,{level:p.level,luck:p.stats.values.luck,forceRarity:'rare'});
      if (u) { p.applyUpgrade(u); gains.push(u.name); }
    }
  }
  if (q.id==='escort') g.player.boons.petDmg*=1.5;
  g.ui.toast(`委托完成！${ERRANDS[q.id][2]} ${gains.join('、')}`,'good',4500);
}

export function drawErrand(ctx,w,cam) {
  const q=w.errand;
  if (!q) return;
  const target=q.target ?? q.points[q.stage];
  const dx=target.x-cam.cx,dy=target.y-cam.cy;
  const k=Math.min(1,Math.max(60,cam.viewW/2-90)/Math.max(1,Math.abs(dx)),Math.max(60,cam.viewH/2-100)/Math.max(1,Math.abs(dy)));
  ctx.save();
  ctx.translate(cam.cx+dx*k,cam.cy+dy*k);
  ctx.strokeStyle='#ffd666'; ctx.lineWidth=3;
  ctx.fillStyle='rgba(255,205,72,.11)';
  ctx.beginPath(); ctx.arc(0,0,k<1?18:q.id==='guard'?120:46,0,Math.PI*2); ctx.fill(); ctx.stroke();
  if (k<1) {
    ctx.save(); ctx.rotate(Math.atan2(dy,dx)); ctx.fillStyle='#ffd666';
    ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(-8,9);ctx.lineTo(-8,-9);ctx.fill();ctx.restore();
  }
  const label=q.id==='parcel'?(q.stage?'送回纸箱':'取包裹'):q.id==='guard'?`坚守 ${Math.ceil(12-q.time)}s`:
    q.id==='hunt'?'悬赏精英':q.id==='escort'?`护送 ${q.stage+1}/3 · ${Math.ceil(2-q.time)}s`:`小鱼干 ${q.stage+1}/3`;
  ctx.textAlign='center';ctx.font='bold 15px sans-serif';ctx.fillStyle='#ffed91';ctx.strokeStyle='#4c3154';
  ctx.strokeText(label,0,-30);ctx.fillText(label,0,-30);ctx.restore();
}
