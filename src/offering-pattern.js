import {axes} from './life.js?v=16';
import {motifGroups} from './offering-pattern-candidates.js';

const motifIds = new Set(motifGroups.flat());
const recentMotifs = new Map();
const limit = 16;

const path = motif => './public/assets/offering-patterns/'+motif+'.webp';

function valid(layers) {
  return Array.isArray(layers) ? layers.slice(0,limit).filter(layer =>
    (motifIds.has(layer?.motif) || (Number.isInteger(layer?.motif) && layer.motif>=0 && layer.motif<9)) &&
    Number.isInteger(layer.angle) && layer.angle>=0 && layer.angle<360) : [];
}

export function patternLayers(layers) {
  return valid(layers).map(({motif,angle})=>'<img src="'+path(motif)+'" alt="" style="--turn:'+angle+'deg">').join('');
}

export function pickOfferingPattern(growth, random=Math.random, previousByAxis=new Map()) {
  const highest=Math.max(...growth);
  const ties=motifGroups.map((_,axis)=>axis).filter(axis=>growth[axis]===highest);
  const axis=ties[Math.floor(random()*ties.length)] ?? 0;
  const candidates=motifGroups[axis];
  const previous=previousByAxis.get(axis);
  const available=candidates.length>1 ? candidates.filter(motif=>motif!==previous) : candidates;
  return {axis,candidates,motif:available[Math.floor(random()*available.length)]};
}

export function patternEditorMarkup() {
  return '<div class="offering-pattern" hidden><div class="pattern-dial" role="group" aria-label="봉헌 문양"></div><p class="pattern-status" role="status"></p></div>';
}

