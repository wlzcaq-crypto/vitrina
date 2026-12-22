// Сколько тяжёлых дел идёт сразу. Остальные ждут своей очереди в том порядке, в каком пришли.
export function createSlots(limit = 1) {
  let max = limit, busy = 0;
  const wait = [];
  const next = () => {
    while (wait.length && busy < max) { busy++; wait.shift()(); }
  };
  return {
    get limit() { return max; },
    set limit(n) { max = Math.max(1, Math.round(Number(n)) || 1); next(); },
    get busy() { return busy; },
    async run(fn) {
      await new Promise((ok) => { wait.push(ok); next(); });
      try { return await fn(); } finally { busy--; next(); }
    },
  };
}
