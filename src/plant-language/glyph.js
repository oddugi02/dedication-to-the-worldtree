import { toneGlyphs } from './tone-glyphs.js';

const W = 120;
const H = 200;
const fmt = number => Number(number.toFixed(2));
const escape = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]);

function makeLayers() {
  return { guides: [], stem: [], strokes: [], nodes: [], diacritics: [] };
}

function appendModule(layers, module, roots, left, top) {
  const names = module.verbs || [];
  if (!names.length || names.length > 3) throw new Error('한 기호에는 동사 1~3개가 필요합니다.');
  const n = names.length;
  const slotH = H / n;
  const lookup = new Map(roots.map(root => [root.name, root]));
  const circleSizes = { 1: [7, 10, 13], 2: [5, 7, 9], 3: [3.3, 4.7, 6] }[n];

  layers.guides.push(`<rect x="${left}" y="${top}" width="120" height="200"/>`);
  for (let i = 1; i < n; i++) layers.guides.push(`<line x1="${left}" y1="${fmt(top + i * slotH)}" x2="${left + W}" y2="${fmt(top + i * slotH)}"/>`);

  for (let i = 0; i < n; i++) {
    const root = lookup.get(names[i]);
    if (!root) throw new Error(`알 수 없는 동사: ${names[i]}`);
    const sx = W / root.width;
    const sy = slotH / root.height;
    const tx = left + W / 2 - root.stemX * sx;
    // Verb order is read from the bottom upward: index 0 grows from the base.
    const ty = top + (n - 1 - i) * slotH;
    const label = escape(`${root.name} (${root.meaning})`);
    layers.strokes.push(`<g class="slot-path" data-verb="${escape(root.name)}" aria-label="${label}" transform="translate(${fmt(tx)} ${fmt(ty)}) scale(${fmt(sx)} ${fmt(sy)})">${root.paths.map(path => `<path vector-effect="non-scaling-stroke" d="${escape(path)}"/>`).join('')}</g>`);
    const cy = fmt(ty + root.nodeY * sy);
    const rings = Math.max(1, Math.min(3, Number(module.rings?.[i] || 1)));
    for (let ring = 0; ring < rings; ring++) layers.nodes.push(`<circle class="force-ring" data-verb="${escape(root.name)}" cx="${fmt(left + 60)}" cy="${cy}" r="${circleSizes[ring]}"/>`);
  }

  const boundaries = n === 1 ? [top + 100] : Array.from({ length: n - 1 }, (_, i) => top + (i + 1) * slotH);
  boundaries.forEach((boundary, index) => {
    const count = Math.max(0, Math.min(3, Number(module.ticks?.[index] || 0)));
    const tone = toneGlyphs[count];
    if (tone) {
      const scale = 0.72;
      const [, , vbWidth, vbHeight] = tone.viewBox.split(' ').map(Number);
      const tx = left + (W - vbWidth * scale) / 2;
      const ty = boundary - (vbHeight * scale) / 2;
      const paths = tone.paths.map(path => `<path vector-effect="non-scaling-stroke" stroke-width="2.4" d="${escape(path)}"/>`).join('');
      layers.diacritics.push(`<g class="tone-mark tone-${count}" transform="translate(${fmt(tx)} ${fmt(ty)}) scale(${scale})" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`);
    }
  });

  const dots = (side, count) => {
    const amount = Math.max(0, Math.min(2, Number(count || 0)));
    const ys = amount === 2 ? [top + 94, top + 106] : [top + 100];
    ys.slice(0, amount).forEach(y => layers.diacritics.push(`<circle class="tense-dot" data-side="${side}" cx="${left + (side === 'past' ? 8 : 112)}" cy="${fmt(y)}" r="1.8"/>`));
  };
  dots('past', module.pastDots);
  dots('future', module.futureDots);
}

