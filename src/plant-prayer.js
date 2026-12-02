import {renderSentence} from './plant-language/glyph.js?v=d7cb0a9';
import {translateInput} from './plant-language/language.js';

const translator = 'https://plant-language-translator.onrender.com/api/translate';
const actions = ['품다', '막아내다', '내어주다', '세우다', '나아가다', '담다'];
let rootData;

export function prayerLines(person) {
  const primary = person.growth.indexOf(Math.max(...person.growth));
  const episode = person.evidence?.[primary] || person.story?.[2] || person.story?.[0] || '';
  const sentences = episode.match(/[^.!?。]+[.!?。]?/gu) ?? [];
  const line = sentences.at(-1)?.trim() ?? '';
  return [line, '이 삶에 깃든 빛이 세계수에 닿기를.'].filter(Boolean);
}

export async function translatePrayer(sentence) {
  const response = await fetch(translator, {
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({sentence}),
    signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error('기도문을 번역하지 못했습니다.');
  const {modules} = await response.json();
  if (!Array.isArray(modules) || !modules.some(module => module.verbs?.length && !module.textOnly)) {
    throw new Error('줄기형 번역 결과가 없습니다.');
  }
  return modules;
}

export async function prayerGlyph(person, sentence) {
  rootData ??= fetch(new URL('./plant-language/roots.json?v=d7cb0a9',import.meta.url)).then(response => {
    if (!response.ok) throw new Error('식물언어 사전을 불러오지 못했습니다.');
    return response.json();
  }).catch(error => { rootData=undefined; throw error; });
  const [roots, translation] = await Promise.all([
    rootData,
    translatePrayer(sentence).catch(()=>null)
  ]);
  const primary = person.growth.indexOf(Math.max(...person.growth));
  const fallback = actions[primary] ?? '품다';
  const render = entries => {
    const modules = entries.filter(module => !module.textOnly);
    const stems = [];
    for (let i=0; i<modules.length; i+=3) {
      const group = modules.slice(i,i+3);
      stems.push({count:group.length,svg:renderSentence(group,'unified',roots,{ink:'#edf1c8',specimenRoots:true,spiralPerson:true,moduleReveal:true})});
    }
    return stems;
  };
  if (translation) {
    try { return {stems:render(translation),live:true}; }
    catch { /* An incompatible response uses the existing local prayer. */ }
  }
  return {stems:render(translateInput(fallback + '+담다, 향하다+닿다', roots).modules),live:false};
}
