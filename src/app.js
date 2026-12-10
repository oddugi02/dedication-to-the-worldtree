import {createRitualAudio} from './ritual-audio.js?v=9';
import {patternEditorMarkup, mountPattern, dissolvePattern, patternLayers} from './offering-pattern.js?v=15';
import {prayerLines, prayerGlyph} from './plant-prayer.js?v=5';
import {life, axes, advance, archiveEntry} from './life.js?v=16';
import {ornament, loadingOrnament, axisButtons, driftingSilhouettes} from './ornament.js?v=10';
import {createHomeMotion} from './home-motion.js?v=1';
import {createOrnamentViewer, prepareAltarOrnament} from './ornament-viewer.js?v=12';
import {homeIntroMarkup, mountHomeIntro} from './home-intro.js?v=11';

const app = document.querySelector('#app');
document.querySelector('.lives-drift').innerHTML=driftingSilhouettes();
const status = document.querySelector('#status');
const backdrop = document.querySelector('#backdrop');
const archiveKey = 'world-tree:archive:2';
const scenes = ['descent','core'];
const sessionKey = 'world-tree:checkpoint:1';
const entryPrefix = archiveKey + ':';
let records = [];
let checkpoint = read(sessionKey, null);
let prayerDone = false;
let offeringPattern = [];
let view, person, stage = 0, segment = 0, people = [], world, enginePromise, retry;
let storageFailed = false;
let germinationTimer;
const ritualAudio=createRitualAudio();
let homeMotion, homeIntro, ornamentViewer;
let homeAwakened=false;
const radialGuide = '<svg class="radial-guide" viewBox="-108 -102 216 204" aria-hidden="true"><g fill="none"><circle r="16"/><circle r="29"/><circle r="42"/><circle r="55"/><circle r="68"/><circle r="81"/><path d="M-104 0H104" transform="rotate(30)"/><path d="M-104 0H104" transform="rotate(90)"/><path d="M-104 0H104" transform="rotate(150)"/></g></svg>';
const html = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { storageFailed = true; }
}
function loadArchive() {
  const merged = new Map(records.map(item => [item.person.id,item]));
  try {
    const previous = read(archiveKey, []);
    for (const item of Array.isArray(previous) ? previous : []) {
      if (item?.person?.id) merged.set(item.person.id,item);
    }
    for (let index=0; index<localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(entryPrefix)) continue;
      const entry = read(key,null);
      if (entry?.person?.id) merged.set(entry.person.id,entry);
    }
  } catch { storageFailed = true; }
  records = [...merged.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
function notice(message = '') {
  status.textContent = storageFailed ? '브라우저에 기록을 저장할 수 없습니다. ' + message : message;
}
function remember() {
  checkpoint = {person,stage,segment,prayerDone,offeringPattern};
  save(sessionKey, checkpoint);
}
const button = (action, text, cls = 'quiet') => '<button type="button" class="'+cls+(action.startsWith('back')?' back-link':'')+'" data-action="'+action+'">'+text+'</button>';
const meta = p => '제'+html(p.region)+'구역 · '+html(p.job)+' · '+html(p.gender)+' · 향년 '+html(p.age)+'세';
function story(profile) {
  const names = new Map((profile.relationships ?? []).flatMap(({name},index)=>{
    if (!/^[가-힣]{1,30}$/.test(name)) return [];
    const seed = (profile.seed ^ Math.imul(index+1,0x9e3779b9)) >>> 0;
    const query = new URLSearchParams({life:seed,name});
    return [[name,'./?'+query]];
  }));
  const matcher = names.size ? new RegExp('(?<![가-힣])('+[...names.keys()].sort((a,b)=>b.length-a.length).join('|')+')','g') : null;
  const lines = profile.story.map(line=>{
    const parts = matcher ? line.split(matcher) : [line];
    return '<p>'+parts.map((part,index)=>index%2===0
      ? html(part)
      : '<a class="life-link" href="'+html(names.get(part))+'">'+html(part)+'</a>').join('')+'</p>';
  });
  return '<div class="story">'+lines.join('')+'</div>';
}

function linkedLife(query) {
  const name = query.get('name') ?? '';
  const rawSeed = query.get('life') ?? '';
  const seed = Number(rawSeed);
  if (!/^\d{1,10}$/.test(rawSeed) || seed>0xffffffff || !/^[가-힣]{1,30}$/.test(name)) {
    lives();
    return;
  }
  const profile = life(seed,name);
  const back = history.state?.linkedLife
    ? button('back-life','이전 생애로')
    : button('lives','인물 목록');
  show('linked-life','<section class="layout">'+heading('등장인물의 삶',html(profile.name))+
    '<p class="meta">'+meta(profile)+'</p>'+story(profile)+actions(back)+'</section>');
  document.title=profile.name+'의 삶 · 플로렘';
}

const heading = title => '<h1>'+title+'</h1>';
const actions = (...items) => '<div class="actions">'+items.join('')+'</div>';
const loadingIndicator = (message, hidden=false) => '<div class="ornament-loader">'+loadingOrnament()+'</div><p class="loading-count'+(hidden?' visually-hidden':'')+'" role="status">'+html(message)+'</p>';
function list(items, selected, action) {
  return '<div class="list">'+items.map((p,i)=>'<button type="button" data-action="'+action+'" data-index="'+i+'" aria-pressed="'+(p.id===selected?.id)+'"><strong>'+html(p.name)+'</strong><small>'+meta(p)+'</small></button>').join('')+'</div>';
}
function show(next, body, {scene=false, background='tree', focus=true} = {}) {
  clearInterval(germinationTimer);
  homeIntro?.dispose();
  homeIntro=null;
  homeMotion?.dispose();
  homeMotion=null;
  ornamentViewer?.dispose();
  ornamentViewer=null;
  if (next!=='journey') {
    const silent=next==='loading' || next==='error' || (next==='home' && !homeAwakened);
    ritualAudio.setCue(silent ? 'quiet' : next);
  }
  view = next;
  document.body.dataset.view = next;
  document.body.className = [next==='archive'?'archive':'', ['lives','ornament','linked-life'].includes(next)?'interior':'', scene?'scene-3d':''].filter(Boolean).join(' ');
  backdrop.style.backgroundImage = 'url("./public/assets/'+background+'.webp")';
  app.innerHTML = body;
  if(next==='lives'||next==='archive') app.querySelector('.layout')?.insertAdjacentHTML('afterbegin',button('back-home','돌아가기'));
  app.setAttribute('aria-busy',String(next==='loading' || (next==='altar' && !scene)));
  document.querySelector('#archive-link').setAttribute('aria-current',next==='archive'?'page':'false');
  document.title = next==='archive'?'봉헌 기록 · 플로렘':'플로렘 - 세계수 봉헌의식';
  if (focus) {
    const title = app.querySelector('h1,h2');
    if (title) { title.tabIndex=-1; title.focus({preventScroll:true}); }
    scrollTo(0,0);
  }
}
const ornamentPhotos = new Map();

function loadOrnamentPhoto(source) {
  if (!ornamentPhotos.has(source)) {
    const pending = fetch(source).then(async response => {
      if (!response.ok) throw new Error('장식 이미지 요청 실패: ' + response.status);
      const url = URL.createObjectURL(await response.blob());
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return url;
      } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
      }
    }).catch(error => {
      ornamentPhotos.delete(source);
      throw error;
    });
    ornamentPhotos.set(source, pending);
  }
  return ornamentPhotos.get(source);
}

