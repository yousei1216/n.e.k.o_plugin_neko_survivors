import { ROUTES, PAIRS, PACTS } from '../data/builds.js';
import { weaponArch } from '../data/archetypes.js';
import { applyIgnite, applyChill, applySlow } from './status.js';

export function rebuild(p) {
  const counts = {}, mods = {}, pairs = new Set();
  function add(values) {
    for (const [key, v] of Object.entries(values || {})) mods[key] = (mods[key] || 0) + v;
  }
  for (const w of p.weapons) {
    const type = weaponArch(w.def);
    counts[type] = (counts[type] || 0) + 1;
    if (w.def.kind === 'melee') counts.melee = (counts.melee || 0) + 1;
  }
  for (const [type, n] of Object.entries(counts)) {
    ROUTES[type]?.forEach(([, bonus], i) => { if (n >= (i + 1) * 2) add(bonus); });
  }
  for (const [a,b,,,bonus] of PAIRS) {
    if (counts[a] >= 2 && counts[b] >= 2) { pairs.add(`${a}:${b}`); add(bonus); }
  }
  if (p.pact === 'night') add({critDamage:150});
  p.routes = counts;
  p.pairs = pairs;
  p.stats.equipment = mods;
  p.stats.dirty = true;
}

export function signPact(p, id) {
  if (p.pact || !PACTS.some(c => c.id === id) || (id === 'crown' && p.weapons.length > 3)) return false;
  p.pact = id;
  if (id === 'heart') {
    p.boons.lethal += 2;
    p.stats.addCurse('maxHp', 0.35);
    p._refreshMaxHp();
  }
  rebuild(p);
  return true;
}

export function resetCombat(p) {
  p.recentHits = [];
  p.waveReport=null;
  p.downAt=null;
  p.boxShield = 0;
  p.effects = { still: 0, moving: 0, crits: 0, hits: 0, rescue: 0, box: 0, dash: false,
    nextCrit: false, pulse: 0, ignite: 8, frost: 12, fort: 12, quake: 0, shock: 0, volley: 0, leech: 0 };
  for (const w of p.weapons) w.waveStats = { damage: 0, boss: 0, kills: 0 };
}

export function recordHit(p, amount, kind) {
  if (amount <= 0 || !p.effects) return;
  p.recentHits.push({ t: p.timeAlive, amount, kind });
  if (p.recentHits.length > 12) p.recentHits.shift();
  if (p.hasItem('defiant_cat')) p.effects.nextCrit = true;
}

export function strikeMultiplier(p, weapon, target) {
  if (!weapon) return 1;
  let mul = p.pact === 'bell' ? 1.5 : p.pact === 'crown' ? 1 + (6 - p.weapons.length) * 0.35 : 1;
  if (p.hasItem?.('sour_milk')) mul *= 1 + 0.6 * Math.max(0, 1 - p.hp / p.maxHp);
  if (p.hasItem?.('cat_territory')) mul *= 1 + Math.min(0.3, (p.effects?.still || 0) * 0.06);
  if (p.hasItem?.('last_lamp') && p.world?.lastSeconds) mul *= 1.4;
  if (p.routes?.precision >= 6 && (target.x-p.x)**2 + (target.y-p.y)**2 > 90000) mul *= 1.6;
  if (p.routes?.ranged>=6 && weapon.def?.behavior==='beam') mul *= 1.35;
  if (p.routes?.chain>=6 && ['bounce','nova'].includes(weapon.def?.behavior)) mul *= 1.35;
  if (p.pairs?.has('homing:chain') && ['homing','chain'].includes(weaponArch(weapon.def))) mul *= 1.3;
  return mul;
}

// 衍生伤害只做扣血和归属结算，不能再触发暴击、吸血或第二次爆炸。
function burst(world, p, w, origin, radius, dmg, color) {
  world.fx?.nova?.(origin.x, origin.y, radius, color, {player:true});
  for (const e of world.grid.query(origin.x, origin.y, radius, [])) {
    if (e.isEnemy && !e.dead) world.dealDotDamage(p, w, e, dmg, color, true);
  }
}

export function onElementKill(world,p,w,e,dealt) {
  const r=p.routes;
  if (!r || !w?.def || e.isChest) return;
  if (r.fire >= 4 && e.st?.burnT > 0) burst(world,p,w,e,90,dealt*0.7,'#ff914c');
  if (r.ice >= 4 && e.st?.frozenT > 0) {
    for (let i=0;i<6;i++) world.spawnBullet({x:e.x,y:e.y,angle:i*Math.PI/3,range:180,speed:380,
      ownerPlayer:p,owner:w,color:'#8edafa',damage:dealt*0.4,behavior:'shot',shard:true});
  }
}

