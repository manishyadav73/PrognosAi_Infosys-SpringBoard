const NS = 'http://www.w3.org/2000/svg';
export const engineTag = (id) => String(id).padStart(3, '0');
export const channel = (index) => 'S' + String(index + 1).padStart(2, '0');
export const decimal = (value) => Number(value.toFixed(4)).toString();
function svgNode(tag, attributes, content) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (content !== undefined) node.textContent = content;
  return node;
}
function line(svg, x1, y1, x2, y2, style = 'gridline') {
  svg.append(svgNode('line', { x1, y1, x2, y2, class: style }));
}
function label(svg, x, y, value, align = 'start') {
  svg.append(svgNode('text', { x, y, 'text-anchor': align, class: 'plot-axis' }, value));
}

export function trace(sensor) {
  const figure = document.createElement('figure');
  figure.className = 'chart';
  const heading = document.createElement('strong');
  heading.textContent = 'Sensor ' + channel(sensor);
  const svg = svgNode('svg', {
    viewBox: '0 0 306 136',
    tabindex: 0,
    role: 'img',
    'aria-label': 'Readings for ' + channel(sensor),
  });
  const readout = document.createElement('output');
  figure.append(heading, svg, readout);
  let samples = [],
    cycles = [],
    xs,
    ys,
    position = 0,
    cursor;
  function inspect(i) {
    position = Math.max(0, Math.min(samples.length - 1, i));
    const x = xs(position),
      y = ys(samples[position]);
    cursor.replaceChildren(
      svgNode('path', { d: 'M' + x + ' 10V108 M47 ' + y + 'H295', class: 'cross', fill: 'none' }),
      svgNode('circle', { cx: x, cy: y, r: 3, fill: 'var(--ink)' }),
    );
    readout.textContent = 'Cycle ' + cycles[position] + ' · ' + decimal(samples[position]) + ' raw';
  }
  svg.onpointermove = (event) => {
    const local = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      svg.getScreenCTM().inverse(),
    );
    inspect(Math.round(((local.x - 47) / 248) * (samples.length - 1)));
  };
  svg.onpointerleave = () => inspect(samples.length - 1);
  svg.onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    inspect(
      { Home: 0, End: samples.length - 1, ArrowLeft: position - 1, ArrowRight: position + 1 }[
        event.key
      ],
    );
  };
  function update(rows, observed) {
    samples = rows.map((row) => row[sensor]);
    cycles = observed;
    const lo = Math.min(...samples),
      hi = Math.max(...samples);
    xs = (i) => 47 + (i * 248) / Math.max(1, samples.length - 1);
    ys = (value) => (lo === hi ? 59 : 108 - ((value - lo) * 98) / (hi - lo));
    svg.replaceChildren();
    for (const y of [10, 59, 108]) line(svg, 47, y, 295, y);
    for (const x of [47, 109, 171, 233, 295]) line(svg, x, 10, x, 108);
    label(svg, 42, 16, decimal(hi), 'end');
    if (hi !== lo) label(svg, 42, 108, decimal(lo), 'end');
    label(svg, 47, 128, cycles[0]);
    label(svg, 171, 128, 'cycle', 'middle');
    label(svg, 295, 128, cycles.at(-1), 'end');
    svg.append(
      svgNode('polyline', {
        points: samples.map((v, i) => xs(i) + ',' + ys(v)).join(' '),
        class: 'trace',
      }),
    );
    cursor = svgNode('g', {});
    svg.append(cursor);
    heading.textContent = 'Sensor ' + channel(sensor) + (lo === hi ? ' · constant' : '');
    inspect(samples.length - 1);
  }
  return { figure, update };
}

export function scatter(engines, choose) {
  const root = document.getElementById('scatter'),
    misses = document.getElementById('misses');
  root.replaceChildren();
  misses.replaceChildren();
  if (!engines.length) return;
  const svg = svgNode('svg', {
    viewBox: '0 0 420 244',
    role: 'img',
    'aria-label': 'Scatter plot of actual and predicted remaining life in cycles',
  });
  const max =
    Math.ceil(Math.max(1, ...engines.map((e) => Math.max(e.actual_rul, e.predicted_rul))) / 20) *
    20;
  const x = (v) => 57 + (v / max) * 342,
    y = (v) => 197 - (v / max) * 175;
  for (let i = 0; i <= 4; i++) {
    const tick = (max * i) / 4;
    line(svg, x(tick), 22, x(tick), 197);
    line(svg, 57, y(tick), 399, y(tick));
    label(svg, x(tick), 213, tick, 'middle');
    label(svg, 49, y(tick) + 3, tick, 'end');
  }
  label(svg, 57, 12, 'Predicted RUL (cycles)');
  label(svg, 228, 236, 'Actual RUL (cycles)', 'middle');
  svg.append(svgNode('path', { d: 'M57 197L399 22', class: 'cross' }));
  for (const e of engines) {
    const dot = svgNode('circle', {
      cx: x(e.actual_rul),
      cy: y(e.predicted_rul),
      r: 3.4,
      fill: 'var(--accent)',
      opacity: 0.76,
    });
    dot.append(
      svgNode(
        'title',
        {},
        'Engine ' +
          engineTag(e.engine_id) +
          ' · actual ' +
          e.actual_rul +
          ' · predicted ' +
          e.predicted_rul,
      ),
    );
    dot.onclick = () => choose(e.engine_id);
    svg.append(dot);
  }
  root.append(svg);
  const error = (e) => e.predicted_rul - e.actual_rul;
  for (const e of [...engines]
    .sort((a, b) => Math.abs(error(b)) - Math.abs(error(a)))
    .slice(0, 5)) {
    const button = document.createElement('button');
    button.className = 'miss';
    button.textContent = 'Engine ' + engineTag(e.engine_id);
    const value = document.createElement('strong');
    value.textContent = (error(e) > 0 ? '+' : '') + error(e).toFixed(2) + ' cycles ↗';
    button.append(value);
    button.onclick = () => choose(e.engine_id);
    misses.append(button);
  }
}