async function draw(record, rings=true) {
  const node = app.querySelector('[data-ornament]');
  if (!node) return;
  const template = document.createElement('template');
  template.innerHTML = ornament(record,rings);
  const images = [...template.content.querySelectorAll('image')];
  node.setAttribute('aria-busy','true');
  try {
    await Promise.all(images.map(async image => {
      const url = await loadOrnamentPhoto(image.getAttribute('href'));
      image.setAttribute('href', url);
    }));
    if (node.isConnected) node.replaceChildren(template.content);
  } catch {
    if (node.isConnected) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'quiet';
      retry.textContent = '장식 이미지 다시 불러오기';
      retry.addEventListener('click', () => {
        retry.disabled = true;
        void draw(record, rings);
      });
      node.replaceChildren(retry);
    }
  } finally {
    node.removeAttribute('aria-busy');
  }
}
const altarSurfaces = new WeakMap();

function altarRepresentation(record) {
  return prepareAltarOrnament(record).catch(()=>altarSurface(record));
}

function altarSurface(record) {
  if (!altarSurfaces.has(record)) {
    const pending = (async () => {
      const template = document.createElement('template');
      template.innerHTML = ornament(record,false);
      const svg = template.content.firstElementChild;
      svg.setAttribute('width','864');
      svg.setAttribute('height','816');
      const sources = new Map();
      await Promise.all([...svg.querySelectorAll('image')].map(async image => {
        const source = image.getAttribute('href');
        if (!sources.has(source)) {
          sources.set(source,loadOrnamentPhoto(source).then(async url => {
            const blob = await (await fetch(url)).blob();
            return new Promise((resolve,reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            });
          }));
        }
        image.setAttribute('href',await sources.get(source));
      }));
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d').drawImage(image,0,0);
        return canvas;
      } finally {
        URL.revokeObjectURL(url);
      }
    })().catch(error => {
      altarSurfaces.delete(record);
      throw error;
    });
    altarSurfaces.set(record,pending);
  }
  return altarSurfaces.get(record);
}

