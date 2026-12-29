(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = 1200, H = 700;

  const board = { x:40, y:95, cols:10, rows:20, cell:26, grid:Array.from({length:20},()=>Array(10).fill(null)) };
  const arena = { x:340, y:95, w:520, h:520 };
  const side = { x:890, y:95, w:270, h:520 };
  const colors = ['#55e5dc','#ffcf57','#ff5a36','#8b7cf6','#72bb72','#f28bb8','#62a7ff'];
  const shapes = [
    [[1,1,1,1]], [[1,1],[1,1]], [[0,1,0],[1,1,1]], [[1,0,0],[1,1,1]],
    [[0,0,1],[1,1,1]], [[0,1,1],[1,1,0]], [[1,1,0],[0,1,1]]
  ];

  let running=false, paused=false, gameOver=false, score=0, lines=0, level=1;
  let dropTimer=0, piece=null, nextPiece=null, shake=0;
  let platforms=[], coins=[], particles=[], flashes=[];
  let keys={}, last=0;

  const player = {x:arena.x+250,y:arena.y+arena.h-24,w:18,h:26,vx:0,vy:0,onGround:false,face:1,coyote:0};

  function randomPiece(){ const id=Math.floor(Math.random()*shapes.length); return {id, shape:shapes[id].map(r=>r.slice()), x:4, y:-1, color:colors[id]}; }
  function spawnPiece(){ piece=nextPiece||randomPiece(); nextPiece=randomPiece(); piece.x=Math.floor((board.cols-piece.shape[0].length)/2); piece.y=-1; if(collides(piece,0,0)){ endGame(false); } }

  function collides(p,dx=0,dy=0,shape=p.shape){
    for(let y=0;y<shape.length;y++) for(let x=0;x<shape[y].length;x++) if(shape[y][x]){
      const bx=p.x+x+dx, by=p.y+y+dy;
      if(bx<0||bx>=board.cols||by>=board.rows) return true;
      if(by>=0&&board.grid[by][bx]) return true;
    } return false;
  }
  function rotate(){
    if(!piece||paused||gameOver)return;
    const rotated=piece.shape[0].map((_,i)=>piece.shape.map(r=>r[i]).reverse());
    for(const kick of [0,-1,1,-2,2]) if(!collides(piece,kick,0,rotated)){ piece.shape=rotated; piece.x+=kick; return; }
  }
  function move(dx){ if(piece&&!paused&&!gameOver&&!collides(piece,dx,0)) piece.x+=dx; }
  function hardDrop(){ if(!piece||paused||gameOver)return; let n=0; while(!collides(piece,0,1)){ piece.y++; n++; } score+=n*2; lockPiece(); }
  function softDrop(){ if(!piece||paused||gameOver)return; if(!collides(piece,0,1)){piece.y++; score+=1;}else lockPiece(); }

  function lockPiece(){
    for(let y=0;y<piece.shape.length;y++) for(let x=0;x<piece.shape[y].length;x++) if(piece.shape[y][x]){
      const bx=piece.x+x, by=piece.y+y;
      if(by<0){ endGame(false); return; }
      board.grid[by][bx]={color:piece.color, just:false};
    }
    clearLines(); spawnPiece();
  }
  function clearLines(){
    let cleared=[];
    for(let y=board.rows-1;y>=0;y--) if(board.grid[y].every(Boolean)){
      cleared.push(y);
      board.grid.splice(y,1); board.grid.unshift(Array(board.cols).fill(null)); y++;
    }
    if(cleared.length){
      lines+=cleared.length; score+=[0,100,300,500,800][cleared.length]*level;
      level=1+Math.floor(lines/5);
      for(let i=0;i<cleared.length;i++) addPlatform();
      shake=10;
      updateHud();
    }
  }
  function addPlatform(){
    const n=platforms.length;
    const y=arena.y+arena.h-30-n*68;
    const x=arena.x+22+(n%2)*18;
    platforms.push({x,y,width:arena.w-44,height:24,phase:n});
    const coinX=arena.x+arena.w/2+(n%2?95:-95);
    coins.push({x:coinX,y:y-28,r:10,got:false,phase:n});
    bursts(coinX,y-25,'#ffcf57',18);
  }

  function reset(){
    board.grid=Array.from({length:20},()=>Array(10).fill(null));
    score=0; lines=0; level=1; platforms=[]; coins=[]; particles=[]; flashes=[];
    player.x=arena.x+40; player.y=arena.y+arena.h-player.h; player.vx=0; player.vy=0;
    nextPiece=randomPiece(); spawnPiece(); updateHud();
  }
  function start(){ reset(); running=true; paused=false; gameOver=false; document.querySelectorAll('.overlay').forEach(o=>o.classList.remove('visible')); }
  function endGame(won){ running=false; gameOver=true; document.getElementById('endTitle').textContent=won?'SKYLINE CAPTURED':'STACK LIMIT'; document.getElementById('endText').textContent=won?'Every block became a way forward.':'The Tetris stack reached the top.'; document.getElementById('gameOverOverlay').classList.add('visible'); }
  function togglePause(){ if(!running)return; paused=!paused; document.getElementById('pauseOverlay').classList.toggle('visible',paused); }
  function updateHud(){ document.getElementById('score').textContent=String(score).padStart(6,'0'); document.getElementById('lines').textContent=String(lines).padStart(2,'0'); }

  function updatePlayer(dt){
    const left=keys.a||keys.arrowleft, right=keys.d||keys.arrowright;
    if(left){player.vx-=0.9*dt; player.face=-1;} else if(right){player.vx+=0.9*dt; player.face=1;} else player.vx*=Math.pow(.78,dt);
    player.vx=Math.max(-5.2,Math.min(5.2,player.vx));
    if((keys.w||keys[' '])&&player.onGround){ player.vy=-10.8; player.onGround=false; keys.w=false; keys[' ']=false; bursts(player.x+player.w/2,player.y+player.h,'#55e5dc',6); }
    player.vy+=0.55*dt; player.vy=Math.min(12,player.vy);

    player.x+=player.vx*dt;
    if(player.x<arena.x) {player.x=arena.x; player.vx*=-.25;} 
    if(player.x+player.w>arena.x+arena.w) {player.x=arena.x+arena.w-player.w; player.vx*=-.25;}

    player.onGround=false;
    const previousBottom=player.y+player.h-player.vy*dt;
    player.y+=player.vy*dt;
    const surfaces=[{x:arena.x,y:arena.y+arena.h,width:arena.w,height:12},...platforms];
    for(const s of surfaces){
      if(player.vy>=0 && player.x+player.w>s.x+3 && player.x<s.x+s.width-3){
        const top=s.y;
        if(previousBottom<=top+5&&player.y+player.h>=top){
          player.y=top-player.h; player.vy=0; player.onGround=true;
        }
      }
    }
    if(player.y>arena.y+arena.h+80){
      player.x=arena.x+40; player.y=arena.y+arena.h-player.h; player.vx=0; player.vy=0;
    }
    for(const c of coins) if(!c.got){
      const cx=c.x, cy=c.y;
      if(player.x+player.w>cx-c.r&&player.x<cx+c.r&&player.y+player.h>cy-c.r&&player.y<cy+c.r){
        c.got=true; score+=250; updateHud(); bursts(cx,cy,'#ffcf57',24);
        if(coins.every(q=>q.got)&&coins.length>=5) setTimeout(()=>endGame(true),350);
      }
    }
  }

  function bursts(x,y,color,n){ for(let i=0;i<n;i++){ particles.push({x,y,vx:(Math.random()-0.5)*7,vy:(Math.random()-0.8)*7,color,life:30+Math.random()*20,max:50,size:2+Math.random()*4}); } }
  function updateParticles(dt){ for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.12*dt;p.life-=dt;} particles=particles.filter(p=>p.life>0); shake=Math.max(0,shake-dt); }

  function update(dt){
    if(!running||paused||gameOver)return;
    if(piece){
      dropTimer+=dt*16.67;
      const interval=Math.max(170,800-level*55);
      if(dropTimer>=interval){ if(!collides(piece,0,1))piece.y++;else lockPiece(); dropTimer=0; }
    }
    updatePlayer(dt); updateParticles(dt);
  }

  function draw(){
    ctx.save();
    if(shake>0) ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake);
    ctx.fillStyle='#ede9df'; ctx.fillRect(0,0,W,H);
    drawGrid(); drawBoard(); drawArena(); drawSide(); drawParticles();
    ctx.restore();
  }
  function drawGrid(){
    ctx.strokeStyle='rgba(16,19,24,.045)'; ctx.lineWidth=1;
    for(let x=0;x<W;x+=20){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
    for(let y=0;y<H;y+=20){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  }
  function drawBoard(){
    ctx.fillStyle='#161a20'; ctx.fillRect(board.x-8,board.y-8,board.cols*board.cell+16,board.rows*board.cell+16);
    ctx.strokeStyle='rgba(255,255,255,.08)'; ctx.lineWidth=1;
    for(let y=0;y<board.rows;y++) for(let x=0;x<board.cols;x++){
      const px=board.x+x*board.cell, py=board.y+y*board.cell;
      ctx.strokeRect(px+.5,py+.5,board.cell-1,board.cell-1);
      if(board.grid[y][x]) drawBlock(px+2,py+2,board.cell-4,board.cell-4,board.grid[y][x].color);
    }
    if(piece) for(let y=0;y<piece.shape.length;y++) for(let x=0;x<piece.shape[y].length;x++) if(piece.shape[y][x]){
      const bx=piece.x+x, by=piece.y+y; if(by>=0) drawBlock(board.x+bx*board.cell+2,board.y+by*board.cell+2,board.cell-4,board.cell-4,piece.color);
    }
    ctx.fillStyle='#ede9df'; ctx.font='500 10px DM Mono'; ctx.fillText('TETRIS // MATRIX',board.x,board.y-18);
  }
  function drawBlock(x,y,w,h,color){
    ctx.fillStyle=color; ctx.fillRect(x,y,w,h);
    ctx.fillStyle='rgba(255,255,255,.35)'; ctx.fillRect(x,y,w,3); ctx.fillRect(x,y,3,h);
    ctx.fillStyle='rgba(0,0,0,.16)'; ctx.fillRect(x+w-4,y+4,4,h-4); ctx.fillRect(x+4,y+h-4,w-4,4);
  }
  function drawArena(){
    ctx.save(); ctx.beginPath(); ctx.rect(arena.x,arena.y,arena.w,arena.h); ctx.clip();
    ctx.fillStyle='#20252b'; ctx.fillRect(arena.x,arena.y,arena.w,arena.h);
    ctx.strokeStyle='rgba(85,229,220,.09)';
    for(let y=arena.y;y<arena.y+arena.h;y+=34){ctx.beginPath();ctx.moveTo(arena.x,y);ctx.lineTo(arena.x+arena.w,y);ctx.stroke();}
    ctx.fillStyle='#55e5dc'; ctx.fillRect(arena.x,arena.y+arena.h-12,arena.w,12);
    ctx.fillStyle='rgba(85,229,220,.12)'; ctx.fillRect(arena.x,arena.y+arena.h-18,arena.w,3);
    for(const p of platforms){
      ctx.fillStyle='#55e5dc'; ctx.fillRect(p.x,p.y,p.width,p.height);
      ctx.fillStyle='rgba(255,255,255,.55)'; ctx.fillRect(p.x,p.y,p.width,3);
      for(let x=p.x+8;x<p.x+p.width;x+=26){ctx.fillStyle='rgba(16,19,24,.18)';ctx.fillRect(x,p.y+7,2,p.height-10);}
    }
    for(const c of coins) if(!c.got){
      ctx.save();ctx.translate(c.x,c.y);ctx.rotate(performance.now()/500+c.phase);ctx.fillStyle='#ffcf57';ctx.fillRect(-8,-8,16,16);ctx.strokeStyle='#fff4c7';ctx.lineWidth=3;ctx.strokeRect(-11,-11,22,22);ctx.restore();
    }
    drawPlayer(); ctx.restore();
    ctx.strokeStyle='#161a20';ctx.lineWidth=2;ctx.strokeRect(arena.x,arena.y,arena.w,arena.h);
    ctx.fillStyle='#ede9df';ctx.font='500 10px DM Mono';ctx.fillText('SKYLINE // LIVE',arena.x,arena.y-18);
  }
  function drawPlayer(){
    ctx.save(); ctx.translate(player.x,player.y);
    ctx.fillStyle='#ff5a36'; ctx.fillRect(0,7,player.w,player.h-7);
    ctx.fillStyle='#ede9df'; ctx.fillRect(player.face>0?12:2,10,4,4);
    ctx.fillStyle='#101318'; ctx.fillRect(player.face>0?14:4,11,2,2);
    ctx.fillStyle='#ff5a36'; ctx.fillRect(player.face>0?-4:player.w,11,4,7);
    ctx.fillStyle='#101318'; ctx.fillRect(2,player.h-3,5,3);ctx.fillRect(player.w-7,player.h-3,5,3);
    ctx.restore();
  }
  function drawSide(){
    ctx.fillStyle='#161a20';ctx.fillRect(side.x,side.y,side.w,side.h);
    ctx.fillStyle='#ede9df';ctx.font='500 10px DM Mono';ctx.fillText('NEXT // 01',side.x+20,side.y+28);
    if(nextPiece){
      const scale=28, ox=side.x+136-(nextPiece.shape[0].length*scale)/2, oy=side.y+100-(nextPiece.shape.length*scale)/2;
      for(let y=0;y<nextPiece.shape.length;y++)for(let x=0;x<nextPiece.shape[y].length;x++)if(nextPiece.shape[y][x])drawBlock(ox+x*scale+2,oy+y*scale+2,scale-4,scale-4,nextPiece.color);
    }
    ctx.fillStyle='#ede9df';ctx.font='500 10px DM Mono';ctx.fillText('SIGNALS',side.x+20,side.y+190);
    const total=coins.length||5, got=coins.filter(c=>c.got).length;
    ctx.fillStyle='#343941';ctx.fillRect(side.x+20,side.y+205,side.w-40,8);
    ctx.fillStyle='#ffcf57';ctx.fillRect(side.x+20,side.y+205,(side.w-40)*(coins.length?got/5:0),8);
    ctx.font='700 24px Space Grotesk';ctx.fillText(String(got).padStart(2,'0')+' / 05',side.x+20,side.y+250);
    ctx.font='500 10px DM Mono';ctx.fillStyle='#aeb4b8';ctx.fillText('CONTROLS',side.x+20,side.y+330);
    ctx.fillStyle='#ede9df';ctx.fillText('TETRIS  ← ↓ →   Z/↑   SPACE',side.x+20,side.y+355);
    ctx.fillText('PLAYER  A/D       W',side.x+20,side.y+382);
    ctx.fillStyle='#55e5dc';ctx.fillText('CLEAR A ROW TO BUILD',side.x+20,side.y+470);
  }
  function drawParticles(){ for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);} ctx.globalAlpha=1; }

  function loop(t){ const dt=Math.min(2,(t-last)/16.67||1); last=t; update(dt); draw(); requestAnimationFrame(loop); }

  window.addEventListener('keydown',e=>{
    const k=e.key.toLowerCase(); keys[k]=true;
    if(['arrowleft','arrowright','arrowdown','arrowup',' ','a','d','w','z'].includes(k))e.preventDefault();
    if(k==='arrowleft')move(-1); if(k==='arrowright')move(1); if(k==='arrowdown')softDrop();
    if(k==='arrowup'||k==='z'||k==='x')rotate(); if(k===' ')hardDrop();
    if(k==='escape'||k==='p')togglePause();
  });
  window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});

  document.querySelectorAll('[data-action]').forEach(btn=>{
    const action=btn.dataset.action;
    const down=e=>{e.preventDefault();
      if(action==='left')move(-1);if(action==='right')move(1);if(action==='rotate')rotate();if(action==='down')softDrop();if(action==='drop')hardDrop();
      if(action==='pleft')keys.a=true;if(action==='pright')keys.d=true;if(action==='jump')keys.w=true;
    };
    const up=e=>{e.preventDefault();if(action==='pleft')keys.a=false;if(action==='pright')keys.d=false;if(action==='jump')keys.w=false;};
    btn.addEventListener('pointerdown',down);btn.addEventListener('pointerup',up);btn.addEventListener('pointerleave',up);
  });

  document.getElementById('startBtn').addEventListener('click',start);
  document.getElementById('restartBtn').addEventListener('click',start);
  document.getElementById('pauseBtn').addEventListener('click',togglePause);
  document.getElementById('resumeBtn').addEventListener('click',togglePause);

  nextPiece=randomPiece(); spawnPiece(); updateHud(); requestAnimationFrame(loop);
})();
