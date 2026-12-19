// One private, same-origin channel per native window. Only the main window
// runs CLI operations. Frame notifications carry numbers, never image data.
export function panelWindow(id, invoke, onAction) {
  const token = crypto.randomUUID();
  const channel = new BroadcastChannel(token);
  const pending = new Map();
  const native = (action, bounds) => invoke('panel_window', { action, panel: id, token, bounds });
  let sequence = 0;
  let closed = false;
  function wait(seq) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(seq);
        reject(new Error('Panel did not respond. Use View to dock it again.'));
      }, 15000);
      pending.set(seq, (value, error) => {
        clearTimeout(timer);
        pending.delete(seq);
        if (error) reject(new Error(error));
        else resolve(value);
      });
    });
  }
  channel.onmessage = ({ data }) => {
    if (data.seq != null) pending.get(data.seq)?.(data.value, data.error);
    else onAction(id, data);
  };
  function event({ detail }) {
    if (detail.token !== token) return;
    if (detail.action === 'closed') dispose();
    onAction(id, detail);
  }
  window.addEventListener('scene-panel', event);
  function dispose() {
    closed = true;
    window.removeEventListener('scene-panel', event);
    channel.close();
    for (const reject of pending.values()) reject(null, 'Panel closed');
  }
  return {
    async open(bounds) {
      await Promise.all([wait(0), native('open', bounds)]);
    },
    show: () => native('show'),
    async close() {
      if (closed) return;
      dispose();
      await native('close');
    },
    async request(action, data) {
      if (closed) throw new Error('Panel closed');
      channel.postMessage({ seq: ++sequence, action, data });
      return wait(sequence);
    },
    send(action, data) {
      if (!closed) channel.postMessage({ action, data });
    },
  };
}