const axisInfo = profile => '<div class="axes" aria-label="동작별 성장값과 기록">'+axisButtons(profile.growth)+'</div><p class="evidence" aria-live="polite">동작을 선택해 관련 기록을 확인하세요.</p>';

function home() {
  world?.stop();
  show('home','<section class="hero"><div class="hero-copy"><h1>세계수<br>봉헌의식</h1><p class="description">플로렘에는 반인반식(半人半植) 생명체들이 어머니 세계수 아래에 마을을 지어 살아간다. 각 인물의 삶의 척도는 특별한 식물 장식으로 기록된다. 이 장식은 사후 세계수에게 바쳐지는 &#39;세계수 봉헌의식&#39;을 거쳐 에너지로 흡수되고, 이내 새로운 씨앗으로 환생한다.</p>'+actions(button('lives','<span class="label">봉헌할 장식 살펴보기</span><span class="arrow" aria-hidden="true"></span>','offering-link'))+'</div><div class="hero-bottom"><span>세계수 앞 제단</span><span>인물 선택 · 장식 봉헌 · 환생</span></div>'+homeIntroMarkup()+'</section>',{focus:homeAwakened});
  const hero=app.querySelector('.hero');
  homeMotion=createHomeMotion(hero);
  homeIntro=mountHomeIntro(hero,()=>{
    homeAwakened=true;
    ritualAudio.setCue('home');
  },homeAwakened,()=>ritualAudio.prepareHome());
}
function generate() {
  const batch = new Map();
  while (batch.size<6) {
    for (const seed of crypto.getRandomValues(new Uint32Array(6-batch.size))) {
      const profile = life(seed);
      if (!batch.has(profile.name)) batch.set(profile.name,profile);
    }
  }
  people = [...batch.values()];
}
function lives(index=0, focus=true) {
  world?.stop();
  if (!people.length) generate();
  person = people[index];
  stage = segment = 0;
  prayerDone = false;
  offeringPattern = [];
  show('lives','<section class="layout">'+heading('봉헌할 삶')+'<p class="lede">한 사람을 선택해, 장식에 남은 삶을 살펴보세요.</p><div class="two-columns"><div>'+list(people,person,'person')+button('shuffle','다른 인물 보기')+'</div><article class="detail"><h2>'+html(person.name)+'</h2><p class="meta">'+meta(person)+'</p>'+story(person)+button('ornament','이 삶의 장식 보기','primary')+'</article></div></section>',{focus});
  if (!focus) app.querySelector('[data-index="'+index+'"]')?.focus({preventScroll:true});
}
function ornamentViewerMarkup(extraClass='') {
  return '<figure class="ornament-viewer'+extraClass+'" data-ornament-viewer>'+radialGuide+'<div data-ornament></div><figcaption>드래그하여 장식을 360도로 돌려보고, 스크롤하여 확대 또는 축소할 수 있습니다.</figcaption></figure>';
}
function mountOrnamentViewer(profile) {
  void draw(profile,false);
  const host=app.querySelector('[data-ornament-viewer]');
  void createOrnamentViewer(host,profile).then(viewer=>{
    if (host.isConnected) {
      ornamentViewer=viewer;
      const selected=app.querySelector('[data-axis][aria-pressed="true"]');
      if (selected) viewer.highlight(Number(selected.dataset.axis));
    }
    else viewer.dispose();
  }).catch(()=>{if (host.isConnected) notice('3D 장식을 불러오지 못해 기본 장식으로 표시합니다.');});
}
function design() {
  show('ornament','<section class="layout">'+heading(html(person.name)+'의 식물장식')+'<div class="two-columns ornament-layout"><article class="detail"><p class="meta">'+meta(person)+'</p><p>삶에 쌓인 여섯 동작이 나이테를 따라 자랐습니다.</p>'+axisInfo(person)+story(person)+actions(button('altar','제단으로','primary'),button('back','인물 목록'))+'</article>'+ornamentViewerMarkup()+'</div></section>');
  mountOrnamentViewer(person);
  void engine().then(w => w.warmupAltar()).catch(() => {});
}
function altar(ready=false, focus=true) {
  const phases = [['take','장식 집기','장식을 눌러 집으세요.'],['place','제단에 놓기','장식을 한 번 더 눌러 제단에 놓으세요.'],['offer','봉헌하기','']];
  const [action,label,copy] = stage===1 && !prayerDone
    ? ['prayer','기도 피우기','장식을 눌러 이 삶의 기도를 피우세요.']
    : phases[Math.min(stage,2)];
  const name = app.querySelector('#officiant-name')?.value ?? '';
  const form = ready && stage===2
    ? '<div class="officiant-form" hidden><label for="officiant-name">봉헌자 이름</label><div><span>관리자</span><input id="officiant-name" type="text" required autocomplete="off" spellcheck="false" maxlength="40" placeholder="이름 입력" value="'+html(name)+'"></div></div>'
    : '';
  const controlMarkup = !ready
    ? '<div class="altar-loader">'+loadingIndicator('제단 준비 중',true)+'</div>'
    : stage===2
    ? '<button type="button" class="altar-target placed" data-action="offer" aria-label="제단 위 장식 봉헌하기" disabled><span data-ornament></span></button>'
    : '<button type="button" data-action="'+action+'" class="altar-target '+(stage===1?'held':'')+'" aria-label="'+label+'"><span class="altar-model"><span data-ornament></span></span></button>';

  show('altar','<section class="altar-ritual" aria-label="봉헌 제단">'+controlMarkup+'<div class="scene-overlay"><h2>'+html(person.name)+'의 장식</h2><p>'+copy+'</p>'+(form?patternEditorMarkup():'')+form+actions(button('back-design','돌아가기'))+'</div></section>',{scene:ready,background:'altar',focus});
  if (!focus && stage!==2) app.querySelector('.altar-target')?.focus({preventScroll:true});
  const control = app.querySelector('.altar-target');
  const record = person;
  const updateAltarAnchor = () => {
    const {x,y} = world.altarAnchor();
    const altarLayout=control.closest('.altar-ritual');
    altarLayout.style.setProperty('--recess-x',x+'vw');
    altarLayout.style.setProperty('--recess-y',y+'vh');
  };
  if (ready && stage>0) updateAltarAnchor();
  if (ready && stage===2) {
    const submit = control;
    const editor=app.querySelector('.offering-pattern');
    const namePanel=app.querySelector('.officiant-form');
    const showOfficiant=()=>{
      namePanel.hidden=false;
      submit.disabled=false;
      const dial=editor.querySelector('.pattern-dial');
      const tiles=dial.querySelectorAll('.pattern-tile');
      if (tiles.length) {
        tiles.forEach((tile,index)=>{
          tile.addEventListener('click',()=>offerFromAltar(submit,offeringPattern[index]));
        });
      } else {
        const patternAction=document.createElement('button');
        patternAction.type='button';
        patternAction.className='pattern-offer';
        patternAction.setAttribute('aria-label','완성된 문양 봉헌하기');
        patternAction.addEventListener('click',()=>submit.click());
        dial.append(patternAction);
      }
      const input=namePanel.querySelector('input');
      const prompt=app.querySelector('.altar-ritual .scene-overlay > p');
      const updatePrompt=()=>{
        prompt.textContent=input.value.trim() ? '봉헌할 문양을 하나 선택하세요.' : '봉헌자 이름을 먼저 적어 주세요.';
      };
      input.addEventListener('input',updatePrompt);
      updatePrompt();
    };
    const enableOffering = () => {
      if (!editor.isConnected) return;
      updateAltarAnchor();
      editor.hidden=false;
      if (offeringPattern.length) showOfficiant();
      else void startSelection();
    };
    const startSelection=mountPattern(editor,offeringPattern,person.growth,layers=>{
      offeringPattern=layers;
      showOfficiant();
      remember();
    });
    void altarRepresentation(record).then(surface => {
      if (!control.isConnected || view!=='altar' || stage!==2) return;
      if (world.place(surface,enableOffering)) {
        control.classList.add('in-recess');
      } else {
        enableOffering();
        void draw(record,false);
      }
    }).catch(() => {
      if (control.isConnected) {
        enableOffering();
        void draw(record,false);
      }
    });
  } else if (ready) {
    const host=control.querySelector('.altar-model');
    void createOrnamentViewer(host,record).then(viewer=>{
      if (host.isConnected) {
        ornamentViewer=viewer;
        host.querySelector('canvas').tabIndex=-1;
      } else viewer.dispose();
    }).catch(()=>{if (host.isConnected) void draw(record,false);});
  }
}
function errorView(error) {
  console.error('봉헌 공간을 불러오지 못했습니다.', error);
  show('error','<section class="layout"><h1>공간을 열 수 없습니다</h1><p class="lede">3D 자료를 다시 불러와 보세요. 완료한 봉헌은 기록에서 열 수 있습니다.</p>'+actions(button('retry','다시 시도','primary'),'<a class="quiet" href="./?page=archive">봉헌 기록</a>',button('home','처음으로'))+'</section>');
  notice();
}
async function engine() {
  enginePromise ??= import('./scene.js?v=26').then(({createWorld}) => {
    world = createWorld(document.querySelector('#world'),{
      ready(){ if (view==='altar' && stage<3) { notice(); altar(true,false); } },
      loading(name){ const index=scenes.indexOf(name); if(index>=0)segment=index; notice(); },
      assetProgress(loaded,total){
        const message='공간 준비 중 · '+loaded+' / '+total;
        const count=app.querySelector('.loading-count');
        if(count) {count.textContent=message;notice();}
        
      },
      scene(step,index,shotIndex){ segment=index; remember(); notice(); journey(step,shotIndex); },
      error:errorView,
      done(){ checkpoint=null; save(sessionKey,null); ending(); }
    });
    return world;
  }).catch(error => {enginePromise=null;throw error;});
  return enginePromise;
}
async function enterAltar() {
  retry = enterAltar;
  remember(); altar(); notice();
  try { const w=await engine(); if(view==='altar')await w.altar(); }
  catch (error) { if(view==='altar')errorView(error); }
}
async function startJourney() {
  retry = startJourney;
  const record = person;
  const chapter = Math.min(segment, scenes.length - 1);
  const wasAtAltar = view==='altar' && document.body.classList.contains('scene-3d');
  show('loading','<section class="scene-overlay loading-state"><h2>세계수 안으로</h2><p>잠시 후 장식의 시점으로 이동합니다.</p>'+loadingIndicator('공간을 준비하고 있습니다.',true)+button('back-design','돌아가기')+'</section>',{scene:wasAtAltar,background:'altar'});
  try {
    const w=await engine();
    const surface=chapter===0 ? await altarRepresentation(record) : undefined;
    if(view==='loading' && person===record) w.start(record,chapter,surface);
  } catch {
    if(view==='loading' && person===record)errorView();
  }
}
async function bloomPrayer() {
  if (view!=='altar' || stage!==1 || prayerDone || app.querySelector('.altar-prayer')) return;
  ritualAudio.setCue('prayer');
  const profile=person;
  const lines=prayerLines(profile);
  const sentence=lines.join(' ');
  const dialog=document.createElement('dialog');
  dialog.className='altar-prayer';
  dialog.setAttribute('aria-label','봉헌 기도');
  dialog.innerHTML='<div class="prayer-glyph"></div><p class="prayer-text"></p><p class="prayer-status" role="status">기도문을 번역하는 중…</p>';
  dialog.querySelector('.prayer-text').textContent=lines.join('\n');
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  app.append(dialog);
  dialog.showModal();
  const status=dialog.querySelector('.prayer-status');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let readingTime=1300;
  try {
    const {stems,live}=await prayerGlyph(profile,sentence);
    if (!dialog.open || !dialog.isConnected) return;
    const glyph=dialog.querySelector('.prayer-glyph');
    glyph.innerHTML=stems.map(({svg,count})=>'<div class="prayer-cell" style="--modules:'+count+'">'+svg+'</div>').join('');
    glyph.style.setProperty('--tallest-stem',stems[0].count);
    status.textContent=live?'':'번역 서버에 연결하지 못해 기본 식물언어 기도를 피웠습니다.';
    if (!reduced) {
      const moduleDuration=1900/1.5;
      let delay=0;
      const soundTimes=new Set();
      const animations=[...glyph.children].map((cell,index)=>{
        const duration=stems[index].count*moduleDuration;
        const bounds=cell.getBoundingClientRect();
        for (const stroke of cell.querySelectorAll('.slot-path')) {
          const fraction=(bounds.bottom-stroke.getBoundingClientRect().bottom)/Math.max(1,bounds.height);
          const time=delay+duration*Math.max(0,Math.min(1,fraction));
          soundTimes.add(Math.round(time/120)*120);
        }
        const animation=cell.animate([
          {clipPath:'inset(100% -30% 0)'},
          {clipPath:'inset(-2% -30% -12%)'}
        ],{duration,delay,easing:'linear',fill:'both'});
        delay+=duration;
        return animation;
      });
      const timers=[...soundTimes].sort((a,b)=>a-b).map((time,index)=>setTimeout(()=>{
        if (dialog.open && dialog.isConnected && !document.hidden) ritualAudio.prayerStroke(index);
      },time));
      dialog.addEventListener('close',()=>{
        animations.forEach(animation=>animation.cancel());
        timers.forEach(clearTimeout);
      },{once:true});
      await Promise.allSettled(animations.map(animation=>animation.finished));
      animations.forEach(animation=>animation.cancel());
    }
  } catch {
    status.textContent='식물언어를 불러오지 못했습니다. 잠시 뒤 제단으로 돌아갑니다.';
    readingTime=3200;
  }
  const active=()=>dialog.open && dialog.isConnected && view==='altar' && stage===1 && person===profile;
  if (!active()) return;
  await new Promise(resolve=>{
    const timer=setTimeout(resolve,readingTime);
    dialog.addEventListener('close',()=>{clearTimeout(timer);resolve();},{once:true});
  });
  if (!active()) return;
  if (!reduced && dialog.animate) {
    await dialog.animate([{opacity:1},{opacity:0}],{
      duration:720,easing:'ease-in-out',fill:'forwards'
    }).finished.catch(()=>{});
  }
  if (!active()) return;
  prayerDone=true;
  dialog.close();
  remember();
  altar(true,false);
}

