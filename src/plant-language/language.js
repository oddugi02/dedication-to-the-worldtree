const moduleOf = (verbs, extra = {}) => ({ verbs, rings: verbs.map(() => 1), ticks: Array(Math.max(1, verbs.length - 1)).fill(0), pastDots: 0, futureDots: 0, ...extra });

const phrases = new Map([
  ['안녕', moduleOf(['다가가다', '닿다'], { rings: [1, 2], ticks: [1] })],
  ['반가워', moduleOf(['다가가다', '닿다'], { rings: [1, 2], ticks: [1] })],
  ['같이', moduleOf(['스며들다', '얽히다'], { rings: [2, 2], ticks: [2] })],
  ['함께', moduleOf(['스며들다', '얽히다'], { rings: [2, 2], ticks: [2] })],
  ['걷자', moduleOf(['향하다', '나아가다'], { rings: [1, 3], ticks: [3], futureDots: 2 })],
  ['가자', moduleOf(['향하다', '나아가다'], { rings: [1, 3], ticks: [3], futureDots: 2 })],
  ['이번 주말에는', moduleOf(['응축하다', '향하다'], { ticks: [2], futureDots: 1 })],
  ['이번 주말', moduleOf(['응축하다', '향하다'], { ticks: [2], futureDots: 1 })],
  ['주말에는', moduleOf(['응축하다', '향하다'], { ticks: [2], futureDots: 1 })],
  ['고향에', moduleOf(['스며들다', '얽히다'], { rings: [3, 3], pastDots: 1 })],
  ['고향', moduleOf(['스며들다', '얽히다'], { rings: [3, 3], pastDots: 1 })],
  ['가', moduleOf(['다가가다', '나아가다'], { rings: [1, 2], ticks: [2] })],
  ['가요', moduleOf(['다가가다', '나아가다'], { rings: [1, 2], ticks: [2] })],
  ['사랑해', moduleOf(['담다', '품다'], { rings: [2, 2], ticks: [2] })],
  ['기다려', moduleOf(['웅크리다', '기대다'], { rings: [2, 2], ticks: [2] })],
]);

export function matrixCombinations(roots) {
  const a = roots.filter(root => root.group === 'A');
  const b = roots.filter(root => root.group === 'B');
  return a.flatMap(first => b.map(second => moduleOf([first.name, second.name])));
}

export function translateInput(input, roots) {
  const modules = [];
  const unknown = [];
  const known = new Set(roots.map(root => root.name));
  const clean = token => token.replace(/^[\s“”'"()]+|[\s“”'"().!?…。]+$/gu, '');
  const chunks = String(input || '').split(/[,，\/;\n]+/u).map(chunk => chunk.trim()).filter(Boolean);
  for (const chunk of chunks) {
    if (chunk.includes('+')) {
      const verbs = chunk.split('+').map(clean);
      if (verbs.length >= 1 && verbs.length <= 3 && verbs.every(verb => known.has(verb))) modules.push({ ...moduleOf(verbs), source: chunk });
      else unknown.push(chunk);
      continue;
    }
    const words = chunk.split(/\s+/u).map(clean).filter(Boolean);
    for (let i = 0; i < words.length;) {
      let matched = false;
      for (let length = Math.min(3, words.length - i); length >= 1; length--) {
        const phrase = words.slice(i, i + length).join(' ');
        if (phrases.has(phrase)) {
          const example = phrases.get(phrase);
          modules.push({ ...example, rings: [...example.rings], ticks: [...example.ticks], source: phrase });
          i += length;
          matched = true;
          break;
        }
      }
      if (matched) continue;
      if (known.has(words[i])) modules.push({ ...moduleOf([words[i]]), source: words[i] });
      else unknown.push(words[i]);
      i++;
    }
  }
  return { modules, unknown };
}
