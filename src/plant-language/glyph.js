import { specimenRoots } from './specimen-roots.js';
import { toneGlyphs, specimenGrammar } from './tone-glyphs.js';
import { botanicalSlot, botanicalWeight } from './botanical.js';

const W = 120;
const H = 200;
const fmt = number => Number(number.toFixed(2));
const escape = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]);

function makeLayers() {
  return { guides: [], stem: [], strokes: [], nodes: [], diacritics: [] };
}

function specimenPath(glyph, x, y, scale, mirror = 1, strokeWidth = 0) {
  const [cx, cy] = glyph.center;
  const stroke = strokeWidth
    ? `stroke="currentColor" stroke-width="${fmt(strokeWidth / scale)}" stroke-linejoin="round"`
    : 'stroke="none"';
  return `<path fill="currentColor" ${stroke} transform="translate(${fmt(x)} ${fmt(y)}) scale(${scale * mirror} ${scale}) translate(${-cx} ${-cy})" d="${glyph.path}"/>`;
}

export function roundedPersonMark(turns, x = 0, y = 0, scale = 1, backing = false) {
  const pitch = 6.3;
  const startRadius = 4.8;
  const rate = pitch / (2 * Math.PI);
  const step = Math.PI / 4;
  const point = (t, tangent = 0) => {
    const angle = t + Math.PI / 2;
    const r = startRadius + t * rate;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return `${fmt(r * c + tangent * (rate * c - r * s))} ${fmt(r * s + tangent * (rate * s + r * c))}`;
  };
  let d = `M${point(0)}`;
  for (let i = 0; i < turns * 8; i++) {
    const start = i * step;
    const end = start + step;
    d += ` C${point(start, step / 3)} ${point(end, -step / 3)} ${point(end)}`;
  }
  const innerClearance = startRadius + (turns - 1) * pitch + pitch / 2;
  return `<g class="person-spiral" data-person="${turns}" transform="translate(${fmt(x)} ${fmt(y)}) scale(${scale})">
    ${backing ? `<circle r="${fmt(innerClearance)}" fill="white" stroke="none"/>` : ''}
    <path d="${d}" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

// Each half of the swaying stem meets the centerline with a vertical tangent.
export function specimenStem(x, start, end, bow) {
  const third = (end - start) / 3;
  const middle = (start + end) / 2;
  const d = `M${x} ${fmt(start)} C${x} ${fmt(start + third)} ${x + bow} ${fmt(middle - third / 2)} ${x + bow} ${fmt(middle)} S${x} ${fmt(end - third)} ${x} ${fmt(end)}`;
  return `<path class="stem" data-y-start="${start}" data-y-end="${end}" d="${d}"/>`;
}

function specimenSlot(root, x, top, height, rings, standalone) {
  const [offsetX, offsetY, nodeY, outlines] = specimenRoots[root.name];
  const inset = height * 0.07;
  const scale = (height - 2 * inset) / 126;
  const cy = top + inset + nodeY * scale;
  const bow = span => Math.min(6, span * 0.13);
  const radius = 5.4;
  const stems = specimenStem(x, top, cy, -bow(cy - top))
    + specimenStem(x, cy, top + height, bow(top + height - cy));
  const paths = outlines.map(d => `<path d="${d}"/>`).join('');
  const branches = `<g fill="currentColor" stroke="none" transform="translate(${x} ${fmt(top + inset)}) scale(1 ${scale}) translate(${offsetX} ${offsetY})">${paths}</g>`;
  const node = standalone
    ? `<circle class="force-ring" cx="${x}" cy="${fmt(cy)}" r="${radius}" fill="white"/>`
    : roundedPersonMark(rings, x, cy, 0.65, true);
  return { stems, branches, node };
}

function appendModule(layers, module, roots, left, top, joins = {}, options = {}) {
  if (module.textOnly) return;
  const names = module.verbs || [];
  if (!names.length || names.length > 3) throw new Error('한 기호에는 동사 1~3개가 필요합니다.');
  const n = names.length;
  const slotH = H / n;
  const lookup = new Map(roots.map(root => [root.name, root]));

  layers.guides.push(`<rect x="${left}" y="${top}" width="120" height="200"/>`);
  for (let i = 1; i < n; i++) layers.guides.push(`<line x1="${left}" y1="${fmt(top + i * slotH)}" x2="${left + W}" y2="${fmt(top + i * slotH)}"/>`);

  for (let i = 0; i < n; i++) {
    const root = lookup.get(names[i]);
    if (!root) throw new Error(`알 수 없는 동사: ${names[i]}`);
    // Verb order is read from the bottom upward: index 0 grows from the base.
    const ty = top + (n - 1 - i) * slotH;
    const label = escape(`${root.name} (${root.meaning})`);
    const rings = Math.max(1, Math.min(3, Number(module.rings?.[i] || 1)));
    if (options.specimenRoots && specimenRoots[root.name]) {
      const slot = specimenSlot(root, left + W / 2, ty, slotH, rings, !module.rings?.[i]);
      layers.stem.push(slot.stems);
      layers.strokes.push(`<g class="slot-path" data-verb="${escape(root.name)}" aria-label="${label}">${slot.branches}</g>`);
      layers.nodes.push(slot.node);
    } else {
      const slot = botanicalSlot(root, left + W / 2, ty, slotH, rings, i < n - 1 || joins.top, i > 0 || joins.bottom, options.spiralPerson);
      layers.stem.push(slot.stems);
      layers.strokes.push(`<g class="slot-path" data-verb="${escape(root.name)}" aria-label="${label}">${slot.branches}</g>`);
      if (slot.person) layers.nodes.push(`<g class="person-spiral" data-person="${rings}">${slot.person}</g>`);
      else for (const radius of slot.radii) layers.nodes.push(`<circle class="force-ring" data-verb="${escape(root.name)}" cx="${fmt(left + 60)}" cy="${fmt(slot.cy)}" r="${radius}"/>`);
    }
  }

  const boundaries = n === 1 ? [top + 100] : Array.from({ length: n - 1 }, (_, i) => top + (i + 1) * slotH);
  boundaries.forEach((boundary, index) => {
    const count = Math.max(0, Math.min(3, Number(module.ticks?.[index] || 0)));
    const tone = toneGlyphs[count];
    if (tone && options.spiralPerson) {
      const scale = 0.38;
      // The specimen body is a filled 4-unit outline before scaling.
      const mark = specimenPath(specimenGrammar.tones[count], left + W / 2, boundary,
        scale, 1, (options.specimenRoots ? 4 : botanicalWeight) - 4 * scale);
      layers.diacritics.push(`<g class="tone-mark tone-${count}">${mark}</g>`);
    } else if (tone) {
      const scale = 0.72;
      const [, , vbWidth, vbHeight] = tone.viewBox.split(' ').map(Number);
      const tx = left + (W - vbWidth * scale) / 2;
      const ty = boundary - (vbHeight * scale) / 2;
      const paths = tone.paths.map(path => `<path stroke-width="${fmt(botanicalWeight / scale)}" d="${escape(path)}"/>`).join('');
      layers.diacritics.push(`<g class="tone-mark tone-${count}" transform="translate(${fmt(tx)} ${fmt(ty)}) scale(${scale})" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`);
    }
  });

  const dots = (side, count) => {
    const amount = Math.max(0, Math.min(2, Number(count || 0)));
    if (options.spiralPerson && amount) {
      const x = left + (side === 'past' ? 8 : 112);
      const mark = specimenPath(specimenGrammar.tense[amount], x, top + 100, 0.65, side === 'future' ? -1 : 1);
      layers.diacritics.push(`<g class="tense-mark" data-side="${side}" data-count="${amount}">${mark}</g>`);
      return;
    }
    const ys = amount === 2 ? [top + 94, top + 106] : [top + 100];
    ys.slice(0, amount).forEach(y => layers.diacritics.push(`<circle class="tense-dot" data-side="${side}" cx="${left + (side === 'past' ? 8 : 112)}" cy="${fmt(y)}" r="1.8"/>`));
  };
  dots('past', module.pastDots);
  dots('future', module.futureDots);
}

function toSvg(layers, width, height, options = {}) {
  const weight = options.specimenRoots ? 4 : botanicalWeight;
  const ink = escape(options.ink || '#000000');
  const guideStyle = options.guides ? '' : ' display="none"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" overflow="visible" fill="none" color="${ink}" role="img" aria-label="${escape(options.label || '식물언어 기호')}">
<g id="grid-guides" data-name="Grid guides"${guideStyle} stroke="#a3b7a5" stroke-width="0.6" stroke-dasharray="2 2">${layers.guides.join('')}</g>
<g id="vertical-stem" data-name="Vertical stem" stroke="${ink}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round">${layers.stem.join('')}</g>
<g id="verb-strokes" data-name="Verb strokes" stroke="${ink}" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round">${layers.strokes.join('')}</g>
<g id="force-nodes" data-name="Force nodes" stroke="${ink}" stroke-width="${weight}">${layers.nodes.join('')}</g>
<g id="diacritics" data-name="Diacritics" stroke="${ink}" stroke-width="1.8" fill="${ink}">${layers.diacritics.join('')}</g>
</svg>`;
}