function ritual(action, officiant='', selectedPattern) {
  if(view!=='altar'||(action==='offer'&&!officiant))return;
  if (action==='place' && !prayerDone) return;
  const next = advance(stage,action);
  if(next===stage)return;
  const ready = document.body.classList.contains('scene-3d');
  if(!ready || (action==='offer' && app.querySelector('.altar-target.placed')?.disabled))return;
  stage=next;
  if(stage<3){remember();altar(ready,false);return;}
  loadArchive();
  records=archiveEntry(records,person,new Date().toISOString(),officiant);
  const record=records.find(entry=>entry.person.id===person.id);
  record.pattern ??= offeringPattern;
  if (selectedPattern) record.selectedPattern=selectedPattern;
  germinationDeadline(record);
  save(entryPrefix+person.id,record);
  remember();
  void startJourney();
}
function journey(step, shotIndex) {
  ritualAudio.setCue('journey-'+shotIndex);
  show('journey','',{scene:true,background:step.name,focus:false});
  document.body.classList.add('immersive-descent');
  document.querySelector('#world canvas')?.focus({preventScroll:true});
}
function germinationDeadline(record) {
  if (Number.isFinite(record.germinatesAt)) return record.germinatesAt;
  const seconds = 3600 + Math.floor(Math.random() * 21600);
  record.germinatesAt = Date.parse(record.date) + seconds * 1000;
  save(entryPrefix + record.person.id, record);
  return record.germinatesAt;
}

