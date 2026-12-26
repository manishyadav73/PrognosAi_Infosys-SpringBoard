export const byId = (id) => document.getElementById(id);

export async function request(url, options = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000), ...options });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw Error(
      typeof body.detail === 'string' ? body.detail : 'Request failed (' + response.status + ')',
    );
  }
  return response.json();
}

export function connectFleet(onReady) {
  const status = byId('status'),
    panel = byId('fleet-state'),
    retry = byId('retry');
  const message = byId('fleet-message');
  let generation = 0;
  async function connect() {
    const current = ++generation;
    panel.hidden = false;
    retry.hidden = true;
    status.dataset.state = 'loading';
    status.textContent = 'Waking up the model';
    message.textContent = 'Opening the FD001 fleet. A sleeping instance may take a moment.';
    for (const delay of [0, 1500, 3000, 6000, 10000, 15000]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (current !== generation) return;
      let data;
      try {
        data = await request('/api/fleet');
      } catch {
        if (current !== generation) return;
        message.textContent = 'Waiting for the model. Reconnecting automatically…';
        continue;
      }
      if (current !== generation) return;
      status.dataset.state = 'ready';
      status.textContent = 'Model ready';
      panel.hidden = true;
      onReady(data);
      return;
    }
    status.dataset.state = 'offline';
    status.textContent = 'Model unavailable';
    message.textContent = 'The fleet could not be loaded. Check your connection and try again.';
    retry.hidden = false;
  }
  retry.onclick = connect;
  connect();
}