export function renderGlyph(module, roots, options = {}) {
  const layers = makeLayers();
  appendModule(layers, module, roots, 0, 0, {}, options);
  return toSvg(layers, W, H, { ...options, label: module.verbs.join(' · ') });
}

export function renderSentence(modules, mode, roots, options = {}) {
  if (!modules.length) return '';
  const layers = makeLayers();
  const unified = mode === 'unified';
  const width = unified ? W : modules.length * 140 - 20;
  const height = unified ? modules.length * H : H;
  modules.forEach((module, i) => {
    const left = unified ? 0 : i * 140;
    const top = unified ? (modules.length - 1 - i) * H : 0;
    const joins = unified ? {
      top: Boolean(modules[i + 1] && !modules[i + 1].textOnly),
      bottom: Boolean(modules[i - 1] && !modules[i - 1].textOnly),
    } : {};
    const target = options.moduleReveal ? makeLayers() : layers;
    appendModule(target, module, roots, left, top, joins, options);
    if (options.moduleReveal) {
      for (const key of Object.keys(target)) {
        if (!target[key].length) continue;
        const content = target[key].join('');
        layers[key].push(['strokes', 'nodes', 'diacritics'].includes(key)
          ? `<g data-growth-module="${i}">${content}</g>`
          : content);
      }
    }
  });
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
    stems.push(`<g id="cell-${number}-stem">${cell.stem.join('')}</g>`);
    strokes.push(`<g id="cell-${number}-strokes">${cell.strokes.join('')}</g>`);
    nodes.push(`<g id="cell-${number}-nodes">${cell.nodes.join('')}</g>`);
  }));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1420" height="2080" viewBox="0 0 1420 2080" fill="none" role="img" aria-label="식물언어 9×9 매트릭스">
<rect id="paper" x="0" y="0" width="1420" height="2080" fill="#ffffff"/>
<g id="grid-guides" data-name="Matrix grid" stroke="#000000" stroke-width="1">${guides.join('')}</g>
<g id="vertical-stem" data-name="Vertical stems" stroke="#000000" stroke-width="${botanicalWeight}" stroke-linecap="round" stroke-linejoin="round">${stems.join('')}</g>
<g id="verb-strokes" data-name="Verb strokes" stroke="#000000" stroke-width="${botanicalWeight}" stroke-linecap="round" stroke-linejoin="round">${strokes.join('')}</g>
<g id="force-nodes" data-name="Force nodes" stroke="#000000" stroke-width="${botanicalWeight}">${nodes.join('')}</g>
<g id="diacritics" data-name="Diacritics"></g>
<g id="matrix-labels" data-name="Editable row and column labels" fill="#000000" font-family="sans-serif" font-size="16">${labels.join('')}</g>
</svg>`;
}