function showGerminationCountdown(deadline) {
  const output = app.querySelector('[data-germination]');
  const update = () => {
    const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const hours = Math.floor(remaining / 3600);
    const minutes = Math.floor(remaining / 60) % 60;
    output.textContent = remaining
      ? `환생한 씨앗은 ${hours}시간 ${minutes}분 ${remaining % 60}초 후 발아합니다`
      : '환생한 씨앗이 발아했습니다.';
    if (!remaining) clearInterval(germinationTimer);
  };
  germinationTimer = setInterval(update, 1000);
  update();
}

function ending() {
  const record=records.find(entry=>entry.person.id===person.id);
  const profile=record?.person ?? person;
  const selectedPattern=record?.selectedPattern;
  const pattern=patternLayers(selectedPattern ? [selectedPattern] : record?.pattern);
  const summary=profile.story?.[2] ?? profile.story?.[0] ?? '';
  const date=record?.date?new Date(record.date).toLocaleDateString('ko-KR'):'미기록';
  const officiant=record?.officiant?'관리자 '+record.officiant:'미기록';
  show('ending',`<div class="offering-result"><section class="offering-certificate" aria-labelledby="certificate-title">
    <button class="certificate-close" type="button" data-action="certificate-close" aria-label="봉헌 증명서 닫기">×</button>
    <h2 id="certificate-title">봉헌 증명서</h2>
    <p>${html(person.name)}의 식물장식을 세계수에 봉헌했습니다.</p>
    <div class="certificate-life">
      <div class="certificate-illustration" role="img" aria-label="${html(profile.name)}의 식물장식 실루엣${pattern?'과 봉헌 문양':''}">
        <div aria-hidden="true">${ornament(profile,false)}${pattern ? '<div class="certificate-pattern'+(selectedPattern ? ' is-selected' : '')+'">'+pattern+'</div>' : ''}</div>
      </div>
      <div><h3>삶의 요약</h3><p class="certificate-meta">${meta(profile)}</p><p>${html(summary)}</p></div>
    </div>
    <dl>
      <div><dt>봉헌자</dt><dd>${html(officiant)}</dd></div>
      <div><dt>봉헌일</dt><dd>${html(date)}</dd></div>
    </dl>
    ${record?.date ? '<p class="certificate-germination" data-germination></p>' : ''}
  </section>
    <button class="quiet certificate-reopen" type="button" data-action="certificate-open" hidden>봉헌 증명서 열기</button>
    ${actions('<a class="primary" href="./?page=archive#'+html(person.id)+'">봉헌한 삶 다시 보기</a>',button('lives','다른 삶 봉헌하기'))}
  </div>`,{scene:true,background:'tree'});
  if (record?.date) showGerminationCountdown(germinationDeadline(record));
}
function archive(index,focus=true) {
  world?.stop();
  const selected = records[index]?.person.id ?? location.hash.slice(1);
  loadArchive();
  const record = records.find(item=>item.person.id===selected) ?? records[0];
  const detail = record ? '<div class="two-columns archive-grid"><div class="archive-list">'+list(records.map(item=>item.person),record.person,'record')+'</div><article class="detail"><h2>'+html(record.person.name)+'</h2><p class="meta">'+meta(record.person)+'</p><p class="meta">봉헌일 '+html(new Date(record.date).toLocaleDateString('ko-KR'))+'</p><p class="meta">봉헌자: '+(record.officiant?'관리자 '+html(record.officiant):'미기록')+'</p>'+axisInfo(record.person)+story(record.person)+'</article>'+ornamentViewerMarkup(' archive-ornament')+'</div>' : '<div class="empty"><h2>아직 봉헌한 삶이 없습니다</h2><p class="lede">첫 봉헌을 마치면 생애와 식물장식이 여기에 남습니다.</p>'+actions('<a class="primary" href="./#lives">봉헌할 삶 살펴보기</a>')+'</div>';
  show('archive','<section class="layout">'+heading('세계수 앞 제단','봉헌 기록')+'<p class="lede">이 기기에서 봉헌한 인물의 생애와 식물장식입니다.</p>'+detail+'</section>',{focus});
  app.querySelector('.layout').insertAdjacentHTML('beforeend','<footer class="music-credit"><span>음악 · Scott Buckley</span><a href="https://www.scottbuckley.com.au/library/aurora/">Aurora</a><a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></footer>');
  if(record){person=record.person;mountOrnamentViewer(person);}
  if(!focus)app.querySelector('[data-index="'+index+'"]')?.focus({preventScroll:true});
}
function openLifes() {
  history.pushState(null,'','./#lives');
  lives();
}
function openArchive() {
  history.pushState(null,'','./?page=archive');
  archive();
}
function resume() {
  if (!checkpoint?.person)return;
  ({person,stage,segment}=checkpoint);
  prayerDone=Boolean(checkpoint.prayerDone);
  offeringPattern=checkpoint.offeringPattern ?? [];
  if (stage===2 && !offeringPattern.every(layer=>layer.motif?.startsWith?.('final-'))) offeringPattern=[];
  if(stage===3)void startJourney();
  else void enterAltar();
}
function offerFromAltar(ornamentControl, selectedPattern) {
  if (view!=='altar' || stage!==2 || ornamentControl.disabled || !offeringPattern.length) return;
  const input=app.querySelector('#officiant-name');
  const name=input.value.trim();
  if (!name) {
    input.value='';
    input.focus();
    app.querySelector('.altar-ritual .scene-overlay > p').textContent='봉헌자 이름을 먼저 적어 주세요.';
    return;
  }
  const editor=app.querySelector('.offering-pattern');
  const firstTile=editor.querySelector('.pattern-tile');
  if (firstTile && !selectedPattern) {
    firstTile.focus();
    return;
  }
  ornamentControl.disabled=true;
  editor.inert=true;
  editor.classList.add('is-offering');
  input.readOnly=true;
  void dissolvePattern(editor,offeringPattern).finally(()=>{
    if (!ornamentControl.isConnected) return;
    ornamentControl.disabled=false;
    ritual('offer',name,selectedPattern);
  });
}
const soundToggle=document.querySelector('#sound-toggle');
soundToggle.addEventListener('click',()=>{
  const enabled=ritualAudio.toggle();
  soundToggle.setAttribute('aria-pressed',String(enabled));
  soundToggle.textContent=enabled?'소리 끄기':'소리 켜기';
});
const audioActivationActions=new Set(['lives','person','ornament','altar','take','prayer','place','offer','record']);
document.addEventListener('click',event=>{
  const control=event.target.closest('button,a');
  if (!control || control.disabled || control.getAttribute('aria-disabled')==='true') return;
  if (audioActivationActions.has(control.dataset.action) || control.matches('#ritual-link,#archive-link,[data-intro-axis]')) ritualAudio.activate();
},true);