export function onStrike(world, p, w, e, dealt, crit, killed) {
  const r = p.routes, s = p.effects, mix = p.pairs;
  if (!s || !w?.def || e.isChest || !r || !dealt) return;
  const def = w.def;
  if (killed) onElementKill(world,p,w,e,dealt);
  if (crit && r.crit >= 6 && ++s.crits % 4 === 0) world.dealDotDamage(p,w,e,dealt);
  if (crit && mix.has('sweep:crit') && s.leech <= 0) { p.heal(1); s.leech = 0.6; }
  if (def.kind === 'melee') {
    if (r.sweep >= 6 && ++s.hits % 5 === 0) p.heal(2);
    if (r.quake >= 6 && s.quake <= 0) { s.quake=3; burst(world,p,w,p,220,dealt,'#fed068'); }
    if (mix.has('melee:turret') && s.volley <= 0) {
      const t = world.turrets.items.find(t => !t.dead && !t.cooling && t.ownerPlayer === p && t.cooldown > 0);
      if (t) { t.cooldown = 0; s.volley = 1; }
    }
  }
  if (r.homing >= 6 && weaponArch(def) === 'homing' && s.shock <= 0) {
    s.shock=0.5; burst(world,p,w,e,120,dealt*0.65,'#e29aff');
  }
  if (e.dead) return;
  if (mix.has('turret:ice') && def.kind === 'turret') applyChill(e,20,{player:p,weapon:w},world);
  if (mix.has('chain:fire') && weaponArch(def) === 'chain') applyIgnite(e,dealt*0.2,3,{player:p,weapon:w});
  const tongue = p.hasItem('steam_tongue'), steam = mix.has('fire:ice');
  if ((steam || tongue) && def.ignite && e.st?.frozenT > 0 && !(e.st.steamCd > 0)) {
    e.st.frozenT = 0;
    e.st.steamCd = 2;
    burst(world,p,w,e,90,dealt*(steam && tongue ? 2.25 : 1.5),'#b5f7ff');
  }
}

function link(world, p, other, electric) {
  const d2 = (other.x-p.x)**2 + (other.y-p.y)**2;
  if (electric ? d2 > 420**2 : d2 <= 240**2) return;
  world.fx?.beam?.(p.x,p.y,other.x,other.y,3,electric?'#89e9ff':'#ff9cd9',{player:true});
  for (const e of world.queryCapsule(p.x,p.y,other.x,other.y,6)) {
    if (electric) world.dealDotDamage(p.ownerPlayer,p.weapon,e,Math.max(1,p.def.damage*p.damageMul*0.25),'#89e9ff');
    else if (!e.boss && !e.midboss && !e.elite && !(e.st?.yarnCd > 0)) {
      applySlow(e,0.75,1);
      e.st.yarnCd=3;
    }
  }
}

export function tickBuild(p, world, dt) {
  const s = p.effects, r = p.routes;
  if (!s || dt <= 0 || p.dead || p.downed) return;
  for (const key of ['rescue','box','quake','shock','volley','leech']) if (s[key]>0) s[key]-=dt;
  s.still = p.isMoving ? 0 : s.still+dt;
  s.moving = p.isMoving ? s.moving+dt : 0;
  if (p.hasItem('paw_spring') && s.moving >= 4) s.dash=true;
  if (p.hasItem('spare_box') && s.still >= 1.2 && s.box <= 0) {
    p.boxShield = p.maxHp * 0.08; s.box = 8;
    world.fx?.ring?.(p.x,p.y,34,'#86e4ed');
  }
  if (s.moving >= 0.8) p.boxShield = 0;
  if (p.hasItem('sour_milk') && p.hp > 1) p.hp = Math.max(1,p.hp - dt*p.maxHp*0.008);
  if (r.fire >= 6 && (s.ignite-=dt)<=0) {
    s.ignite=8;
    for (const e of world.enemies.items) {
      if (e.dead || !(e.st?.burnT>0) || e.st.burnSrc?.player !== p) continue;
      const dmg=e.st.burnT*e.st.burnDps;
      world.dealDotDamage(p,e.st.burnSrc.weapon,e,dmg);
      e.st.burnT=0;
    }
  }
  if (r.ice >= 6 && (s.frost-=dt)<=0) {
    s.frost=12;
    world.fx.nova(p.x,p.y,300,'#92daff',{player:true});
    for (const e of world.grid.query(p.x,p.y,300,[])) if (e.isEnemy && !e.dead) applyChill(e,100,{player:p},world);
  }
  if (r.turret >= 6 && (s.fort-=dt)<=0) {
    s.fort=12;
    const w=p.weapons.find(w=>w.def.kind==='turret');
    if (w) world.turrets.fortify(w,p);
  }
  if ((s.pulse-=dt)>0) return;
  s.pulse=0.25;
  if (p.hasItem('sister_yarn')) {
    // 只牵一条线；最近的队友在身边时，仍可连到远处的队友。
    const party=world.players();
    const other=party.length===1 ? world.pet : party.find(q=>q && q!==p && !q.dead && !q.downed &&
      (q.x-p.x)**2+(q.y-p.y)**2>240**2);
    if (other) link(world,p,other,false);
  }
  if (r.turret >= 4) {
    let prev;
    for (const t of world.turrets.items) if (!t.dead && t.ownerPlayer===p) {
      if (prev) link(world,prev,t,true);
      prev=t;
    }
  }
}