async function drawPatternStrokes(dial, motif) {
  const timingImage=new Image();
  timingImage.src=path(motif).replace('.webp','-trace.png');
  await timingImage.decode();
  if (!dial.isConnected) return;
  const canvas=document.createElement('canvas');
  canvas.className='pattern-trace';
  canvas.width=timingImage.naturalWidth;
  canvas.height=timingImage.naturalHeight;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  if (!context) throw new Error('문양을 그릴 수 없습니다.');
  const {width,height}=canvas;
  context.drawImage(timingImage,0,0);
  const timing=context.getImageData(0,0,width,height).data;
  const frame=context.createImageData(width,height);
  dial.append(canvas);
  const gesture=document.createElement('button');
  gesture.type='button';
  gesture.className='pattern-gesture';
  gesture.setAttribute('aria-label','봉헌 문양 그리기. 중심에서 바깥으로 당기거나 Enter를 누르세요.');
  dial.append(gesture);

  function draw(progress) {
    const threshold=progress*260;
    for(let i=0;i<timing.length;i+=4) {
      const distance=threshold-timing[i];
      frame.data[i]=255;
      frame.data[i+1]=242;
      frame.data[i+2]=196+Math.max(0,28-distance*3);
      frame.data[i+3]=timing[i+1]*Math.max(0,Math.min(1,distance/10));
    }
    context.putImageData(frame,0,0);
  }

  await new Promise(resolve=>{
    let activePointer=null, progress=0, finished=false;
    const finish=()=>{
      if (finished) return;
      finished=true;
      gesture.remove();
      resolve();
    };
    const point=event=>{
      const bounds=gesture.getBoundingClientRect();
      return {
        x:Math.min(1,Math.max(0,(event.clientX-bounds.left)/bounds.width)),
        y:Math.min(1,Math.max(0,(event.clientY-bounds.top)/bounds.height))
      };
    };
    gesture.addEventListener('pointerdown',event=>{
      if (activePointer!==null || event.button!==0) return;
      activePointer=event.pointerId;
      const start=point(event);
      gesture.setPointerCapture(event.pointerId);
      gesture.classList.add('is-guiding');
      gesture.style.setProperty('--gesture-x',start.x*100+'%');
      gesture.style.setProperty('--gesture-y',start.y*100+'%');
    });
    gesture.addEventListener('pointermove',event=>{
      if (event.pointerId!==activePointer) return;
      const next=point(event);
      progress=Math.min(1,Math.hypot(next.x-.5,next.y-.5)/.46);
      gesture.style.setProperty('--gesture-x',next.x*100+'%');
      gesture.style.setProperty('--gesture-y',next.y*100+'%');
      draw(progress);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      gesture.addEventListener(event,()=>{
        activePointer=null;
        gesture.classList.remove('is-guiding');
        if (progress===1) finish();
      });
    }
    gesture.addEventListener('click',event=>{if (event.detail===0) finish();});
    draw(0);
  });
  canvas.remove();
}

async function riseFromOrnament(host) {
  const canvas=document.createElement('canvas');
  canvas.className='pattern-rise';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  host.append(canvas);
  const {width,height}=canvas.getBoundingClientRect();
  const ratio=Math.min(devicePixelRatio,2);
  canvas.width=Math.ceil(width*ratio);
  canvas.height=Math.ceil(height*ratio);
  ctx.scale(ratio,ratio);
  ctx.globalCompositeOperation='lighter';
  const origin=height*.96;
  const duration=1600;
  const motes=Array.from({length:64},(_,index)=>({
    delay:Math.random()*.46,
    reach:.32+Math.random()*.61,
    phase:Math.random()*Math.PI*2,
    radius:.55+Math.random()*1.4,
    strand:index%3-1
  }));
  const point=(mote,t)=>[
    width/2+mote.strand*width*.21*t+Math.sin(mote.phase+t*7)*width*(.038+.12*t),
    origin-height*mote.reach*t
  ];
  const start=performance.now();
  await new Promise(resolve=>{
    function draw(now) {
      const time=(now-start)/duration;
      if (time>=1 || !host.isConnected) { resolve(); return; }
      ctx.clearRect(0,0,width,height);
      for (const mote of motes) {
        const age=(time-mote.delay)/.54;
        if (age<=0 || age>=1) continue;
        const travel=1-(1-age)**1.65;
        const [x,y]=point(mote,travel);
        const [tailX,tailY]=point(mote,Math.max(0,travel-.065));
        const light=Math.sin(Math.PI*age)**1.3;
        ctx.globalAlpha=light*.48;
        ctx.lineWidth=mote.radius*.75;
        ctx.strokeStyle='#ffce85';
        ctx.beginPath();
        ctx.moveTo(tailX,tailY);
        ctx.lineTo(x,y);
        ctx.stroke();
        const size=mote.radius*5;
        const bloom=ctx.createRadialGradient(x,y,0,x,y,size);
        bloom.addColorStop(0,'#fff4d1');
        bloom.addColorStop(.2,'#ffd58ca0');
        bloom.addColorStop(1,'#ffac5000');
        ctx.globalAlpha=light*.75;
        ctx.fillStyle=bloom;
        ctx.fillRect(x-size,y-size,size*2,size*2);
      }
      requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  });
  canvas.remove();
}

export function mountPattern(host, initial, growth, onChange) {
  const dial=host.querySelector('.pattern-dial');
  const status=host.querySelector('.pattern-status');
  const existing=valid(initial).at(-1);
  const tile=motif=>patternLayers([{motif,angle:0}]);
  const grid=candidates=>{
    dial.classList.add('has-candidates');
    dial.innerHTML='<div class="pattern-candidates">'+candidates.map(tile).join('')+'</div>';
  };
  if (existing) {
    dial.innerHTML=patternLayers([existing]);
    dial.classList.add('is-drawn','is-raised');
  }

  let started=false;
  return async function startSelection(){
    if (existing || started) return;
    started=true;
    const {axis,candidates,motif}=pickOfferingPattern(growth,Math.random,recentMotifs);
    recentMotifs.set(axis,motif);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const motion=(element,frames,duration)=>reduced || !element?.animate
      ? Promise.resolve()
      : element.animate(frames,{duration,easing:'ease-in-out',fill:'both'}).finished.catch(()=>{});
    if (!reduced) {
      await riseFromOrnament(host);
      if (!host.isConnected) return;
    }
    const selectionSlowdown=2.5;
    grid(motifGroups.map(group=>group[0]));
    status.textContent='이 삶에 어울리는 문양을 찾고 있습니다.';
    await motion(dial,[{opacity:0},{opacity:1,offset:.35},{opacity:1}],1200*selectionSlowdown);
    if (!host.isConnected) return;
    await Promise.all([...dial.querySelectorAll('img')].map((image,index)=>motion(image,
      index===axis ? [{opacity:1},{opacity:1}] : [{opacity:1},{opacity:0}],650*selectionSlowdown)));
    if (!host.isConnected) return;
    status.textContent=axes[axis]+' '+Number(growth[axis]).toFixed(1);
    grid(candidates);
    await motion(dial.firstElementChild,[{opacity:0},{opacity:1}],750*selectionSlowdown);
    if (!host.isConnected) return;
    await Promise.all([...dial.querySelectorAll('img')].map((image,index)=>motion(image,
      candidates[index]===motif ? [{opacity:1},{opacity:1}] : [{opacity:1},{opacity:0}],650*selectionSlowdown)));
    if (!host.isConnected) return;
    const pattern=[{motif,angle:0}];
    dial.classList.remove('has-candidates');
    dial.innerHTML=patternLayers(pattern);
    dial.classList.add('is-raised','is-tracing');
    status.textContent=reduced?'':'빛을 중심에서 바깥으로 당겨 문양을 펼치세요.';
    if (!reduced) {
      await drawPatternStrokes(dial,motif).catch(async ()=>{
        dial.classList.remove('is-tracing');
        status.textContent='문양이 피어나는 중…';
        await motion(dial.querySelector('img'),[{opacity:0},{opacity:1}],7600);
      });
    }
    if (!host.isConnected) return;
    dial.classList.remove('is-tracing');
    dial.classList.add('is-drawn','is-resonating');
    status.textContent='';
    onChange(pattern);
  };
}

export async function dissolvePattern(host, layers) {
  const dial=host.querySelector('.pattern-dial');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !dial.animate) return;
  const canvas=document.createElement('canvas');
  const size=240;
  canvas.width=canvas.height=size;
  canvas.className='pattern-burst';
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  try {
    const images=new Map(await Promise.all([...new Set(layers.map(layer=>layer.motif))].map(async motif=>{
      const image=new Image();
      image.src=path(motif);
      await image.decode();
      return [motif,image];
    })));
    if (!dial.isConnected) return;
    for (const {motif,angle} of layers) {
      ctx.save(); ctx.translate(size/2,size/2); ctx.rotate(angle*Math.PI/180);
      ctx.drawImage(images.get(motif),-size/2,-size/2,size,size); ctx.restore();
    }
    const pixels=ctx.getImageData(0,0,size,size).data;
    const motes=[];
    for(let y=2;y<size;y+=3) for(let x=2;x<size;x+=3) {
      if (pixels[(y*size+x)*4+3]>65) motes.push([x,y,Math.random()*.35]);
    }
    dial.append(canvas);
    dial.querySelectorAll('img').forEach(layer=>layer.animate([{opacity:1},{opacity:0}],{duration:500,fill:'forwards'}));
    await new Promise(resolve=>{
      const start=performance.now();
      const render=time=>{
        if (!dial.isConnected) return resolve();
        const t=Math.min(1,(time-start)/1250);
        ctx.clearRect(0,0,size,size);
        ctx.fillStyle='#fff1b2';
        for (const [x,y,offset] of motes) {
          const p=Math.max(0,(t-offset)/(1-offset));
          ctx.globalAlpha=Math.sin(Math.PI*Math.min(1,p+.15))*(1-t);
          ctx.fillRect(size/2+(x-size/2)*(1-p)**2,size/2+(y-size/2)*(1-p)**2+p**5*12,1.5,1.5);
        }
        if (t<1) requestAnimationFrame(render); else resolve();
      };
      requestAnimationFrame(render);
    });
  } catch {
    await dial.animate([{opacity:1},{opacity:0}],{duration:450,fill:'forwards'}).finished;
  }
}