app.addEventListener('click',event=>{
  const link = event.target.closest('a.life-link');
  if(link && event.button===0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    history.pushState({linkedLife:true},'',link.href);
    openLocation();
    return;
  }
  const axis=event.target.closest('[data-axis]');
  if(axis){
    const index=axis.getAttribute('aria-pressed')==='true'?null:Number(axis.dataset.axis);
    const evidence=index===null?'':person.evidence?.[index];
    const paragraphs=[...app.querySelectorAll('.story p')];
    const matchingEvent=paragraphs.find(paragraph=>evidence && paragraph.textContent===evidence);
    for(const item of app.querySelectorAll('[data-axis]'))item.setAttribute('aria-pressed',String(index!==null && item===axis));
    for(const motif of app.querySelectorAll('[data-motif]'))motif.classList.toggle('motif-muted',index!==null && Number(motif.dataset.motif)!==index);
    for(const paragraph of paragraphs)paragraph.classList.toggle('story-highlight',paragraph===matchingEvent);
    ornamentViewer?.highlight(index);
    app.querySelector('.evidence').textContent=index===null?'동작을 선택해 관련 기록을 확인하세요.':
      evidence?axes[index]+' · '+evidence:'관련 기록이 없습니다.';
    return;
  }
  const control=event.target.closest('[data-action]');
  if(!control)return;
  const action=control.dataset.action, index=Number(control.dataset.index);
  switch(action){
    case 'lives':openLifes();break;
    case 'shuffle':generate();lives();break;
    case 'person':lives(index,false);break;
    case 'ornament':design();break;
    case 'altar':void enterAltar();break;
    case 'take':case 'place':ritual(action);break;
    case 'offer':offerFromAltar(control);break;
    case 'prayer':void bloomPrayer();break;
    case 'resume':resume();break;
    case 'back-life':history.back();break;
    case 'back-home':history.pushState(null,'','./');home();break;
    case 'back-design':world?.stop();design();break;
    case 'certificate-close':case 'certificate-open':{
      const open=action==='certificate-open';
      const certificate=app.querySelector('.offering-certificate');
      const reopen=app.querySelector('.certificate-reopen');
      certificate.hidden=!open;
      reopen.hidden=open;
      (open?certificate.querySelector('.certificate-close'):reopen).focus();
      break;
    }
    case 'back':lives(Math.max(0,people.findIndex(p=>p.id===person.id)));break;
    case 'record':history.replaceState(null,'','#'+records[index].person.id);archive(index,false);break;
    case 'retry':void retry?.();break;
    case 'home':home();break;
  }
});
document.querySelector('#ritual-link').addEventListener('click',event=>{event.preventDefault();openLifes();});
document.querySelector('#archive-link').addEventListener('click',event=>{event.preventDefault();openArchive();});
function openLocation(){
  const query = new URLSearchParams(location.search);
  if(query.has('life')) linkedLife(query);
  else if(query.get('page')==='archive') archive();
  else if(location.hash==='#lives' || location.hash==='#map') {
    if(location.hash==='#map') history.replaceState(null,'','./#lives');
    lives(Math.max(0,people.findIndex(item=>item.id===person?.id)));
  }
  else home();
}
addEventListener('popstate',openLocation);
addEventListener('storage',event=>{ if(event.key?.startsWith(entryPrefix)&&view==='archive')archive(undefined,false); });
openLocation();
