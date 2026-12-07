// A tiny stand-in for the dashboard runtime the page was built on.
// dash.draw(name, fn) registers a renderer for every element with data-draw="name";
// dash.draw(name) redraws it. dash.data(name) returns {status, data} for a dataset in data/
// or a derived dataset declared with dash.calc. Everything redraws once the data has loaded
// and when the window is resized.
(function () {
  const DATASETS = ['breakdown', 'detail', 'eastrate', 'g45', 'runsall', 'sim', 'simconst', 'strength',
    'unlikely', 'whatif', 'whatif_g2', 'whatif_gen', 'whatif_nosqrt'];
  const store = {};
  const calcs = {};
  const calcCache = {};
  const draws = new Map();
  DATASETS.forEach((n) => { store[n] = { status: 'loading' }; });

  const run = (name) => {
    const fn = draws.get(name);
    if (!fn) return;
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
      try { fn(el); } catch (e) { console.error(`draw ${name} failed`, e); }
    });
  };
  const runAll = () => draws.forEach((_, name) => run(name));

  window.dash = {
    colors: ['#2f63c4', '#d9822b', '#2a9d8f', '#c8457a', '#7a5cc9', '#8a8f3c'],
    draw(name, fn) {
      if (fn) draws.set(name, fn);
      else run(name);
    },
    calc(name, spec) { calcs[name] = spec; },
    data(name) {
      const c = calcs[name];
      if (!c) return store[name] || { status: 'error' };
      const ins = c.inputs.map((n) => dash.data(n));
      const bad = ins.find((d) => d.status !== 'ok');
      if (bad) return { status: bad.status };
      if (!calcCache[name]) calcCache[name] = { status: 'ok', data: c.fn(...ins.map((d) => d.data)) };
      return calcCache[name];
    }
  };

  const start = () => {
    runAll();
    Promise.all(DATASETS.map((n) => fetch(`data/${n}.json`)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((rows) => { store[n] = { status: 'ok', data: rows }; })
      .catch((e) => { console.error(`dataset ${n} failed`, e); store[n] = { status: 'error' }; })))
      .then(runAll);
    let w = window.innerWidth, t;
    window.addEventListener('resize', () => {
      if (window.innerWidth === w) return;
      w = window.innerWidth;
      clearTimeout(t);
      t = setTimeout(runAll, 150);
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else setTimeout(start, 0);
})();