function toSvg(layers, width, height, options = {}) {
  const ink = escape(options.ink || '#25372d');
  const guideStyle = options.guides ? '' : ' display="none"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" overflow="visible" fill="none" role="img" aria-label="${escape(options.label || '식물언어 기호')}">
<g id="grid-guides" data-name="Grid guides"${guideStyle} stroke="#a3b7a5" stroke-width="0.6" stroke-dasharray="2 2">${layers.guides.join('')}</g>
<g id="vertical-stem" data-name="Vertical stem" stroke="${ink}" stroke-width="1.8">${layers.stem.join('')}</g>
<g id="verb-strokes" data-name="Verb strokes" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${layers.strokes.join('')}</g>
<g id="force-nodes" data-name="Force nodes" stroke="${ink}" stroke-width="1.8">${layers.nodes.join('')}</g>
<g id="diacritics" data-name="Diacritics" stroke="${ink}" stroke-width="1.8" fill="${ink}">${layers.diacritics.join('')}</g>
</svg>`;
}

export function renderGlyph(module, roots, options = {}) {
  const layers = makeLayers();
  appendModule(layers, module, roots, 0, 0);
  layers.stem.push('<line class="stem" x1="60" y1="0" x2="60" y2="200"/>');
  return toSvg(layers, W, H, { ...options, label: module.verbs.join(' · ') });
}

export function renderSentence(modules, mode, roots, options = {}) {
  if (!modules.length) return '';
  const layers = makeLayers();
  const unified = mode === 'unified';
  const width = unified ? W : modules.length * 140 - 20;
  const height = unified ? modules.length * H : H;
  modules.forEach((module, i) => {
    if (module.textOnly) return;
    const left = unified ? 0 : i * 140;
    const top = unified ? (modules.length - 1 - i) * H : 0;
    appendModule(layers, module, roots, left, top);
    if (!unified) layers.stem.push(`<line class="stem" x1="${left + 60}" y1="0" x2="${left + 60}" y2="200"/>`);
  });
  if (unified) {
    let runEnd = modules.length;
    for (let i = modules.length - 1; i >= -1; i--) {
      if (i >= 0 && !modules[i].textOnly) continue;
      if (i + 1 < runEnd) {
        layers.stem.unshift(`<line class="stem" x1="60" y1="${(modules.length - runEnd) * H}" x2="60" y2="${(modules.length - i - 1) * H}"/>`);
      }
      runEnd = i;
    }
  }
  return toSvg(layers, width, height, { ...options, label: '식물언어 문장' });
}

export function renderMatrixSheet(roots) {
  const a = roots.filter(root => root.group === 'A');
  const b = roots.filter(root => root.group === 'B');
  if (a.length !== 9 || b.length !== 9) throw new Error('9×9 표에는 A와 B 어근이 각각 9개 필요합니다.');
  const guides = ['<rect x="20" y="20" width="1380" height="2040"/>'];
  const stems = [];
  const strokes = [];
  const nodes = [];
  const labels = ['<text x="80" y="56" text-anchor="middle">A × B</text>'];
  guides.push('<line x1="140" y1="20" x2="140" y2="2060"/>');
  guides.push('<line x1="20" y1="80" x2="1400" y2="80"/>');
  for (let col = 1; col < 9; col++) guides.push(`<line x1="${140 + col * 140}" y1="20" x2="${140 + col * 140}" y2="2060"/>`);
  for (let row = 1; row < 9; row++) guides.push(`<line x1="20" y1="${80 + row * 220}" x2="1400" y2="${80 + row * 220}"/>`);
  b.forEach((root, col) => labels.push(`<text class="matrix-label" x="${210 + col * 140}" y="56" text-anchor="middle">${escape(root.name)}</text>`));
  a.forEach((root, row) => labels.push(`<text class="matrix-label" x="80" y="${196 + row * 220}" text-anchor="middle">${escape(root.name)}</text>`));

  a.forEach((first, row) => b.forEach((second, col) => {
    const number = String(row * 9 + col + 1).padStart(2, '0');
    const left = 150 + col * 140;
    const top = 90 + row * 220;
    const cell = makeLayers();
    appendModule(cell, { verbs: [first.name, second.name] }, roots, left, top);
    stems.push(`<g id="cell-${number}-stem"><line class="stem" x1="${left + 60}" y1="${top}" x2="${left + 60}" y2="${top + 200}"/></g>`);
    strokes.push(`<g id="cell-${number}-strokes">${cell.strokes.join('')}</g>`);
    nodes.push(`<g id="cell-${number}-nodes">${cell.nodes.join('')}</g>`);
  }));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1420" height="2080" viewBox="0 0 1420 2080" fill="none" role="img" aria-label="식물언어 9×9 매트릭스">
<rect id="paper" x="0" y="0" width="1420" height="2080" fill="#ffffff"/>
<g id="grid-guides" data-name="Matrix grid" stroke="#000000" stroke-width="1">${guides.join('')}</g>
<g id="vertical-stem" data-name="Vertical stems" stroke="#000000" stroke-width="1.8">${stems.join('')}</g>
<g id="verb-strokes" data-name="Verb strokes" stroke="#000000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${strokes.join('')}</g>
<g id="force-nodes" data-name="Force nodes" stroke="#000000" stroke-width="1.8">${nodes.join('')}</g>
<g id="diacritics" data-name="Diacritics"></g>
<g id="matrix-labels" data-name="Editable row and column labels" fill="#000000" font-family="sans-serif" font-size="16">${labels.join('')}</g>
</svg>`;
}
