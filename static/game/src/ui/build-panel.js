import { ROUTES, PAIRS, PACTS } from '../data/builds.js';
import { ARCH_LABEL, weaponArch } from '../data/archetypes.js';
import { ERRANDS } from '../systems/errands.js';
import { getWeapon } from '../data/weapons.js';

const label = id => id==='melee' ? '任意近战' : ARCH_LABEL[id];
const names = Object.keys(ROUTES);
const num = n => Math.round(n*10)/10;

export function buildPanel(p) {
  const r=p.routes || {};
  const current=names.filter(id=>r[id]).map(id=>`${label(id)} ${r[id]}`).join(' · ');
  const pact=PACTS.find(c=>c.id===p.pact);
  return `<details class="build-book">
    <summary>武器羁绊　${current || '暂无武器'} ${p.pairs?.size ? ` · 混搭 ×${p.pairs.size}` : ''}</summary>
    <p>每把武器计 1 件，2 / 4 / 6 件效果累加。合成、换购后按实际持有数量重算。</p>
    ${names.map(id=>`<div class="route-line"><b>${label(id)} · ${r[id]||0}</b>
      ${ROUTES[id].map(([text],i)=>`<span class="${r[id]>=(i+1)*2?'lit':''}">${2*(i+1)}　${text}</span>`).join('')}</div>`).join('')}
    <h4>混搭 · 两系各 2 件</h4>
    ${PAIRS.map(([a,b,name,effect])=>`<div class="mix-line ${p.pairs?.has(`${a}:${b}`)?'lit':''}">
      <b>${name}</b> ${label(a)} + ${label(b)}　${effect}</div>`).join('')}
  </details>${pact?`<div class="signed-pact">${pactIcon(pact)}<b>${pact.name}</b>　${pact.gain} · ${pact.cost}</div>`:''}`;
}

export function damagePanel(p) {
  const rows=p.waveReport ?? p.weapons.map(w=>({id:w.def.id,level:w.level,...w.waveStats}));
  const total=rows.reduce((sum,w)=>sum+(w.damage||0),0);
  return `<details class="build-book"><summary>武器战报　${p.waveReport?'上波':'本波'}有效伤害 ${Math.round(total).toLocaleString()}</summary>
    <div class="report-row"><b>武器</b><b>伤害</b><b>占比</b><b>击杀</b><b>首领伤害</b></div>
    ${rows.map(s=>`<div class="report-row"><span>${getWeapon(s.id)?.name ?? '未知'} Lv.${Number(s.level)}</span><span>${Math.round(s.damage||0)}</span>
      <span>${total?Math.round((s.damage||0)*100/total):0}%</span><span>${Number(s.kills)||0}</span><span>${Math.round(s.boss||0)}</span></div>`
    ).join('')}<p>按武器有效伤害计算占比，不含过量伤害、宝箱与宠物。</p></details>`;
}

export function combinePreview(p, def, target, consume) {
  const existing=p.findWeapons(target.id)[0];
  const before=p.routes[weaponArch(def)] ?? 0;
  const same=weaponArch(def)===weaponArch(target);
  const after=before-consume+Number(!existing && same);
  const level=existing ? existing.level+1 : 1;
  return `${target.name} Lv.${level} · ${label(weaponArch(def))} ${before} → ${after} 件`+
    (Math.floor(after/2)<Math.floor(before/2) ? '（羁绊降档）' : '');
}

export function stallPanel(p,shop,errand,route,replace) {
  const pact=shop.pactPrice && !p.pact ? `<details class="build-book pact-stall"><summary>诅咒商人 · ${shop.pactPrice} 材料　仅对自己生效，本局限签一份</summary>
    ${PACTS.map(c=>`<div class="pact-row"><div>${pactIcon(c)}<b>${c.name}</b>　${c.gain}<br><span>${c.cost}</span></div>
      <button class="btn small" data-pact="${c.id}" ${p.materials<shop.pactPrice || (c.id==='crown' && p.weapons.length>3)?'disabled':''}>签约</button></div>`).join('')}
    </details>`:'';
  const [name,task,reward]=ERRANDS[errand]||[];
  const job=name?`<div class="job-row"><div><b>小小猫娘委托 · ${name}</b>　${task}<br>完成：${reward} · 失败无惩罚</div>
    <button class="btn small ${shop.order?'':'primary'}" data-job>${shop.order?'已接 · 取消':'接受委托'}</button></div>`:'';
  const q=shop.tradeQuote(p,route,replace);
  const trade=q ? `<details class="build-book"><summary>${p.findTicket?'快递奖励 · 指定流派':'换个路子 · 每店一次'}　${q.def.name} · ${label(weaponArch(q.def))}</summary>
    <p>${q.def.name} · ${q.def.desc}</p>
    <div class="trade-row">${p.findTicket?`<select data-route aria-label="指定流派">${names.map(id=>`<option value="${id}" ${route===id?'selected':''}>${label(id)}</option>`).join('')}</select>`:''}
    ${p.hasWeaponSlot?'':`<select data-replace aria-label="要换出的武器"><option value="-1">选择换出的武器</option>${p.weapons.map((w,i)=>`<option value="${i}" ${i===replace?'selected':''}>${i+1}. ${w.def.name} Lv.${w.level}（抵 ${shop.sellValue(w)}）</option>`).join('')}</select>`}
    <span>售价 ${q.price} − 抵扣 ${q.refund}</span>
    <button class="btn small primary" data-trade ${q.allowed?'':'disabled'}>${p.hasWeaponSlot?'购买':'换购'} · ${q.net<0?'返':'付'} ${Math.abs(q.net)}</button></div></details>`:'';
  return `${job}${pact}${trade}${p.creditDebt>0?`<div class="signed-pact">个人赊账待还 ${num(p.creditDebt)} 材料（含手续费）</div>`:''}`;
}

function pactIcon(pact) {
  return `<i class="pact-icon" aria-hidden="true" data-sprite="reward:pact_${pact.id}"></i>`;
}
