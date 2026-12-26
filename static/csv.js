import { byId, request } from './data.js';

export function parseWindow(text) {
  const rows = text
    .replace(/^\uFEFF/, '')
    .replace(/(?:\r\n|\n|\r)$/, '')
    .split(/\r\n|\n|\r/);
  if (rows.length !== 30) {
    const row = Math.min(rows.length + 1, 31);
    throw Error(
      'Row ' + row + ', column 1: expected exactly 30 rows, received ' + rows.length + '.',
    );
  }
  return rows.map((line, row) => {
    const fields = line.split(',');
    if (fields.length !== 21) {
      const column = Math.min(fields.length + 1, 22);
      throw Error('Row ' + (row + 1) + ', column ' + column + ': expected 21 sensor columns.');
    }
    return fields.map((raw, col) => {
      const value = raw.trim();
      if (
        !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ||
        !Number.isFinite(Number(value))
      ) {
        throw Error(
          'Row ' + (row + 1) + ', column ' + (col + 1) + ': enter a finite decimal reading.',
        );
      }
      return Number(value);
    });
  });
}

export function bindCsv(getWindow) {
  const file = byId('file'),
    drop = byId('drop'),
    result = byId('prediction'),
    retry = byId('predict');
  let chosen = null,
    version = 0;
  async function estimate(selected) {
    const current = ++version;
    retry.hidden = true;
    result.dataset.state = 'pending';
    result.textContent = '';
    if (!selected) return;

    let waitingForModel = false;
    try {
      if (selected.size > 100000) throw Error('Choose a CSV file of up to 100 KB.');
      result.textContent = 'Reading ' + selected.name + '…';
      const sensors = parseWindow(await selected.text());
      if (current !== version) return;
      waitingForModel = true;
      result.textContent = 'Estimating remaining life for ' + selected.name + '…';
      const data = await request('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sensors }),
        signal: AbortSignal.timeout(60000),
      });
      if (current !== version) return;
      result.dataset.state = 'ready';
      result.textContent =
        'Estimated remaining life: ' + data.predicted_rul.toFixed(2) + ' cycles · ' + selected.name;
    } catch (error) {
      if (current !== version) return;
      result.dataset.state = 'error';
      if (error.name === 'TimeoutError') {
        result.textContent = 'The model took too long to respond. Retry with the selected file.';
      } else if (waitingForModel && error instanceof TypeError) {
        result.textContent = 'Could not reach the model. Check your connection and retry.';
      } else {
        result.textContent = error.message;
      }
      retry.hidden = !waitingForModel;
    }
  }
  function select(next) {
    chosen = next;
    return estimate(chosen);
  }
  retry.onclick = () => estimate(chosen);
  file.onchange = () => select(file.files[0]);
  for (const type of ['dragover', 'dragleave', 'drop'])
    drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.toggle('dragging', type === 'dragover');
      if (type === 'drop') {
        file.value = '';
        select(event.dataTransfer.files[0]);
      }
    });
  byId('sample').onclick = () => {
    const rows = getWindow();
    if (!rows) {
      result.textContent = 'Select an engine to download its sensor window.';
      return;
    }
    const blob = new Blob([rows.map((row) => row.join(',')).join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = 'fd001-sensor-window.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
}
