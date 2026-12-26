import { byId as $, connectFleet, request } from './data.js';
import { bindCsv } from './csv.js';
import { channel, decimal, engineTag, scatter, trace } from './charts.js';
import { fleetView, risk, riskName } from './fleet.js';

let engines = [],
  fleet,
  history = null,
  selected = null,
  metadata,
  revision = 0,
  timer = null;
let sensor = 1,
  plots = [],
  variable = [],
  position = 0,
  gaugeMax = 1;

function pause() {
  clearInterval(timer);
  timer = null;
  $('play').textContent = 'Play replay';
}
function rawWindow() {
  if (!history) return null;
  const rows = history.readings.slice(Math.max(0, position - 29), position + 1);
  return [...Array(30 - rows.length).fill(rows[0]), ...rows];
}
function buildTraces() {
  const shown = [...new Set([sensor, ...variable])].slice(0, 3);
  plots = shown.map((index) => trace(index));
  $('charts').replaceChildren(...plots.map((plot) => plot.figure));
}
function method(rows, rul) {
  const samples = rows.map((r) => r[sensor]),
    last = samples.at(-1);
  const mean = samples.reduce((sum, v) => sum + v, 0) / samples.length;
  const deviation = Math.sqrt(
    samples.reduce((sum, v) => sum + (v - mean) ** 2, 0) / samples.length,
  );
  $('method-caption').textContent =
    'Engine ' +
    engineTag(selected.engine_id) +
    ' / cycle ' +
    history.cycles[position] +
    ' / sensor ' +
    channel(sensor);
  $('raw-window').textContent =
    '30 × 21 readings. ' +
    channel(sensor) +
    ' moves from ' +
    decimal(samples[0]) +
    ' to ' +
    decimal(last) +
    '.' +
    (position < 29 ? ' The first reading fills the missing prefix.' : '');
  const features = $('features');
  features.replaceChildren();
  const avg = (values) => values.reduce((sum, n) => sum + n, 0) / values.length;
  const readings = {
    Last: last,
    Mean: mean,
    Std: deviation,
    Slope: (last - samples[0]) / 29,
    'Recent mean': avg(samples.slice(-5)),
    'Mean shift': avg(samples.slice(-10)) - avg(samples.slice(0, 10)),
  };
  for (const [key, value] of Object.entries(readings)) {
    const dt = document.createElement('dt'),
      dd = document.createElement('dd');
    dt.textContent = key;
    dd.textContent = decimal(value);
    features.append(dt, dd);
  }
  $('boost').textContent =
    metadata.feature_count +
    ' inputs enter ' +
    metadata.iterations +
    ' fitted boosting stages. Each tree adds a correction to the estimate.';
  $('method-rul').textContent = rul.toFixed(2) + ' cycles';
}
function draw() {
  const idx = position - history.first_prediction,
    rul = history.predictions[idx],
    cycle = history.cycles[position];
  $('cycle').value = idx;
  $('cycle').setAttribute('aria-valuetext', 'Observed cycle ' + cycle);
  $('at').value = cycle;
  $('rul').textContent = rul.toFixed(2);
  $('priority').textContent = riskName(rul);
  $('plate-risk').textContent = riskName(rul) + ' / ' + rul.toFixed(2) + ' cycles';
  for (const element of [$('plate'), $('instrument')]) {
    element.classList.remove('healthy', 'watch', 'critical');
    element.classList.add(risk(rul));
  }
  $('needle').style.transform = 'scaleX(' + rul / gaugeMax + ')';
  const start = Math.max(0, position - 29);
  const readings = history.readings.slice(start, position + 1),
    cycles = history.cycles.slice(start, position + 1);
  plots.forEach((plot) => plot.update(readings, cycles));
  method(rawWindow(), rul);
}
function resetDetail() {
  pause();
  history = null;
  plots = [];
  $('instrument').hidden = true;
  $('sensor').disabled = true;
  $('sample').disabled = true;
  $('charts').replaceChildren();
  $('constant').textContent = '';
  $('features').replaceChildren();
  for (const id of ['method-rul', 'boost', 'raw-window']) $(id).textContent = '—';
  $('method-caption').textContent = 'Waiting for the selected engine history.';
  $('plate').classList.remove('critical', 'watch', 'healthy');
  $('plate-risk').textContent = 'Awaiting readings';
}
async function choose(id) {
  const current = ++revision;
  resetDetail();
  selected = engines.find((e) => e.engine_id === Number(id));
  fleet.selection(selected.engine_id);
  $('engine').value = selected.engine_id;
  $('engine-title').textContent = 'Engine ' + engineTag(selected.engine_id);
  $('plate-id').textContent = $('engine-title').textContent;
  const state = $('detail-state');
  state.hidden = false;
  state.textContent = 'Loading observed sensor history…';
  try {
    const data = await request('/api/engines/' + selected.engine_id + '/history');
    if (current !== revision) return;
    history = data;
    position = data.cycles.length - 1;
    const constants = [];
    variable = [];
    data.readings[0].forEach((first, i) => {
      (data.readings.some((row) => row[i] !== first) ? variable : constants).push(i);
    });
    $('constant').textContent = constants.length
      ? 'Constant across this engine’s observed history: ' + constants.map(channel).join(', ') + '.'
      : 'All channels vary across this history.';
    $('sensor').replaceChildren(
      ...data.readings[0].map(
        (_, i) => new Option(channel(i) + (constants.includes(i) ? ' · constant' : ''), i),
      ),
    );
    $('sensor').value = sensor;
    $('sensor').disabled = false;
    $('sample').disabled = false;
    $('cycle').max = data.predictions.length - 1;
    $('cycle').disabled = data.predictions.length < 2;
    $('play').disabled = $('cycle').disabled;
    $('first').textContent = 'Cycle ' + data.cycles[data.first_prediction];
    $('last').textContent = 'Cycle ' + data.cycles.at(-1);
    gaugeMax = Math.max(1, ...data.predictions);
    $('gauge-max').textContent = gaugeMax.toFixed(2) + ' cycles · replay max';
    $('benchmark').textContent =
      'At final cycle ' +
      selected.cycle +
      ', the benchmark gives ' +
      selected.actual_rul +
      ' remaining cycles. The model estimated ' +
      selected.predicted_rul.toFixed(2) +
      '.';
    buildTraces();
    draw();
    state.hidden = true;
    $('instrument').hidden = false;
  } catch {
    if (current !== revision) return;
    state.textContent = 'The engine history could not be loaded.';
    const b = document.createElement('button');
    b.textContent = 'Retry engine';
    b.onclick = () => choose(id);
    state.append(b);
  }
}
$('sensor').onchange = () => {
  sensor = Number($('sensor').value);
  buildTraces();
  draw();
};
$('engine').onchange = () => choose($('engine').value);
$('cycle').oninput = () => {
  pause();
  position = history.first_prediction + Number($('cycle').value);
  draw();
};
$('play').onclick = () => {
  if (timer) {
    pause();
    return;
  }
  if (position === history.cycles.length - 1) position = history.first_prediction;
  draw();
  $('play').textContent = 'Pause replay';
  timer = setInterval(() => {
    position++;
    draw();
    if (position >= history.cycles.length - 1) pause();
  }, 450);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
bindCsv(rawWindow);
$('sample').disabled = true;
connectFleet((data) => {
  engines = data.engines.sort(
    (a, b) => a.predicted_rul - b.predicted_rul || a.engine_id - b.engine_id,
  );
  metadata = data.metrics;
  $('fleet-count').textContent = metadata.test_engines;
  $('rmse').textContent = metadata.rmse;
  $('mae').textContent = metadata.mae;
  $('r2').textContent = 'Test R² ' + metadata.r2;
  $('engine').replaceChildren(
    ...[...engines]
      .sort((a, b) => a.engine_id - b.engine_id)
      .map((e) => new Option('Engine ' + engineTag(e.engine_id), e.engine_id)),
  );
  $('engine').disabled = !engines.length;
  fleet = fleetView(engines, choose);
  scatter(engines, (id) => {
    choose(id);
    $('engine').focus();
    $('replay').scrollIntoView({ block: 'start' });
  });
  if (engines.length) choose(engines[0].engine_id);
});

// Returning visitors can see the instrument panel while Render wakes the API.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

const fanMotion = $('fan-motion');
fanMotion.onclick = () => {
  const paused = $('plate').classList.toggle('fan-paused');
  fanMotion.textContent = paused ? 'Resume fan' : 'Pause fan';
  fanMotion.setAttribute('aria-label', paused ? 'Resume fan rotation' : 'Pause fan rotation');
};
