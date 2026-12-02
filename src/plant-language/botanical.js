export const botanicalWeight = 5;

// Each arm has a side, two Bézier handles, an endpoint, and a curl radius.
// Vertical coordinates are relative to the ring and to the room in its slot.
const arms = {
  a1: [[-1, 27, .85, 42, .72, 35, .48, 9]],
  a2: [[1, 22, -.25, 37, .96, 43, .70, 8]],
  a3: [[-1, 30, -.88, 48, -.72, 46, .17, 10]],
  a4: [[1, 22, .10, 28, -.82, 46, -.68, 8]],
  a5: [[1, 25, -.15, 42, -.54, 40, -.77, 9], [-1, 27, -.10, 36, -.47, 36, -.55, 6]],
  a6: [[1, 26, .85, 49, .80, 43, .20, 9]],
  a7: [[1, 22, -.20, 27, -.86, 45, -.73, 8]],
  a8: [[1, 23, -.53, 34, .38, 45, -.20, 8]],
  a9: [[1, 20, -.25, 32, -.88, 47, -.67, 7]],
  b1: [[-1, 23, .18, 34, .83, 46, .68, 8], [1, 23, -.12, 35, -.85, 46, -.70, 8]],
  b2: [[-1, 25, -.68, 46, -.83, 44, -.20, 9], [1, 20, .89, 46, .78, 45, .28, 9]],
  b3: [[-1, 24, .56, 42, -.03, 40, -.62, 9], [1, 24, .56, 42, -.03, 40, -.62, 9]],
  b4: [[-1, 22, .42, 32, -.53, 44, -.72, 8]],
  b5: [[-1, 24, -.20, 31, .68, 45, .53, 7]],
  b6: [[-1, 23, .22, 35, .60, 46, .38, 7], [1, 23, .25, 34, .69, 45, .51, 7]],
  b7: [[-1, 25, -.66, 35, -.79, 45, -.52, 8], [1, 22, -.58, 34, -.52, 41, -.27, 7]],
  b8: [[1, 24, -.06, 46, -.27, 42, -.73, 9]],
  b9: [[-1, 26, .66, 46, .86, 45, .26, 9], [1, 25, -.65, 43, -.72, 42, -.36, 7]],
};

const point = (x, y) => [x, y];
const xy = p => p.map(n => Number(n.toFixed(2))).join(' ');
const offset = (p, angle, distance) => point(p[0] + Math.cos(angle) * distance, p[1] + Math.sin(angle) * distance);
const curve = (a, b, end) => `C${xy(a)} ${xy(b)} ${xy(end)}`;
const terminal = (p, radius = 4.5) => `<circle class="ball-terminal" cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="${radius}" fill="currentColor" stroke="none"/>`;

// A circular arc along the ring's shoulder closes the fillet outside its hole.
function fillet(center, radius, angle, reach = 5.5) {
  const outer = radius + botanicalWeight / 2 - .35;
  const a = offset(center, angle - .48, outer);
  const b = offset(center, angle + .48, outer);
  const neck = offset(center, angle, radius + reach);
  const left = offset(neck, angle - Math.PI / 2, 1.5);
  const right = offset(neck, angle + Math.PI / 2, 1.5);
  const shoulder = offset(center, angle, outer + 1);
  return `<path class="liquid-fillet" fill="currentColor" stroke="none" d="M${xy(a)} Q${xy(shoulder)} ${xy(left)} L${xy(right)} Q${xy(shoulder)} ${xy(b)} A${outer} ${outer} 0 0 0 ${xy(a)} Z"/>`;
}

function personSpiral(center, turns) {
  // The outer tip ends below the node, where the lower stem can join it.
  const pitch = 6.3;
  const startRadius = 3.5;
  const startAngle = Math.PI / 2;
  const rate = pitch / (2 * Math.PI);
  const position = t => offset(center, startAngle + t, startRadius + t * rate);
  const handle = (t, step) => {
    const angle = startAngle + t;
    const radius = startRadius + t * rate;
    const [x, y] = position(t);
    return point(x + step * (rate * Math.cos(angle) - radius * Math.sin(angle)),
      y + step * (rate * Math.sin(angle) + radius * Math.cos(angle)));
  };
  const step = Math.PI / 4;
  let d = 'M' + xy(position(0));
  for (let i = 0; i < turns * 8; i++) {
    const start = i * step;
    const end = start + step;
    d += curve(handle(start, step / 3), handle(end, -step / 3), position(end));
  }
  const [tipX, tipY] = position(0);
  // The closed lobe overlaps the round stroke and widens only toward the center.
  const lobe = `M${xy(point(tipX - 3, tipY + 1))} q 2 -5 5 -4 q 4 1 2 5 q -2 3 -7 1 Z`;
  return `<path d="${d}" stroke-linecap="round"/><path d="${lobe}" fill="currentColor" stroke="none"/>`;
}

