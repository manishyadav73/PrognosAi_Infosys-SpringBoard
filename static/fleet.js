import { byId } from './data.js';
import { engineTag } from './charts.js';
export const risk = (rul) => (rul <= 30 ? 'critical' : rul <= 80 ? 'watch' : 'healthy');
export const riskName = (rul) =>
  ({ critical: 'High priority', watch: 'Watch', healthy: 'Lower priority' })[risk(rul)];

export function fleetView(engines, choose) {
  const grid = byId('cells'),
    rows = byId('rows'),
    tip = byId('hover-card');
  let selected,
    mode = 'grid',
    visible = [],
    tabStop;
  const cells = new Map();
  function dismiss() {
    tip.hidden = true;
  }
  function hint(button, e) {
    tip.textContent =
      'Engine ' +
      engineTag(e.engine_id) +
      ' · cycle ' +
      e.cycle +
      ' · ' +
      e.predicted_rul +
      ' RUL · ' +
      riskName(e.predicted_rul);
    tip.hidden = false;
    const rect = button.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(rect.left, innerWidth - tip.offsetWidth - 8)) + 'px';
    tip.style.top =
      (rect.top > tip.offsetHeight + 12 ? rect.top - tip.offsetHeight - 5 : rect.bottom + 5) + 'px';
  }
  function selection(id) {
    selected = id;
    for (const [key, b] of cells) b.setAttribute('aria-pressed', String(key === id));
    for (const b of rows.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(Number(b.dataset.id) === id));
  }
  for (const e of engines) {
    const b = document.createElement('button');
    b.className = 'cell ' + risk(e.predicted_rul);
    b.textContent = engineTag(e.engine_id);
    b.setAttribute(
      'aria-label',
      'Engine ' +
        engineTag(e.engine_id) +
        ', ' +
        riskName(e.predicted_rul) +
        ', ' +
        e.predicted_rul +
        ' cycles',
    );
    b.onclick = () => choose(e.engine_id);
    b.onpointerenter = () => hint(b, e);
    b.onpointerleave = dismiss;
    b.onfocus = () => {
      if (tabStop) tabStop.tabIndex = -1;
      tabStop = b;
      b.tabIndex = 0;
      hint(b, e);
    };
    b.onblur = dismiss;
    cells.set(e.engine_id, b);
  }
  grid.onkeydown = (event) => {
    if (event.key === 'Escape') {
      dismiss();
      return;
    }
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const i = visible.findIndex((e) => cells.get(e.engine_id) === document.activeElement);
    const target = {
      ArrowLeft: i - 1,
      ArrowRight: i + 1,
      ArrowUp: i - columns,
      ArrowDown: i + columns,
      Home: 0,
      End: visible.length - 1,
    }[event.key];
    if (target === undefined || i < 0) return;
    event.preventDefault();
    cells.get(visible[Math.min(visible.length - 1, Math.max(0, target))].engine_id).focus();
  };
  window.addEventListener('scroll', dismiss, { passive: true });
  function render() {
    dismiss();
    const prior = new Map([...grid.children].map((b) => [b, b.getBoundingClientRect()]));
    const filter = byId('filter').value;
    visible = engines.filter((e) => filter === 'all' || risk(e.predicted_rul) === filter);
    byId('fleet-empty').hidden = visible.length > 0;
    byId('fleet-empty').querySelector('span').textContent = engines.length
      ? 'No engines match this priority.'
      : 'There are no engines in this fleet.';
    byId('clear-filter').hidden = !engines.length;
    grid.hidden = mode !== 'grid';
    byId('table-wrap').hidden = mode !== 'table' || !visible.length;
    rows.replaceChildren();
    grid.replaceChildren();
    if (mode === 'grid') {
      const active = visible.find((e) => e.engine_id === selected) || visible[0];
      tabStop = active ? cells.get(active.engine_id) : null;
      for (const e of visible) {
        const b = cells.get(e.engine_id);
        b.tabIndex = b === tabStop ? 0 : -1;
        grid.append(b);
      }
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const moves = [...grid.children].map((b) => [b, prior.get(b), b.getBoundingClientRect()]);
        for (const [b, from, to] of moves) {
          if (from && from.width && from.left === to.left && from.top === to.top) continue;
          const first = from?.width
            ? {
                transform:
                  'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px)',
              }
            : { opacity: 0 };
          b.animate([first, { transform: 'none', opacity: 1 }], {
            duration: 240,
            easing: 'ease-out',
          });
        }
      }
    } else
      for (const e of visible) {
        const tr = rows.insertRow(),
          b = document.createElement('button');
        b.dataset.id = e.engine_id;
        b.textContent = engineTag(e.engine_id);
        b.setAttribute('aria-label', 'Inspect engine ' + engineTag(e.engine_id));
        b.onclick = () => choose(e.engine_id);
        tr.insertCell().append(b);
        for (const value of [e.cycle, e.predicted_rul.toFixed(2), riskName(e.predicted_rul)])
          tr.insertCell().textContent = value;
        tr.className = risk(e.predicted_rul);
      }
    selection(selected);
    for (const option of ['grid', 'table'])
      byId(option + '-mode').setAttribute('aria-pressed', String(option === mode));
  }
  for (const option of ['grid', 'table'])
    byId(option + '-mode').onclick = () => {
      mode = option;
      render();
    };
  byId('filter').onchange = render;
  byId('clear-filter').onclick = () => {
    byId('filter').value = 'all';
    render();
  };
  render();
  return { selection };
}
