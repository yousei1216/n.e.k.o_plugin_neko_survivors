const fights = new Set(['playing','flandre','halloween','remilia','vergil','soul5']);

export function installTouch(game) {
  const {input} = game;
  const canvas = document.getElementById('game');
  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.hidden = true;
  root.innerHTML = `<div class="move-pad" hidden><i></i></div>
    <button class="touch-pause" aria-label="暂停">Ⅱ</button>
    <div class="touch-actions"><button data-key="ShiftLeft">慢移</button>
    <button data-key="Space">清弹</button><button data-key="KeyQ">自动升级</button></div>`;
  document.body.append(root);
  const pad = root.querySelector('.move-pad');
  const slow = root.querySelector('[data-key="ShiftLeft"]');
  const clear = root.querySelector('[data-key="Space"]');
  const level = root.querySelector('[data-key="KeyQ"]');
  let move, aim, lastState;
  function release() {
    move = aim = null;
    input.touchAxis = null;
    input.mouse.down = false;
    input.keys.delete('ShiftLeft');
    pad.hidden = true;
  }
  function fit() {
    release();
    // 战场留出视野，菜单按设备实际宽度排版。
    const scale = Math.min(1, Math.max(innerWidth,innerHeight)/1100, Math.min(innerWidth,innerHeight)/570);
    canvas.style.width = canvas.style.height = `${100/scale}%`;
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform = `scale(${scale})`;
    game._onResize();
  }
  document.documentElement.classList.add('touch-ui');
  fit();
  window.addEventListener('resize',fit);
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) {
      release();
      if (fights.has(game.state)) game._pause();
    }
  });
  function drag(e) {
    if (move?.id === e.pointerId) {
      const x = e.clientX-move.x, y = e.clientY-move.y;
      const d = Math.hypot(x,y);
      const k = Math.min(1,35/(d||1));
      pad.firstChild.style.transform = `translate(${x*k}px,${y*k}px)`;
      input.touchAxis = d < 6 ? null : {x:x/d,y:y/d};
    } else if (aim === e.pointerId) {
      input._onMouseMove(e);
      input.mouse.down = true;
    }
  }
  canvas.addEventListener('pointerdown', e=>{
    if (root.hidden || e.pointerType==='mouse') return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    if (!move && (e.clientX < innerWidth*0.56 || innerHeight>innerWidth)) {
      move = {id:e.pointerId,x:e.clientX,y:e.clientY};
      pad.hidden = false;
      pad.style.left = `${move.x}px`;
      pad.style.top = `${move.y}px`;
    } else if (aim == null) aim = e.pointerId;
    drag(e);
  });
  canvas.addEventListener('pointermove',drag);
  canvas.addEventListener('lostpointercapture',e=>{
    if (move?.id===e.pointerId) { move=null; input.touchAxis=null; pad.hidden=true; }
    if (aim===e.pointerId) { aim=null; input.mouse.down=false; }
  });
  root.querySelector('.touch-pause').onclick = ()=>input.justPressed.add('Escape');
  level.onclick = ()=>input.justPressed.add('KeyQ');
  clear.onclick = ()=>input.justPressed.add('Space');
  slow.onpointerdown = e=>{ slow.setPointerCapture(e.pointerId); input.keys.add('ShiftLeft'); };
  slow.onlostpointercapture = ()=>input.keys.delete('ShiftLeft');
  return () => {
    if (lastState===game.state) return;
    lastState=game.state;
    release();
    root.hidden=!fights.has(lastState);
    level.hidden=lastState!=='playing';
    slow.hidden=lastState==='playing';
    clear.hidden=!['flandre','remilia'].includes(lastState);
  };
}