export function botanicalSlot(root, x, top, height, rings, joinedTop, joinedBottom, spiral = false) {
  const radii = Array.from({ length: rings }, (_, index) => 7 + index * 6.3);
  const radius = spiral ? 3.5 + rings * 6.3 : radii.at(-1);
  const joinRadius = angle => {
    if (!spiral) return radius;
    const arc = (Math.PI / 2 - angle + 2 * Math.PI) % (2 * Math.PI);
    return radius - arc * 6.3 / (2 * Math.PI);
  };
  const padding = radius + 7;
  const cy = top + Math.max(padding, Math.min(height - padding, height * root.nodeY / root.height));
  const center = point(x, cy);
  const topPoint = point(x, top + (joinedTop ? 0 : 6));
  const bottomPoint = point(x, top + height - (joinedBottom ? 0 : 6));
  const topJoin = offset(center, -Math.PI / 2, joinRadius(-Math.PI / 2));
  const bottomJoin = offset(center, Math.PI / 2, radius);
  const stemPath = (start, end, bow) => {
    const step = (end[1] - start[1]) / 4;
    const midpoint = point(x + bow, (start[1] + end[1]) / 2);
    const d = 'M' + xy(start)
      + curve(point(x, start[1] + step), point(x + bow, midpoint[1] - step), midpoint)
      + curve(point(x + bow, midpoint[1] + step), point(x, end[1] - step), end);
    return `<path class="stem" data-y-start="${start[1]}" data-y-end="${end[1]}" d="${d}"/>`;
  };
  const bow = (end, start) => Math.min(13, (end[1] - start[1]) * .29);
  const shoulder = (radius, angle, reach) => spiral ? '' : fillet(center, radius, angle, reach);
  const stems = stemPath(topPoint, topJoin, -bow(topJoin, topPoint))
    + stemPath(bottomJoin, bottomPoint, bow(bottomPoint, bottomJoin))
    + shoulder(joinRadius(-Math.PI / 2), -Math.PI / 2, Math.min(5.5, topJoin[1] - topPoint[1]))
    + shoulder(radius, Math.PI / 2, Math.min(5.5, bottomPoint[1] - bottomJoin[1]))
    + (joinedTop ? '' : terminal(topPoint, 3.2))
    + (joinedBottom ? '' : terminal(bottomPoint, 3.2));

  const y = value => cy + value * Math.max(0, value < 0 ? cy - top - 13 : top + height - cy - 13);
  const branches = arms[root.id].map(([side, h1x, h1y, h2x, h2y, ex, ey, r]) => {
    const angle = side > 0 ? 0 : Math.PI;
    const branchRadius = joinRadius(angle);
    const start = offset(center, angle, branchRadius);
    const first = point(x + side * Math.max(h1x + h1y * 2, radius + 7), cy);
    const last = point(x + side * h2x, y(h2y));
    const tip = point(x + side * ex, y(ey));
    const heading = Math.atan2(tip[1] - last[1], tip[0] - last[0]);
    const candidates = [-1, 1].map(turn => {
      const circle = offset(tip, heading + turn * Math.PI / 2, r);
      const interior = offset(circle, heading + Math.PI, r * .34);
      const end = offset(circle, heading + turn * Math.PI / 2, r);
      // The translator's short hook keeps an open silhouette beside the person spiral.
      const hookRadius = r * 0.8;
      const hookCenter = offset(tip, heading + turn * Math.PI / 2, hookRadius);
      const hookAngle = heading + turn * (Math.PI / 3 - Math.PI / 2);
      const hookEnd = offset(hookCenter, hookAngle, hookRadius);
      if (spiral) {
        const clearance = Math.min(
          hookEnd[1] - top, top + height - hookEnd[1],
          57 - Math.abs(hookEnd[0] - x), Math.hypot(hookEnd[0] - x, hookEnd[1] - cy) - radius,
        );
        return { turn, hookEnd, hookRadius, clearance };
      }
      const clearance = Math.min(circle[1] - top, top + height - circle[1],
        57 - Math.abs(circle[0] - x), Math.hypot(circle[0] - x, circle[1] - cy) - radius);
      return { turn, circle, interior, end, clearance };
    });
    const { turn, circle, interior, end, hookEnd, hookRadius } = candidates.sort((a, b) => b.clearance - a.clearance)[0];
    const sweep = turn === 1 ? 1 : 0;
    const branch = 'M' + xy(start) + curve(first, last, tip);
    if (spiral) {
      return `<path class="branch-hook" d="${branch}A${hookRadius} ${hookRadius} 0 0 ${sweep} ${xy(hookEnd)}"/>`;
    }
    const middle = offset(circle, heading, r);
    const d = branch
      + `A${r} ${r} 0 0 ${sweep} ${xy(middle)} A${r} ${r} 0 0 ${sweep} ${xy(end)}`
      + curve(offset(end, heading + Math.PI, r * .48), offset(interior, heading + turn * Math.PI / 2, r * .6), interior);
    return `<path d="${d}"/>` + shoulder(branchRadius, angle) + terminal(interior);
  }).join('');
  return { stems, branches, cy, radii, person: spiral ? personSpiral(center, rings) : null };
}
