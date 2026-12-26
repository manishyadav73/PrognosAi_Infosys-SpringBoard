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
    result = byId('prediction');
  let chosen = null,
    version = 0;
  function select(next) {
    chosen = next;
    version++;
    byId('predict').disabled = false;
    result.textContent = chosen ? chosen.name + ' selected.' : '';
  }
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
  byId('predict').onclick = async () => {
    const current = ++version;
    try {
      if (!chosen || chosen.size > 100000) throw Error('Select one CSV file of up to 100 KB.');
      byId('predict').disabled = true;
      const sensors = parseWindow(await chosen.text());
      if (current !== version) return;
      result.textContent = 'Estimating remaining life…';
      const data = await request('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sensors }),
      });
      if (current === version)
        result.textContent =
          'Estimated remaining life: ' + data.predicted_rul.toFixed(2) + ' cycles.';
    } catch (error) {
      if (current === version) result.textContent = error.message;
    } finally {
      if (current === version) byId('predict').disabled = false;
    }
  };
}
