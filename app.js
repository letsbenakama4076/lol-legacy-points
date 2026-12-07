window.LP = window.LP || {};
LP.CATS = ['Worlds win','Worlds runner-up','Worlds semifinal','Worlds quarterfinal','Worlds Finals MVP','MSI win','MSI runner-up','MSI MVP','First Stand win','First Stand runner-up','First Stand MVP','Domestic titles','Award credit','Season MVP','All-Pro 1st team','All-Pro 2nd team'];
LP.NINTL = 11;
// International results in blues, domestic achievements in oranges; darker = bigger.
LP.STYLE = {
  'Worlds win': '#1d3f8f', 'Worlds runner-up': '#2f63c4', 'Worlds semifinal': '#6b97e3', 'Worlds quarterfinal': '#a9c3ef', 'Worlds Finals MVP': '#27b0d8',
  'MSI win': '#1f78a8', 'MSI runner-up': '#68b2da', 'MSI MVP': '#3fc6c0',
  'First Stand win': '#4a52c9', 'First Stand runner-up': '#9aa1ec', 'First Stand MVP': '#8e6fe0',
  'Domestic titles': '#b94a0c', 'Award credit': '#c98a2a',
  'Season MVP': '#e0701f',
  'All-Pro 1st team': '#f09a48', 'All-Pro 2nd team': '#f6c48f'
};
LP.color = (c) => LP.STYLE[c];
LP.op = () => 1;
LP.sortKey = 'Total';
LP.query = '';
LP.player = null;
LP.TOP = 30;
// Round half up (5.795 → 5.80); plain toFixed would show 5.79 because of floating-point error.
LP.fmt = (v) => d3.format('.2f')(Math.round(+v * 100 + 1e-6) / 100);
LP.LEAGUES = ['LCK', 'LPL', 'LEC', 'LCS'];

// Each chart has its own filters. LP.F holds them by filter-bar id; LP.use() loads one bar's values into
// LP.role / LP.side / LP.others, which the helpers below read, just before that chart draws.
LP.F = {};
LP.FDRAWS = {
  all: ['chart', 'sub-all'], roles: ['role-Top', 'role-Jungle', 'role-Mid', 'role-Bot', 'role-Support'],
  last5: ['chart5'], dom: ['chartdom', 'sub-dom'], indiv: ['scatter-indiv'], whatif: ['chartwhatif'], table: ['table']
};
LP.F.dom = { others: false };
LP.use = (fid) => {
  const f = LP.F[fid] || {};
  LP.role = f.role || '';
  LP.side = f.side || '';
  LP.others = f.others !== false;
};
LP.use('');
LP.draw = (name, fid, fn) => dash.draw(name, (el) => { LP.use(fid); return fn(el); });

LP.rows = () => {
  const d = dash.data('breakdown');
  return d.status === 'ok' ? d.data : [];
};
LP.league = (r) => String(r.Region || '').split('/')[0];
LP.restricted = () => !!LP.side && !LP.others;
LP.inLeague = (lg) => (LP.side === 'East' ? (lg === 'LCK' || lg === 'LPL')
  : LP.side === 'West' ? (lg === 'LEC' || lg === 'LCS') : lg === LP.side);
// With "other regions" off, rebuild the totals from only the achievements earned in the selected region.
LP.data = (name, y0, y1) => {
  if (!LP.restricted()) return dash.data(name);
  const det = dash.data('detail'), br = dash.data('breakdown');
  if (det.status !== 'ok') return det;
  if (br.status !== 'ok') return br;
  return { status: 'ok', data: LP.window(det.data.filter((r) => LP.inLeague(r.League)), br.data, y0, y1) };
};
LP.inSide = (r) => !LP.side || LP.restricted() || (LP.side === 'East' || LP.side === 'West' ? r.Side === LP.side : LP.league(r) === LP.side);
LP.byRole = (rows) => rows.filter((r) => (!LP.role || r.Role === LP.role) && LP.inSide(r));
LP.val = (r, k) => {
  if (k === 'intl') return LP.CATS.slice(0, LP.NINTL).reduce((s, c) => s + (+r[c + ' (pts)'] || 0), 0);
  if (k === 'allpro') return (+r['All-Pro 1st team (pts)'] || 0) + (+r['All-Pro 2nd team (pts)'] || 0);
  if (k === 'Total') return +r.Total;
  return +r[k + ' (pts)'] || 0;
};
LP.roleLabel = () => [LP.side ? (LP.side === 'East' ? 'Eastern' : LP.side === 'West' ? 'Western' : LP.side) : '', LP.role ? LP.role.toLowerCase() : '', 'players'].filter(Boolean).join(' ');

document.querySelectorAll('#legend .sw').forEach((s) => {
  const c = s.getAttribute('data-cat');
  if (LP.STYLE[c]) { s.style.background = LP.color(c); s.style.opacity = LP.op(c); }
});
// The "here" link in the intro opens the rules and scrolls to them.
document.querySelectorAll('#rules-link').forEach((a) => {
  a.addEventListener('click', (ev) => {
    const r = document.getElementById('rules');
    if (!r) return;
    ev.preventDefault();
    r.open = true;
    r.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});
document.querySelectorAll('[data-f]').forEach((bar) => {
  const fid = bar.getAttribute('data-f');
  bar.querySelectorAll('[data-fk]').forEach((ctl) => {
    ctl.addEventListener('change', () => {
      const f = LP.F[fid] = LP.F[fid] || {};
      const k = ctl.getAttribute('data-fk');
      f[k] = ctl.type === 'checkbox' ? ctl.checked : ctl.value;
      if (k === 'side') bar.querySelectorAll('[data-fk="others"]').forEach((cb) => { cb.disabled = !ctl.value; });
      (LP.FDRAWS[fid] || []).forEach((n) => dash.draw(n));
    });
  });
});
document.querySelectorAll('#who').forEach((inp) => {
  const pick = () => {
    const v = inp.value.trim().toLowerCase();
    const hit = LP.rows().find((r) => r.Player.toLowerCase() === v);
    if (hit) { LP.player = hit.Player; dash.draw('facts'); dash.draw('detail'); }
    if (LP.query !== v) { LP.query = v; dash.draw('player'); }
  };
  inp.addEventListener('change', pick);
  inp.addEventListener('input', pick);
});

LP.window = (detail, breakdown, y0, y1, field) => {
  const F = field || 'Points';
  const info = new Map(breakdown.map((r) => [r.Player, r]));
  const agg = new Map();
  detail.forEach((r) => {
    const y = +r.Year;
    if (y < y0 || y > y1) return;
    let a = agg.get(r.Player);
    if (!a) {
      const p = info.get(r.Player) || {};
      a = { Player: r.Player, Region: p.Region || '', Side: p.Side || '', Role: p.Role || '', Total: 0 };
      LP.CATS.forEach((c) => { a[c + ' (count)'] = 0; a[c + ' (pts)'] = 0; });
      agg.set(r.Player, a);
    }
    const v = +(r[F] != null ? r[F] : r.Points);
    a[r.Category + ' (count)'] += 1;
    a[r.Category + ' (pts)'] += v;
    a.Total += v;
  });
  const out = Array.from(agg.values());
  out.forEach((a) => {
    a.Total = Math.round(a.Total * 1000) / 1000;
    LP.CATS.forEach((c) => { a[c + ' (pts)'] = Math.round(a[c + ' (pts)'] * 10000) / 10000; });
  });
  out.sort((a, b) => b.Total - a.Total || a.Player.localeCompare(b.Player));
  out.forEach((a, i) => { a.Rank = i + 1; });
  return out;
};

dash.calc('last5', {
  inputs: ['detail', 'breakdown'],
  fn: (detail, breakdown) => LP.window(detail, breakdown, 2022, 2026)
});

LP.draw('sub-all', 'all', (el) => {
  el.textContent = `Each bar is split by point source: international achievements in blue, domestic achievements in orange. Hover over a segment for the count and points.`;
});

// Tooltips: follow the mouse on desktop; on touch screens a tap opens one and a tap anywhere else closes it.
d3.selection.prototype.hoverTip = function (tip, fn) {
  return this
    .on('pointerenter pointermove', function (ev, d) { if (ev.pointerType === 'mouse') fn.call(this, ev, d); })
    .on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip.style('display', 'none'); })
    .on('click', function (ev, d) {
      if (ev.pointerType === 'mouse') return;
      ev.stopPropagation();
      d3.selectAll('.lp .tip').style('display', 'none');
      fn.call(this, ev, d);
    });
};
document.addEventListener('click', () => d3.selectAll('.lp .tip').style('display', 'none'));
window.addEventListener('scroll', () => d3.selectAll('.lp .tip').style('display', 'none'), { passive: true });

LP.tipAt = (tip, el, ev) => {
  const [mx, my] = d3.pointer(ev, el);
  const tw = tip.node().offsetWidth, th = tip.node().offsetHeight;
  const below = my + 14 + th <= el.clientHeight || my - th - 10 < 0;
  tip.style('left', Math.max(0, Math.min(mx + 12, el.clientWidth - tw)) + 'px').style('top', (below ? my + 14 : my - th - 10) + 'px');
};

LP.stacked = (el, d, sortFn, label, n, opts) => {
  const o = Object.assign({ val: (v) => LP.fmt(v), tip: (v) => `${LP.fmt(v)} pts`, tick: (t) => t }, opts || {});
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') {
    el.textContent = d.status === 'error' ? 'This chart could not load its data.' : '—';
    return;
  }
  const rows = (o.raw ? d.data : LP.byRole(d.data)).slice().sort(sortFn).slice(0, n || LP.TOP);
  el.replaceChildren();
  if (!rows.length) { el.textContent = 'No players for these filters.'; return; }
  const W = el.clientWidth || 600;
  const rowH = 24, top = 4, bottom = 22;
  const H = top + bottom + rows.length * rowH;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', label);
  const probe = svg.append('text').attr('class', 'name').text('Hans Sama ');
  const labelW = Math.max(70, ...rows.map((r) => { probe.text(r.Player); return probe.node().getComputedTextLength(); })) + 10;
  probe.text('10.00'); const valW = probe.node().getComputedTextLength() + 10;
  probe.remove();
  const maxV = d3.max(rows, (r) => +r.Total) || 1;
  const x = d3.scaleLinear().domain([0, maxV]).range([labelW, W - valW]);
  const y = (i) => top + i * rowH;
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW) / 80)));
  svg.append('g').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top).attr('y2', H - bottom)
    .style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text')
    .attr('x', (t) => x(t)).attr('y', H - 6).attr('text-anchor', 'middle').text((t) => o.tick(t));
  const tip = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
  rows.forEach((r, i) => {
    const g = svg.append('g');
    if (r.dim) g.style('filter', 'grayscale(1)').style('opacity', 0.4);
    g.append('text').attr('class', 'name').attr('x', labelW - 8).attr('y', y(i) + rowH / 2).attr('dy', '0.35em')
      .attr('text-anchor', 'end').text(r.Player);
    let acc = 0;
    LP.CATS.forEach((c) => {
      const v = +r[c + ' (pts)'] || 0;
      if (!v) return;
      const cnt = +r[c + ' (count)'] || 0;
      g.append('rect').attr('x', x(acc)).attr('y', y(i) + 4).attr('height', rowH - 8)
        .attr('width', Math.max(0, x(acc + v) - x(acc)))
        .style('fill', LP.color(c)).style('fill-opacity', LP.op(c))
        .hoverTip(tip, (ev) => {
          tip.style('display', null).html('');
          tip.append('div').text(`${r.Player}${r.Team ? ', ' + r.Team : ''} (${r.Role})`);
          tip.append('div').attr('class', 'm').text(`${c}: ${cnt} × → ${o.tip(v)}`);
          LP.tipAt(tip, el, ev);
        });
      acc += v;
    });
    g.append('text').attr('x', x(acc) + 6).attr('y', y(i) + rowH / 2).attr('dy', '0.35em').text(o.val(+r.Total));
  });
};

LP.draw('chart', 'all', (el) => LP.stacked(el, LP.data('breakdown', 2013, 2026),
  (a, b) => LP.val(b, LP.sortKey) - LP.val(a, LP.sortKey) || (+a.Rank - +b.Rank),
  'Stacked bars of all-time legacy points by source'));
['Top', 'Jungle', 'Mid', 'Bot', 'Support'].forEach((R) => {
  LP.draw('role-' + R, 'roles', (el) => {
    LP.role = R;
    LP.stacked(el, LP.data('breakdown', 2013, 2026), (a, b) => +b.Total - +a.Total || (+a.Rank - +b.Rank),
      `Stacked bars of the top 10 ${R.toLowerCase()} players by legacy points`, 10);
  });
});
// Regional GOATs: each league's top 5, counting only what each player earned in that league.
LP.FDRAWS.goats = LP.LEAGUES.map((lg) => 'goat-' + lg);
LP.LEAGUES.forEach((lg) => {
  LP.draw('goat-' + lg, 'goats', (el) => {
    LP.side = lg; LP.others = false;
    LP.stacked(el, LP.data('breakdown', 2013, 2026), (a, b) => +b.Total - +a.Total || a.Player.localeCompare(b.Player),
      `Stacked bars of the top 5 ${lg} players by legacy points earned in the ${lg}`, 5);
  });
});
// The best to never do it: the top 10 players without a Worlds title.
LP.FDRAWS.never = ['chartnever'];
LP.draw('chartnever', 'never', (el) => {
  const det = dash.data('detail'), br = dash.data('breakdown');
  let d = det.status !== 'ok' ? det : br;
  if (det.status === 'ok' && br.status === 'ok') {
    const won = new Set(det.data.filter((r) => r.Category === 'Worlds win').map((r) => r.Player));
    d = { status: 'ok', data: br.data.filter((r) => !won.has(r.Player)) };
  }
  LP.stacked(el, d, (a, b) => +b.Total - +a.Total || a.Player.localeCompare(b.Player),
    'Stacked bars of the 10 highest-scoring players without a Worlds title', 10);
});
// Best single years: every player-year's points, split by source. Labels read "Player (Year)".
LP.FDRAWS.bestyear = ['chartbestyear'];
LP.draw('chartbestyear', 'bestyear', (el) => {
  const det = dash.data('detail'), br = dash.data('breakdown');
  let d = det.status !== 'ok' ? det : br;
  if (det.status === 'ok' && br.status === 'ok') {
    const rows = [];
    d3.group(det.data, (r) => +r.Year).forEach((v, y) => {
      LP.window(v, br.data, y, y).forEach((a) => { a.Player = `${a.Player} (${y})`; rows.push(a); });
    });
    d = { status: 'ok', data: rows };
  }
  LP.stacked(el, d, (a, b) => +b.Total - +a.Total || a.Player.localeCompare(b.Player),
    'Stacked bars of the 20 player-years with the most legacy points', 20);
});
LP.draw('chart5', 'last5', (el) => LP.stacked(el, LP.data('last5', 2022, 2026),
  (a, b) => +b.Total - +a.Total || (+a.Rank - +b.Rank),
  'Stacked bars of legacy points by source, 2022 to 2026', 20));

// Domestic points only: titles, award credit, season MVPs and All-Pro picks; international sources zeroed out.
LP.domOnly = (rows) => rows.map((r) => {
  const a = Object.assign({}, r);
  LP.CATS.slice(0, LP.NINTL).forEach((c) => { a[c + ' (pts)'] = 0; a[c + ' (count)'] = 0; });
  a.Total = Math.round(LP.CATS.slice(LP.NINTL).reduce((s, c) => s + (+a[c + ' (pts)'] || 0), 0) * 1000) / 1000;
  return a;
}).filter((a) => a.Total > 0);
LP.draw('sub-dom', 'dom', (el) => {
  el.textContent = `Top 20 ${LP.roleLabel()} by domestic titles, season MVPs and All-Pro teams, with every league counted in full.`;
});
LP.draw('chartdom', 'dom', (el) => {
  const det = dash.data('detail'), br = dash.data('breakdown');
  let d = det.status !== 'ok' ? det : br;
  if (det.status === 'ok' && br.status === 'ok') {
    const rows = LP.restricted() ? det.data.filter((r) => LP.inLeague(r.League)) : det.data;
    d = { status: 'ok', data: LP.domOnly(LP.window(rows, br.data, 2013, 2026, 'Unweighted points')) };
  }
  LP.stacked(el, d, (a, b) => +b.Total - +a.Total || (+a.Rank - +b.Rank),
    'Stacked bars of domestic legacy points by source', 20);
});

// Scatter charts: one dot per player, colored by league.
LP.leagueColor = (lg) => dash.colors[Math.max(0, LP.LEAGUES.indexOf(lg)) % dash.colors.length];
// Generic scatter: pts carry Player, Role, Region, League, Total, X, Y.
const narrowHit = (W) => (W < 560 ? 12 : 8);
LP.scatterPlot = (el, d, toPts, o) => {
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'This chart could not load its data.' : '—'; return; }
  const pts = toPts(d.data);
  el.replaceChildren();
  if (!pts.length) { el.textContent = 'No players for these filters.'; return; }
  const W = el.clientWidth || 600, H = Math.max(560, Math.min(860, W * 0.95));
  const m = { top: 12, right: 16, bottom: 40, left: 46 };
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', o.aria);
  const x = d3.scaleLinear().domain([0, d3.max(pts, (p) => p.X) * 1.05 || 1]).nice().range([m.left, W - m.right]);
  const y = d3.scaleLinear().domain([0, d3.max(pts, (p) => p.Y) * 1.05 || 1]).nice().range([H - m.bottom, m.top]);
  const xt = x.ticks(Math.max(2, Math.floor((W - m.left - m.right) / 70))), yt = y.ticks(6);
  const g0 = svg.append('g');
  g0.selectAll('line.gx').data(xt).join('line').attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', m.top).attr('y2', H - m.bottom).style('stroke', 'var(--cds-chart-grid)');
  g0.selectAll('line.gy').data(yt).join('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', (t) => y(t)).attr('y2', (t) => y(t)).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(xt).join('text').attr('x', (t) => x(t)).attr('y', H - m.bottom + 16).attr('text-anchor', 'middle').text((t) => t);
  svg.append('g').selectAll('text').data(yt).join('text').attr('x', m.left - 6).attr('y', (t) => y(t)).attr('dy', '0.35em').attr('text-anchor', 'end').text((t) => t);
  svg.append('text').attr('x', (m.left + W - m.right) / 2).attr('y', H - 4).attr('text-anchor', 'middle').text(o.xLabel);
  svg.append('text').attr('transform', `translate(12, ${(m.top + H - m.bottom) / 2}) rotate(-90)`).attr('text-anchor', 'middle').text(o.yLabel);
  let fitBox = null;
  if (o.fit) {
    // Typical split: least-squares line through the origin, y = k·x, over the players shown.
    const k = d3.sum(pts, (p) => p.X * p.Y) / (d3.sum(pts, (p) => p.X * p.X) || 1);
    const xe = Math.min(x.domain()[1], k > 0 ? y.domain()[1] / k : x.domain()[1]);
    svg.append('line').attr('x1', x(0)).attr('y1', y(0)).attr('x2', x(xe)).attr('y2', y(k * xe))
      .style('stroke', 'var(--cds-text-secondary)').style('stroke-dasharray', '4 4').style('stroke-opacity', 0.7);
    const ft = svg.append('text').attr('x', x(xe) - 4).attr('y', Math.max(m.top + 10, y(k * xe) + 16)).attr('text-anchor', 'end')
      .text(W < 560 ? 'typical split' : `typical: ${d3.format('.2f')(k)} ${o.yName} per ${o.xName} pt`);
    fitBox = ft.node().getBBox();
  }
  const tip = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
  const sorted = pts.slice().sort((a, b) => a.Total - b.Total);
  svg.append('g').selectAll('circle').data(sorted).join('circle')
    .attr('cx', (p) => x(p.X)).attr('cy', (p) => y(p.Y)).attr('r', (p) => p.Total >= 1.5 ? 5 : 3.5)
    .style('fill', (p) => LP.leagueColor(p.League)).style('fill-opacity', (p) => p.Total >= 1.5 ? 0.95 : 0.55)
    .style('stroke', 'var(--color-panel)').style('stroke-width', 1);
  svg.append('g').selectAll('circle').data(sorted).join('circle')
    .attr('cx', (p) => x(p.X)).attr('cy', (p) => y(p.Y)).attr('r', narrowHit(W)).style('fill', 'transparent')
    .hoverTip(tip, (ev, p) => {
      tip.style('display', null).html('');
      tip.append('div').text(`${p.Player} (${p.Role}, ${p.Region})`);
      tip.append('div').attr('class', 'm').text(`${o.xName} ${LP.fmt(p.X)} · ${o.yName} ${LP.fmt(p.Y)} · total ${LP.fmt(p.Total)}`);
      LP.tipAt(tip, el, ev);
    });
  // Labels: every outlier (furthest from the typical split) and the top scorers get a name; the rest get one only
  // if it fits next to the dot. A name that can't sit beside its dot is moved further out with a leader line.
  const k = d3.sum(pts, (p) => p.X * p.Y) / (d3.sum(pts, (p) => p.X * p.X) || 1);
  const narrow = W < 560;
  const resid = (p) => Math.abs(p.Y - k * p.X);
  const must = new Set([
    ...pts.slice().sort((a, b) => resid(b) - resid(a)).slice(0, narrow ? 8 : 12),
    ...pts.slice().sort((a, b) => b.Total - a.Total).slice(0, narrow ? 6 : 10)
  ]);
  const cands = Array.from(new Set([...must, ...pts.filter((p) => p.Total >= 1.5)]))
    .sort((a, b) => (must.has(b) - must.has(a)) || (b.Total - a.Total));
  const placed = fitBox ? [{ x: fitBox.x - 2, y: fitBox.y - 2, width: fitBox.width + 4, height: fitBox.height + 4 }] : [];
  const hit = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const dots = pts.map((p) => ({ p, x: x(p.X) - 4.5, y: y(p.Y) - 4.5, width: 9, height: 9 }));
  const lab = svg.append('g').style('pointer-events', 'none');
  const dirs = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]];
  cands.forEach((p) => {
    const cx = x(p.X), cy = y(p.Y);
    const t = lab.append('text').attr('class', 'name').text(p.Player);
    const tw = t.node().getComputedTextLength(), th = narrow ? 12 : 13;
    let best = null;
    for (const dd of (must.has(p) ? [7, 16, 28, 42, 58, 76, 96] : [7])) {
      for (const [dx, dy] of dirs) {
        const ax = cx + dx * dd * (dy ? 0.75 : 1), ay = cy + dy * dd * (dx ? 0.75 : 1);
        const bx = dx > 0 ? ax : dx < 0 ? ax - tw : ax - tw / 2;
        const by = dy > 0 ? ay : dy < 0 ? ay - th : ay - th / 2;
        const box = { x: bx - 2, y: by - 1, width: tw + 4, height: th + 2 };
        if (box.x < m.left || box.x + box.width > W - 2 || box.y < 0 || box.y + box.height > H - m.bottom) continue;
        if (placed.some((q) => hit(q, box)) || dots.some((q) => q.p !== p && hit(q, box))) continue;
        best = { box, bx, by, dd };
        break;
      }
      if (best) break;
    }
    if (!best) { t.remove(); return; }
    placed.push(best.box);
    t.attr('x', best.bx).attr('y', best.by + th / 2).attr('dy', '0.35em');
    if (best.dd > 10) {
      const nx = Math.max(best.box.x, Math.min(cx, best.box.x + best.box.width));
      const ny = Math.max(best.box.y, Math.min(cy, best.box.y + best.box.height));
      const a = Math.atan2(ny - cy, nx - cx);
      lab.insert('line', 'text').attr('x1', cx + Math.cos(a) * 6).attr('y1', cy + Math.sin(a) * 6).attr('x2', nx).attr('y2', ny)
        .style('stroke', 'var(--cds-text-secondary)').style('stroke-width', 0.8).style('stroke-opacity', 0.6);
    }
  });
};

// Individual awards: Finals/event MVPs, season MVPs and real All-Pro picks. Everything else is a team result,
// including the award credit and the All-Pro stand-ins for title winners and runners-up.
LP.INDIV = new Set(['Worlds Finals MVP', 'MSI MVP', 'First Stand MVP', 'Season MVP', 'All-Pro 1st team', 'All-Pro 2nd team']);
LP.isIndiv = (r) => LP.INDIV.has(r.Category) && !/stand-in/.test(r.Achievement);

LP.draw('scatter-indiv', 'indiv', (el) => {
  const det = dash.data('detail'), br = dash.data('breakdown');
  let d = det.status !== 'ok' ? det : br;
  if (det.status === 'ok' && br.status === 'ok') {
    const info = new Map(br.data.map((r) => [r.Player, r]));
    const agg = new Map();
    const src = LP.restricted() ? det.data.filter((r) => LP.inLeague(r.League)) : det.data;
    src.forEach((r) => {
      let a = agg.get(r.Player);
      if (!a) {
        const p = info.get(r.Player) || {};
        a = { Player: r.Player, Role: p.Role || '', Region: p.Region || '', Side: p.Side || '', League: LP.league(p), Total: 0, X: 0, Y: 0 };
        agg.set(r.Player, a);
      }
      const v = +r.Points;
      a.Total += v;
      if (+r.Year >= 2020) a.recent = true;
      if (LP.isIndiv(r)) a.Y += v; else a.X += v;
    });
    d = { status: 'ok', data: Array.from(agg.values()) };
  }
  LP.scatterPlot(el, d, (rows) => LP.byRole(rows).filter((r) => r.Total >= 1 && r.recent),
    { xLabel: 'Team achievements (points)', yLabel: 'Individual awards (points)', xName: 'Team', yName: 'individual', fit: true,
      aria: `Scatter of individual awards against team results for ${LP.roleLabel()} with at least 1 point` });
});

// Organizations: international team results and domestic titles, each counted once per team.
LP.TEAMINTL = new Set(['Worlds win', 'Worlds runner-up', 'Worlds semifinal', 'Worlds quarterfinal', 'MSI win', 'MSI runner-up', 'First Stand win', 'First Stand runner-up']);
LP.ORG = {
  'SK Telecom T1': 'T1', 'SK Telecom T1 K': 'T1', 'SK Telecom T1 2': 'T1',
  'Samsung Galaxy': 'Gen.G', 'Samsung White': 'Gen.G', 'Samsung Blue': 'Gen.G',
  'DAMWON Gaming': 'Dplus KIA', 'DWG KIA': 'Dplus KIA', 'Dplus Kia': 'Dplus KIA',
  'Longzhu Gaming': 'DRX', 'Kingzone DragonX': 'DRX',
  'KOO Tigers': 'KOO/ROX Tigers', 'ROX Tigers': 'KOO/ROX Tigers',
  'NaJin Black Sword': 'NaJin', 'NaJin White Shield': 'NaJin',
  'Star Horn Royal Club': 'Royal Club', 'Suning': 'Weibo Gaming',
  'Griffin (Korean Team)': 'Griffin', 'LYON (2024 American Team)': 'LYON', 'Rogue (European Team)': 'Rogue',
  'NaJin Sword': 'NaJin', 'KT Rolster Arrows': 'KT Rolster', 'MAD Lions': 'Movistar KOI'
};
LP.ABBR = {
  'T1': 'T1', 'Gen.G': 'GEN', 'Dplus KIA': 'DK', 'DRX': 'DRX', 'KOO/ROX Tigers': 'ROX', 'NaJin': 'NJ', 'KT Rolster': 'KT',
  'Hanwha Life Esports': 'HLE', 'Afreeca Freecs': 'AF', 'Griffin': 'GRF', 'MVP Ozone': 'MVP',
  'Royal Club': 'RC', 'Royal Never Give Up': 'RNG', 'Weibo Gaming': 'WBG', 'EDward Gaming': 'EDG', 'Invictus Gaming': 'IG',
  'FunPlus Phoenix': 'FPX', 'JD Gaming': 'JDG', 'Bilibili Gaming': 'BLG', 'Top Esports': 'TES', 'LNG Esports': 'LNG',
  "Anyone's Legend": 'AL', 'LGD Gaming': 'LGD', 'Oh My God': 'OMG', 'Team WE': 'WE', 'Positive Energy': 'PE',
  'Fnatic': 'FNC', 'G2 Esports': 'G2', 'Origen': 'OG', 'H2k-Gaming': 'H2K', 'Splyce': 'SPY', 'Misfits Gaming': 'MSF',
  'Movistar KOI': 'MKOI', 'Karmine Corp': 'KC', 'Rogue': 'RGE', 'Gambit Gaming': 'GMB', 'Alliance': 'ALL',
  'Cloud9': 'C9', 'TSM': 'TSM', 'Team Liquid': 'TL', 'Counter Logic Gaming': 'CLG', '100 Thieves': '100T',
  'Evil Geniuses': 'EG', 'FlyQuest': 'FLY', 'NRG': 'NRG', 'LYON': 'LYON'
};
LP.abbr = (org) => LP.ABBR[org] || org;
LP.teamOf = (r) => { const m = /\((.+)\)$/.exec(r.Achievement); const t = m ? m[1] : 'Unknown'; return LP.ORG[t] || t; };
dash.draw('armies', (el) => {
  const det = dash.data('detail');
  if (det.status === 'loading') return;
  el.replaceChildren();
  if (det.status !== 'ok') { el.textContent = 'This chart could not load its data.'; return; }
  const regTot = new Map(), seen = new Set(), pp = new Map();
  det.data.forEach((r) => {
    if (!LP.TEAMINTL.has(r.Category)) return;
    const k = r.Year + '|' + r.Achievement;
    if (seen.has(k)) return;
    seen.add(k);
    regTot.set(r.League, (regTot.get(r.League) || 0) + (+r.Points));
    const pk = LP.teamOf(r) + '|' + r.League;
    pp.set(pk, (pp.get(pk) || 0) + (+r.Points));
  });
  const pct = d3.format('.0%');
  let maxS = 0;
  pp.forEach((v, k) => { const t = regTot.get(k.split('|')[1]); if (t) maxS = Math.max(maxS, v / t); });
  const boxes = LP.LEAGUES.map((lg) => {
    const box = document.createElement('div');
    const h = document.createElement('h3'); h.textContent = `${lg} · ${LP.fmt(regTot.get(lg) || 0)} international points`;
    box.append(h); el.append(box);
    return [lg, box];
  });
  // All four boxes are in the grid before any is measured, so each chart is sized to its own column.
  boxes.forEach(([lg, box]) => {
    const tot = regTot.get(lg) || 0;
    const rows = [];
    pp.forEach((v, k) => {
      const [p, l] = k.split('|');
      if (l === lg && tot) rows.push({ Player: p, V: v, S: v / tot });
    });
    rows.sort((a, b) => b.S - a.S || a.Player.localeCompare(b.Player));
    const top = rows.slice(0, 8);
    if (!top.length) { const p = document.createElement('p'); p.className = 'note'; p.textContent = 'No international results.'; box.append(p); return; }
    const W = box.clientWidth || 320, rowH = 28;
    const H = top.length * rowH + 4;
    const svg = d3.select(box).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).style('display', 'block').style('width', '100%')
      .attr('role', 'img').attr('aria-label', `Share of ${lg} international points by organization`);
    const probe = svg.append('text').attr('class', 'name');
    const labelW = Math.max(36, ...top.map((r) => { probe.text(LP.abbr(r.Player)); return probe.node().getComputedTextLength(); })) + 10;
    probe.text('100% · 10.00'); const valW = probe.node().getComputedTextLength() + 10;
    probe.remove();
    // One scale for all four leagues, so bar lengths compare across leagues.
    const x = d3.scaleLinear().domain([0, maxS || 1]).range([labelW, W - valW]);
    const tip = d3.select(box).append('div').attr('class', 'tip').style('display', 'none');
    box.style.position = 'relative';
    top.forEach((r, i) => {
      const y = 2 + i * rowH, g = svg.append('g');
      g.append('text').attr('class', 'name').attr('x', labelW - 8).attr('y', y + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(LP.abbr(r.Player));
      g.append('rect').attr('x', x(0)).attr('y', y + 4).attr('height', rowH - 8).attr('rx', 2).attr('width', Math.max(2, x(r.S) - x(0)))
        .style('fill', LP.leagueColor(lg)).style('fill-opacity', i === 0 ? 1 : 0.75)
        .hoverTip(tip, (ev) => {
          tip.style('display', null).html('');
          tip.append('div').text(r.Player);
          tip.append('div').attr('class', 'm').text(`${pct(r.S)} of ${lg}'s international points · ${LP.fmt(r.V)} pts`);
          LP.tipAt(tip, box, ev);
        });
      g.append('text').attr('x', x(r.S) + 6).attr('y', y + rowH / 2).attr('dy', '0.35em').text(`${pct(r.S)} · ${LP.fmt(r.V)}`);
    });
  });
});

dash.draw('chartorgs', (el) => {
  let d = dash.data('detail');
  if (d.status === 'ok') {
    const seen = new Set(), agg = new Map();
    d.data.forEach((r) => {
      if (!LP.TEAMINTL.has(r.Category) && r.Category !== 'Domestic titles') return;
      const k = r.Year + '|' + r.Achievement;
      if (seen.has(k)) return;
      seen.add(k);
      const org = LP.teamOf(r);
      let a = agg.get(org);
      if (!a) {
        a = { Player: LP.abbr(org), Team: org, Role: r.League, Region: r.League, Total: 0 };
        LP.CATS.forEach((c) => { a[c + ' (pts)'] = 0; a[c + ' (count)'] = 0; });
        agg.set(org, a);
      }
      a[r.Category + ' (pts)'] += +r.Points;
      a[r.Category + ' (count)'] += 1;
      a.Total += +r.Points;
    });
    d = { status: 'ok', data: Array.from(agg.values()) };
  }
  LP.stacked(el, d, (a, b) => b.Total - a.Total || a.Player.localeCompare(b.Player),
    'Stacked bars of the 20 greatest organizations by team results', 20, { raw: true });
});

// Average opponent across every game won in the main event; each segment is one opponent's share of that average.
LP.STAGEC = { 'Groups / Swiss': '#a9c3ef', Knockout: '#1d3f8f' };
dash.draw('runsall-legend', (ul) => {
  ul.replaceChildren();
  Object.entries(LP.STAGEC).forEach(([k, c]) => {
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = c;
    li.append(sw, document.createTextNode(k + ' opponents')); ul.append(li);
  });
});
dash.draw('chartrunsall', (el) => {
  const d = dash.data('runsall');
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'This chart could not load its data.' : '—'; return; }
  const runs = Array.from(d3.group(d.data, (r) => r.Year + '|' + r.Champion), ([k, v]) => {
    v = v.slice().sort((a, b) => (a.Stage === b.Stage ? 0 : a.Stage === 'Knockout' ? -1 : 1) || +b.Contribution - +a.Contribution);
    return { label: `${v[0].Year} ${v[0].Champion}`, champ: v[0].Champion, year: v[0].Year, n: +v[0]['Games won in event'], opps: v, total: d3.sum(v, (o) => +o.Contribution) };
  }).sort((a, b) => b.total - a.total);
  el.replaceChildren();
  const W = el.clientWidth || 600, rowH = 26, top = 4, bottom = 22;
  const H = top + bottom + runs.length * rowH;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', 'Worlds champions ranked by the average strength of every opponent they beat in the main event');
  const probe = svg.append('text').attr('class', 'name');
  const labelW = Math.max(70, ...runs.map((r) => { probe.text(r.label); return probe.node().getComputedTextLength(); })) + 10;
  probe.text('10.00'); const valW = probe.node().getComputedTextLength() + 12;
  probe.remove();
  const x = d3.scaleLinear().domain([0, d3.max(runs, (r) => r.total) || 1]).range([labelW, W - valW]);
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW) / 80)));
  svg.append('g').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top).attr('y2', H - bottom).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text')
    .attr('x', (t) => x(t)).attr('y', H - 6).attr('text-anchor', 'middle').text((t) => t);
  const tip = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
  runs.forEach((r, i) => {
    const y = top + i * rowH, g = svg.append('g');
    g.append('text').attr('class', 'name').attr('x', labelW - 8).attr('y', y + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(r.label);
    let acc = 0;
    r.opps.forEach((o) => {
      const v = +o.Contribution;
      g.append('rect').attr('x', x(acc)).attr('y', y + 4).attr('height', rowH - 8).attr('width', Math.max(0, x(acc + v) - x(acc)))
        .style('fill', LP.STAGEC[o.Stage]).style('stroke', 'var(--color-panel)').style('stroke-width', 1)
        .hoverTip(tip, (ev) => {
          tip.style('display', null).html('');
          tip.append('div').text(`${r.year} ${r.champ} vs ${o.Opponent} (${o.Stage.toLowerCase()}): ${o['Games won']} of ${r.n} games won`);
          tip.append('div').attr('class', 'm').text(`Opponent strength ${LP.fmt(+o['Opponent strength'])} · ${o.Lineup}`);
          LP.tipAt(tip, el, ev);
        });
      acc += v;
    });
    g.append('text').attr('x', x(acc) + 6).attr('y', y + rowH / 2).attr('dy', '0.35em').text(LP.fmt(r.total));
  });
});

// 2027 simulation: the chosen player's 2027 results are scored exactly; every other player active in 2026 earns their
// historical share of the points still available to them once those results are taken out of the pool.
LP.sim = { who: 'Chovy', worlds: 'win', wmvp: true, msi: 'none', mmvp: false, fs: 'none', fmvp: false, titles: 0, s1: 'none', s2: 'none', s3: 'none' };
// Splits with awards in the player's league (MVPs and All-Pro teams named per split; the LCK names one for the whole year).
LP.simLeague = () => {
  const br = dash.data('breakdown'), sd = dash.data('sim'), sc = dash.data('simconst');
  if (br.status !== 'ok' || sd.status !== 'ok' || sc.status !== 'ok') return null;
  const me = br.data.find((r) => r.Player.toLowerCase() === String(LP.sim.who || '').trim().toLowerCase());
  const i = me && sd.data.find((r) => r.Player === me.Player);
  const L = (i && i['League 2027']) || (me ? LP.league(me) : 'LCK');
  const c = sc.data.find((r) => r.League === L) || sc.data[0];
  return { L, c, splits: Math.max(1, Math.max(+c.MVPs || 0, +c['All-Pro selections'] || 0)) };
};
dash.draw('sim-split-note', (el) => {
  const s = LP.simLeague();
  if (!s) return;
  document.querySelectorAll('#sim-splits [data-sim]').forEach((sel, i) => { sel.disabled = i >= s.splits; });
  // Domestic titles: only as many as the league awards in a year.
  document.querySelectorAll('[data-sim="titles"]').forEach((sel) => {
    Array.from(sel.options).forEach((o) => { o.disabled = +o.value > +s.c.Titles; });
    if (+sel.value > +s.c.Titles) { sel.value = String(s.c.Titles); LP.sim.titles = +s.c.Titles; }
  });
  // An event's MVP only counts with that event's title, so its checkbox is greyed out otherwise.
  [['wmvp', 'worlds'], ['mmvp', 'msi'], ['fmvp', 'fs']].forEach(([mvp, ev]) => {
    document.querySelectorAll(`[data-sim="${mvp}"]`).forEach((cb) => { cb.disabled = LP.sim[ev] !== 'win'; });
  });
  el.textContent = `As a ${s.L} player: ${s.c.Titles} domestic titles a year, and ${s.splits === 1 ? 'one MVP and one All-Pro team for the whole year (split 1 only)' : `an MVP and All-Pro teams in each of ${s.splits} splits`}. A split's MVP doesn't also get that split's 1st-team All-Pro.`;
});
document.querySelectorAll('[data-sim]').forEach((ctl) => {
  const upd = () => {
    const k = ctl.getAttribute('data-sim');
    LP.sim[k] = ctl.type === 'checkbox' ? ctl.checked : (k === 'titles' ? +ctl.value : ctl.value);
    ['sim-facts', 'sim-note', 'chartsim', 'sim-split-note'].forEach((n) => dash.draw(n));
  };
  ctl.addEventListener('change', upd);
  if (ctl.tagName === 'INPUT' && ctl.type !== 'checkbox') ctl.addEventListener('input', upd);
});
dash.draw('sim-list', (dl) => {
  const rows = LP.rows().slice().sort((a, b) => a.Player.localeCompare(b.Player));
  dl.replaceChildren(...rows.map((r) => { const o = document.createElement('option'); o.value = r.Player; return o; }));
});
LP.simulate = () => {
  const br = dash.data('breakdown'), sd = dash.data('sim'), sc = dash.data('simconst');
  for (const d of [br, sd, sc]) if (d.status !== 'ok') return { status: d.status };
  const S = LP.sim, all = br.data;
  const me = all.find((r) => r.Player.toLowerCase() === String(S.who || '').trim().toLowerCase());
  if (!me) return { status: 'ok', none: true };
  const C = new Map(sc.data.map((r) => [r.League, r]));
  const info = new Map(sd.data.map((r) => [r.Player, r]));
  const leagueOf = (r) => (info.get(r.Player) || {})['League 2027'] || LP.league(r);
  const L = leagueOf(me), c = C.get(L) || C.get('LCK');
  const kOf = (lg) => +(C.get(lg) || c)['Refund 2027'], mOf = (lg) => +(C.get(lg) || c)['Weight 2027 (assumed = 2026)'];
  const RU = { l5: 1 / 2, l4: 1 / 3, l3: 1 / 4 };
  const res = (v, win) => (v === 'win' ? win : RU[v] ? win * RU[v] : v === 'sf' ? win / 8 : v === 'qf' ? win / 16 : 0);
  const cap = (n, max) => Math.max(0, Math.min(+n || 0, +max || 0));
  const nSplits = Math.max(1, Math.max(+c.MVPs || 0, +c['All-Pro selections'] || 0));
  const picks = [S.s1, S.s2, S.s3].slice(0, nSplits);
  const count = (v) => picks.filter((p) => p === v).length;
  const n = { titles: cap(S.titles, c.Titles), mvps: cap(count('mvp'), c.MVPs), ap1: cap(count('ap1'), c['All-Pro selections']), ap2: cap(count('ap2'), c['All-Pro selections']) };
  const mmvp = S.mmvp && S.msi === 'win', fmvp = S.fmvp && S.fs === 'win';
  const intlPts = res(S.worlds, 1) + (S.wmvp && S.worlds === 'win' ? 1 / 4 : 0) + res(S.msi, 1 / 3) + (mmvp ? 1 / 12 : 0) + res(S.fs, 1 / 4) + (fmvp ? 1 / 16 : 0);
  const domPts = (c.Titles ? n.titles / c.Titles / 3 : 0) + (c.MVPs ? n.mvps / c.MVPs / 2 : 0)
    + (c['All-Pro selections'] ? (n.ap1 / 4 + n.ap2 / 8) / c['All-Pro selections'] : 0);
  const mine = intlPts * kOf(L) + domPts * mOf(L);
  // What the chosen player takes out of everyone else's pool: international titles and MVPs for all, domestic titles and MVPs for their league.
  const takenIntl = (S.worlds === 'win' ? 1 : 0) + (S.worlds === 'win' && S.wmvp ? 1 / 4 : 0) + (S.msi === 'win' ? 1 / 3 : 0) + (mmvp ? 1 / 12 : 0) + (S.fs === 'win' ? 1 / 4 : 0) + (fmvp ? 1 / 16 : 0);
  const takenDom = (c.Titles ? n.titles / c.Titles / 3 : 0) + (c.MVPs ? n.mvps / c.MVPs / 2 : 0);
  const proj = all.map((r) => {
    let add = 0;
    if (r === me) add = mine;
    else {
      const i = info.get(r.Player);
      if (i && i['Active 2026']) {
        const lg = leagueOf(r), cc = C.get(lg);
        if (cc) {
          const avail = +cc['Ceiling 2027'] - takenIntl * kOf(lg) - (lg === L ? takenDom * mOf(lg) : 0);
          add = +i.Share * Math.max(0, avail);
        }
      }
    }
    return { Player: r.Player, Role: r.Role, Region: r.Region, League: LP.league(r), 'Actual total': +r.Total, 'Actual rank': +r.Rank, 'What-if total': Math.round((+r.Total + add) * 1000) / 1000, Change: Math.round(add * 1000) / 1000 };
  }).sort((a, b) => b['What-if total'] - a['What-if total'] || a['Actual rank'] - b['Actual rank']);
  proj.forEach((r, i) => { r['What-if rank'] = i + 1; });
  const rankIn = (rows, key, p) => rows.slice().sort((a, b) => b[key] - a[key] || a['Actual rank'] - b['Actual rank']).findIndex((r) => r.Player === p) + 1;
  const pm = proj.find((r) => r.Player === me.Player);
  const role = proj.filter((r) => r.Role === me.Role), reg = proj.filter((r) => r.League === pm.League);
  const passed = proj.filter((r) => r['Actual rank'] < pm['Actual rank'] && r['What-if rank'] > pm['What-if rank']).map((r) => r.Player);
  return { status: 'ok', me: pm, L, mine, proj, passed, active: !!(info.get(me.Player) || {})['Active 2026'],
    role: [rankIn(role, 'Actual total', me.Player), rankIn(role, 'What-if total', me.Player)],
    reg: [rankIn(reg, 'Actual total', me.Player), rankIn(reg, 'What-if total', me.Player)] };
};
LP.factList = (el, pairs) => {
  pairs.forEach(([k, v]) => {
    const d = document.createElement('div');
    const a = document.createElement('span'); a.className = 'k'; a.textContent = k;
    const b = document.createElement('span'); b.className = 'v'; b.textContent = v;
    d.append(a, b); el.append(d);
  });
};
dash.draw('sim-facts', (el) => {
  const s = LP.simulate();
  el.replaceChildren();
  if (s.status !== 'ok') return;
  if (s.none) { const p = document.createElement('p'); p.className = 'note'; p.textContent = 'Type the name of a player who has scored, such as Chovy.'; el.append(p); return; }
  const r = s.me, arrow = (a, b) => (a === b ? `#${a} (no change)` : `#${a} → #${b}`);
  LP.factList(el, [
    ['2027 points', `+${LP.fmt(s.mine)}`],
    ['Total after 2027', LP.fmt(r['What-if total'])],
    ['All-time rank', arrow(r['Actual rank'], r['What-if rank'])],
    [`Rank among ${String(r.Role).toLowerCase()} players`, arrow(s.role[0], s.role[1])],
    [`Rank in the ${r.League}`, arrow(s.reg[0], s.reg[1])]
  ]);
});
dash.draw('sim-note', (el) => {
  const s = LP.simulate();
  if (s.status !== 'ok' || s.none) { el.textContent = ''; return; }
  const parts = [];
  parts.push(s.passed.length ? `${s.me.Player} passes ${s.passed.slice(0, 8).join(', ')}${s.passed.length > 8 ? ` and ${s.passed.length - 8} more` : ''}.` : `${s.me.Player} doesn't pass anyone new.`);
  parts.push(`Scored as a ${s.L} player in 2027${s.active ? '' : ' (they didn\'t play in 2026, so this assumes a comeback)'}.`);
  el.textContent = parts.join(' ');
});
LP.draw('chartsim', 'sim', (el) => {
  const s = LP.simulate();
  if (s.status === 'loading') return;
  if (s.status !== 'ok') { el.classList.remove('dash-skeleton'); el.textContent = 'This chart could not load its data.'; return; }
  if (s.none) { el.classList.remove('dash-skeleton'); el.replaceChildren(); return; }
  // A 20-place window of the projected all-time ranking around the chosen player.
  const b = s.me['What-if rank'], start = Math.max(1, Math.min(b - 9, s.proj.length - 19));
  const rows = s.proj.filter((r) => r['What-if rank'] >= start && r['What-if rank'] < start + 20);
  LP.whatifChart(el, { status: 'ok', data: rows }, `Projected all-time legacy points after 2027, ranks ${start} to ${start + rows.length - 1}`);
});

// Greatest lineups: the most greatness ever gathered on one roster. A roster is the five players who played the most
// for a team in a year (as for every result); identical fives across years are merged. Each player counts as their
// career legacy points per year played.
LP.ROLES = ['Top', 'Jungle', 'Mid', 'Bot', 'Support'];
LP.lineups = () => {
  const det = dash.data('detail'), br = dash.data('breakdown');
  if (det.status !== 'ok') return det;
  if (br.status !== 'ok') return br;
  const info = new Map(br.data.map((r) => [r.Player, r]));
  const scored = d3.rollup(det.data, (v) => new Set(v.map((r) => +r.Year)).size, (r) => r.Player);
  const ppy = (p) => { const i = info.get(p) || {}; return (+i.Total || 0) / (+i.Years || scored.get(p) || 1); };
  const ros = new Map();
  det.data.forEach((r) => {
    const m = /\((.+)\)$/.exec(r.Achievement);
    if (!m || LP.isIndiv(r)) return;
    const k = r.Year + '|' + m[1];
    let c = ros.get(k); if (!c) { c = new Map(); ros.set(k, c); }
    c.set(r.Player, (c.get(r.Player) || 0) + 1);
  });
  const lin = new Map();
  ros.forEach((c, k) => {
    const five = Array.from(c.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map((e) => e[0]);
    if (five.length < 5) return;
    const id = five.slice().sort().join('|'), [y, team] = k.split('|');
    let e = lin.get(id); if (!e) { e = { players: five, teams: new Set(), years: new Set() }; lin.set(id, e); }
    e.teams.add(team); e.years.add(+y);
  });
  const out = Array.from(lin.values()).map((e) => {
    const ys = Array.from(e.years).sort();
    const yl = ys.length > 1 ? `${ys[0]}–${String(ys[ys.length - 1]).slice(2)}` : String(ys[0]);
    const ps = e.players.map((p) => ({ Player: p, Role: (info.get(p) || {}).Role || '', V: ppy(p) }))
      .sort((a, b) => LP.ROLES.indexOf(a.Role) - LP.ROLES.indexOf(b.Role));
    const orgs = new Set(Array.from(e.teams).map((t) => LP.ORG[t] || t));
    return { label: `${Array.from(e.teams).join(' / ')} ${yl}`, players: ps, total: d3.sum(ps, (p) => p.V), orgs, years: ys, region: LP.league(info.get(e.players[0]) || {}) };
  }).sort((a, b) => b.total - a.total);
  // An organization appears at most once in any five-year span: keep its strongest lineup and drop others within 5 years.
  const kept = [];
  out.forEach((r) => {
    const clash = kept.some((k) => Array.from(r.orgs).some((o) => k.orgs.has(o)) && r.years.some((y) => k.years.some((z) => Math.abs(y - z) < 5)));
    if (!clash) kept.push(r);
  });
  return { status: 'ok', data: kept };
};

// The top 5 lineups as a plain list: team and years, the five players, and their average points per year.
dash.draw('listlineups', (el) => {
  const d = LP.lineups();
  if (d.status === 'loading') return;
  el.replaceChildren();
  if (d.status !== 'ok') { el.textContent = 'This list could not load its data.'; return; }
  d.data.slice(0, 5).forEach((r, i) => {
    const li = document.createElement('li');
    const b = document.createElement('b'); b.textContent = `${i + 1}. ${r.label}`;
    const m = document.createElement('span'); m.className = 'm';
    m.textContent = ` (avg ${LP.fmt(r.total / r.players.length)} legacy points per year)`;
    li.append(b, document.createTextNode(`: ${r.players.map((p) => p.Player).join(', ')}`), m);
    el.append(li);
  });
});

dash.draw('whatif-facts', (el) => {
  const d = dash.data('whatif');
  el.replaceChildren();
  if (d.status !== 'ok') return;
  const f = d.data.find((r) => r.Player === 'Faker');
  const top = d.data.slice().sort((a, b) => +a['What-if rank'] - +b['What-if rank'])[0];
  if (!f || !top) return;
  LP.factList(el, [
    ["Faker's what-if score", `${LP.fmt(+f['What-if total'])} (${LP.fmt(+f.Change)})`],
    ["Faker's what-if rank", `#${f['What-if rank']} (actually #${f['Actual rank']})`],
    ['New #1', `${top.Player}, ${LP.fmt(+top['What-if total'])}`]
  ]);
});

// Hypothetical: no Worlds at all. Every Worlds result and Finals MVP is removed; everything else stays.
dash.calc('noworlds', {
  inputs: ['breakdown'],
  fn: (rows) => {
    const W = ['Worlds win', 'Worlds runner-up', 'Worlds semifinal', 'Worlds quarterfinal', 'Worlds Finals MVP'];
    const out = rows.map((r) => {
      const w = W.reduce((s, c) => s + (+r[c + ' (pts)'] || 0), 0);
      const t = Math.round((+r.Total - w) * 1000) / 1000;
      return { Player: r.Player, Role: r.Role, Region: r.Region, 'Actual total': +r.Total, 'Actual rank': +r.Rank, 'What-if total': t, Change: Math.round((t - +r.Total) * 1000) / 1000 };
    }).sort((a, b) => b['What-if total'] - a['What-if total'] || a['Actual rank'] - b['Actual rank']);
    out.forEach((r, i) => { r['What-if rank'] = i + 1; });
    return out;
  }
});
LP.whatifChart = (el, d, aria) => {
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'This chart could not load its data.' : '—'; return; }
  const rows = d.data.filter((r) => (!LP.role || r.Role === LP.role) && (!LP.side || LP.inLeague(LP.league(r)))).sort((a, b) => +b['What-if total'] - +a['What-if total']).slice(0, 20);
  el.replaceChildren();
  if (!rows.length) { el.textContent = 'No players for this role.'; return; }
  const W = el.clientWidth || 600, rowH = 24, top = 4, bottom = 22;
  const H = top + bottom + rows.length * rowH;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', aria);
  const probe = svg.append('text').attr('class', 'name');
  const labelW = Math.max(70, ...rows.map((r) => { probe.text(`${r['What-if rank']}. ${r.Player}`); return probe.node().getComputedTextLength(); })) + 10;
  probe.text('10.00 (−4.10)'); const valW = probe.node().getComputedTextLength() + 12;
  probe.remove();
  const maxV = d3.max(rows, (r) => Math.max(+r['What-if total'], +r['Actual total'])) || 1;
  const x = d3.scaleLinear().domain([0, maxV]).range([labelW, W - valW]);
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW) / 80)));
  svg.append('g').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top).attr('y2', H - bottom)
    .style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text')
    .attr('x', (t) => x(t)).attr('y', H - 6).attr('text-anchor', 'middle').text((t) => t);
  const tip = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
  const blue = LP.STYLE['Worlds win'];
  rows.forEach((r, i) => {
    const cy = top + i * rowH + rowH / 2, a = +r['Actual total'], w = +r['What-if total'];
    const g = svg.append('g');
    g.append('text').attr('class', 'name').attr('x', labelW - 8).attr('y', cy).attr('dy', '0.35em')
      .attr('text-anchor', 'end').text(`${r['What-if rank']}. ${r.Player}`);
    g.append('line').attr('x1', x(Math.min(a, w))).attr('x2', x(Math.max(a, w))).attr('y1', cy).attr('y2', cy)
      .style('stroke', 'var(--cds-text-secondary)').style('stroke-opacity', 0.5).style('stroke-width', 2);
    g.append('circle').attr('cx', x(a)).attr('cy', cy).attr('r', 4.5).style('fill', 'var(--cds-text-secondary)').style('fill-opacity', 0.55);
    g.append('circle').attr('cx', x(w)).attr('cy', cy).attr('r', 5).style('fill', blue);
    const ch = +r.Change;
    g.append('text').attr('x', x(Math.max(a, w)) + 9).attr('y', cy).attr('dy', '0.35em')
      .text(`${LP.fmt(w)}${ch ? ` (${ch > 0 ? '+' : '−'}${LP.fmt(Math.abs(ch))})` : ''}`);
    g.append('rect').attr('x', labelW).attr('y', cy - rowH / 2).attr('width', Math.max(0, W - labelW)).attr('height', rowH)
      .style('fill', 'transparent')
      .hoverTip(tip, (ev) => {
        tip.style('display', null).html('');
        tip.append('div').text(`${r.Player} (${r.Role})`);
        tip.append('div').attr('class', 'm').text(`What-if ${LP.fmt(w)}, #${r['What-if rank']} · actual ${LP.fmt(a)}, #${r['Actual rank']}`);
        LP.tipAt(tip, el, ev);
      });
  });
};
LP.draw('chartnoworlds', 'noworlds', (el) => LP.whatifChart(el, dash.data('noworlds'), 'Actual and no-Worlds legacy points for the top 20 players if Worlds did not exist'));
LP.draw('chartwhatif', 'whatif', (el) => LP.whatifChart(el, dash.data('whatif'), 'Actual and what-if legacy points for the top 20 players if Faker had lost every Worlds final'));

// Swapped finals (G2 2019, Gen.G 2026): only the ten finalists change, so show each of them, actual vs what-if.
LP.swapChart = (el, d, win, lose, aria) => {
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'This chart could not load its data.' : '—'; return; }
  const rows = d.data.filter((r) => +r.Change).sort((a, b) => +b['What-if total'] - +a['What-if total']);
  el.replaceChildren();
  const W = el.clientWidth || 600, rowH = 26, top = 4, bottom = 22;
  const H = top + bottom + rows.length * rowH;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', aria);
  const lab = (r) => `${r.Player} (${+r.Change > 0 ? win : lose})`;
  const val = (r) => `${LP.fmt(+r['What-if total'])} · #${r['Actual rank']} → #${r['What-if rank']}`;
  const probe = svg.append('text').attr('class', 'name');
  const labelW = Math.max(70, ...rows.map((r) => { probe.text(lab(r)); return probe.node().getComputedTextLength(); })) + 10;
  const valW = Math.max(...rows.map((r) => { probe.text(val(r)); return probe.node().getComputedTextLength(); })) + 14;
  probe.remove();
  const maxV = d3.max(rows, (r) => Math.max(+r['What-if total'], +r['Actual total'])) || 1;
  const x = d3.scaleLinear().domain([0, maxV]).range([labelW, W - valW]);
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW - valW) / 80)));
  svg.append('g').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top).attr('y2', H - bottom).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text')
    .attr('x', (t) => x(t)).attr('y', H - 6).attr('text-anchor', 'middle').text((t) => t);
  rows.forEach((r, i) => {
    const cy = top + i * rowH + rowH / 2, a = +r['Actual total'], w = +r['What-if total'];
    const g = svg.append('g');
    g.append('text').attr('class', 'name').attr('x', labelW - 8).attr('y', cy).attr('dy', '0.35em').attr('text-anchor', 'end').text(lab(r));
    g.append('line').attr('x1', x(Math.min(a, w))).attr('x2', x(Math.max(a, w))).attr('y1', cy).attr('y2', cy)
      .style('stroke', 'var(--cds-text-secondary)').style('stroke-opacity', 0.5).style('stroke-width', 2);
    g.append('circle').attr('cx', x(a)).attr('cy', cy).attr('r', 4.5).style('fill', 'var(--cds-text-secondary)').style('fill-opacity', 0.55);
    g.append('circle').attr('cx', x(w)).attr('cy', cy).attr('r', 5).style('fill', LP.STYLE['Worlds win']);
    g.append('text').attr('x', x(Math.max(a, w)) + 9).attr('y', cy).attr('dy', '0.35em').text(val(r));
  });
};
dash.draw('chartg2', (el) => LP.swapChart(el, dash.data('whatif_g2'), 'G2', 'FPX',
  'Actual and what-if legacy points for the G2 and FunPlus Phoenix players if G2 had won Worlds 2019'));
dash.draw('chartgen', (el) => LP.swapChart(el, dash.data('whatif_gen'), 'GEN', 'BLG',
  'Actual and what-if legacy points for the Gen.G and Bilibili Gaming players if Gen.G had won Worlds 2026'));

// Dot rows on a 0–100% axis: each row has two or more labeled points, joined by a line.
LP.dotRows = (el, rows, o) => {
  el.replaceChildren();
  if (!rows.length) { el.textContent = 'No players for these filters.'; return; }
  const W = el.clientWidth || 600, rowH = 24, top = 4, bottom = 22;
  const H = top + bottom + rows.length * rowH;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', o.aria);
  const probe = svg.append('text').attr('class', 'name');
  const labelW = Math.max(70, ...rows.map((r) => { probe.text(r.Player); return probe.node().getComputedTextLength(); })) + 10;
  const valW = Math.max(...rows.map((r) => { probe.text(o.val(r)); return probe.node().getComputedTextLength(); })) + 14;
  probe.remove();
  const x = d3.scaleLinear().domain([0, 1]).range([labelW, W - valW]);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  svg.append('g').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top).attr('y2', H - bottom)
    .style('stroke', (t) => (t === 0.5 ? 'var(--cds-text-secondary)' : 'var(--cds-chart-grid)')).style('stroke-dasharray', (t) => (t === 0.5 ? '4 4' : null));
  svg.append('g').selectAll('text').data(ticks).join('text').attr('x', (t) => x(t)).attr('y', H - 6).attr('text-anchor', 'middle').text(d3.format('.0%'));
  const tip = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
  rows.forEach((r, i) => {
    const cy = top + i * rowH + rowH / 2, g = svg.append('g');
    g.append('text').attr('class', 'name').attr('x', labelW - 8).attr('y', cy).attr('dy', '0.35em').attr('text-anchor', 'end').text(r.Player);
    const pts = o.points(r).filter((p) => p.v != null);
    if (pts.length > 1) g.append('line').attr('x1', x(d3.min(pts, (p) => p.v))).attr('x2', x(d3.max(pts, (p) => p.v))).attr('y1', cy).attr('y2', cy)
      .style('stroke', 'var(--cds-text-secondary)').style('stroke-opacity', 0.5).style('stroke-width', 2);
    pts.forEach((p) => g.append('circle').attr('cx', x(p.v)).attr('cy', cy).attr('r', 5).style('fill', p.c).style('fill-opacity', p.op || 1)
      .style('stroke', 'var(--color-panel)').style('stroke-width', 1));
    g.append('text').attr('x', W - valW + 8).attr('y', cy).attr('dy', '0.35em').text(o.val(r));
    g.append('rect').attr('x', 0).attr('y', cy - rowH / 2).attr('width', W).attr('height', rowH).style('fill', 'transparent')
      .hoverTip(tip, (ev) => {
        tip.style('display', null).html('');
        o.tip(r).forEach((t, k) => tip.append('div').attr('class', k ? 'm' : null).text(t));
        LP.tipAt(tip, el, ev);
      });
  });
};
LP.legendItems = (ul, items) => {
  ul.replaceChildren();
  items.forEach(([label, c, op]) => {
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = c; sw.style.borderRadius = '50%'; if (op) sw.style.opacity = op;
    li.append(sw, document.createTextNode(label)); ul.append(li);
  });
};
LP.pct = (v) => (v == null ? '—' : d3.format('.0%')(v));

// Most game wins against the East: Western players' wins over LCK and LPL teams at internationals, stacked by league.
LP.WESTWC = { LCK: '#1d3f8f', LPL: '#6b97e3' };
dash.draw('westwins-legend', (ul) => {
  ul.replaceChildren();
  Object.entries(LP.WESTWC).forEach(([k, c]) => {
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = c;
    li.append(sw, document.createTextNode(`Wins against ${k} teams`)); ul.append(li);
  });
});
LP.FDRAWS.westwins = ['chartwestwins'];
LP.draw('chartwestwins', 'westwins', (el) => {
  const d = dash.data('eastrate');
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'This chart could not load its data.' : '—'; return; }
  const rows = d.data.filter((r) => (!LP.role || r.Role === LP.role) && (!LP.side || r.League === LP.side))
    .sort((a, b) => +b.W - +a.W || +b.G - +a.G).slice(0, 20);
  el.replaceChildren();
  if (!rows.length) { el.textContent = 'No players for these filters.'; return; }
  const W = el.clientWidth || 600, rowH = 24, top = 4, bottom = 22;
  const H = top + bottom + rows.length * rowH;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', 'Stacked bars of Western players\' game wins against LCK and LPL teams at international events');
  const probe = svg.append('text').attr('class', 'name');
  const labelW = Math.max(70, ...rows.map((r) => { probe.text(r.Player); return probe.node().getComputedTextLength(); })) + 10;
  probe.text('000'); const valW = probe.node().getComputedTextLength() + 12;
  probe.remove();
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => +r.W) || 1]).nice().range([labelW, W - valW]);
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW) / 70)));
  svg.append('g').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top).attr('y2', H - bottom).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text')
    .attr('x', (t) => x(t)).attr('y', H - 6).attr('text-anchor', 'middle').text((t) => t);
  const tip = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
  rows.forEach((r, i) => {
    const y = top + i * rowH, g = svg.append('g');
    g.append('text').attr('class', 'name').attr('x', labelW - 8).attr('y', y + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(r.Player);
    let acc = 0;
    Object.entries(LP.WESTWC).forEach(([lg, c]) => {
      const v = +r[lg + ' W'] || 0;
      if (!v) return;
      g.append('rect').attr('x', x(acc)).attr('y', y + 4).attr('height', rowH - 8).attr('width', Math.max(0, x(acc + v) - x(acc)))
        .style('fill', c).style('stroke', 'var(--color-panel)').style('stroke-width', 1)
        .hoverTip(tip, (ev) => {
          tip.style('display', null).html('');
          tip.append('div').text(`${r.Player} (${r.Role}, ${r.Region}): ${v} wins against ${lg} teams`);
          tip.append('div').attr('class', 'm').text(`${r.W} wins in ${r.G} games against the East (${LP.pct(+r['Win rate'])}) · vs LCK ${r['LCK W']}–${r['LCK L']} · vs LPL ${r['LPL W']}–${r['LPL L']}`);
          LP.tipAt(tip, el, ev);
        });
      acc += v;
    });
    g.append('text').attr('x', x(acc) + 6).attr('y', y + rowH / 2).attr('dy', '0.35em').text(r.W);
  });
});

// Bright lights merchants: clutch games of Worlds knockouts (weighted) against every other international game.
dash.draw('g45-legend', (ul) => LP.legendItems(ul, [['All other international games', 'var(--cds-text-secondary)', 0.6], ['Clutch games at Worlds (weighted)', LP.STYLE['Worlds win']]]));
LP.FDRAWS.g45 = ['chartg45'];
LP.draw('chartg45', 'g45', (el) => {
  const d = dash.data('g45');
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'This chart could not load its data.' : '—'; return; }
  const rows = d.data.filter((r) => (+r['G45 W'] + +r['G45 L']) >= 6 && r['Other rate'] != null && (!LP.role || r.Role === LP.role) && (!LP.side || LP.inLeague(r.League)))
    .map((r) => Object.assign({}, r, { gap: +r['Weighted rate'] - +r['Other rate'] }))
    .sort((a, b) => b.gap - a.gap || a.Player.localeCompare(b.Player));
  const pp = (v) => `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)} pts`;
  LP.dotRows(el, rows, {
    aria: 'Each player\'s weighted win rate in the clutch games of Worlds knockout series against their win rate in every other international game',
    points: (r) => [{ v: +r['Other rate'], c: 'var(--cds-text-secondary)', op: 0.6 }, { v: +r['Weighted rate'], c: LP.STYLE['Worlds win'] }],
    val: (r) => pp(r.gap),
    tip: (r) => [`${r.Player} (${r.Role}, ${r.Region}): ${pp(r.gap)}`,
      `Game 3 do-or-die ${r['G3down W']}–${r['G3down L']} · Game 4 close-out ${r['G4up W']}–${r['G4up L']} · Game 4 do-or-die ${r['G4down W']}–${r['G4down L']} · Game 5 ${r['G5 W']}–${r['G5 L']}`,
      `Clutch win rate (weighted) ${LP.pct(+r['Weighted rate'])} · all other international games ${r['Other W']}–${r['Other L']} (${LP.pct(+r['Other rate'])})`]
  });
});

// The most unlikely Worlds title runs: the chance of winning all three knockout series, shown as "1 in N".
dash.draw('chartunlikely', (el) => {
  const d = dash.data('unlikely');
  if (d.status === 'loading') return;
  el.classList.remove('dash-skeleton');
  if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'This chart could not load its data.' : '—'; return; }
  const rows = d.data.slice().sort((a, b) => +a.RawChance - +b.RawChance);
  el.replaceChildren();
  const W = el.clientWidth || 600, rowH = 28, top = 4, bottom = 22;
  const H = top + bottom + rows.length * rowH;
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
    .attr('role', 'img').attr('aria-label', 'Worlds champions 2018 to 2026 ranked by how unlikely their knockout run was, as odds of one in N');
  const lab = (r) => `${r.Year} ${r.Champion}`;
  const val = (r) => `1 in ${Math.round(1 / +r.RawChance)} · ${d3.format('.1%')(+r.RawChance)}`;
  const probe = svg.append('text').attr('class', 'name');
  const labelW = Math.max(70, ...rows.map((r) => { probe.text(lab(r)); return probe.node().getComputedTextLength(); })) + 10;
  const valW = Math.max(...rows.map((r) => { probe.text(val(r)); return probe.node().getComputedTextLength(); })) + 12;
  probe.remove();
  const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => 1 / +r.RawChance) || 1]).nice().range([labelW, W - valW]);
  const ticks = x.ticks(Math.max(2, Math.floor((W - labelW - valW) / 70)));
  svg.append('g').selectAll('line').data(ticks).join('line')
    .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', top).attr('y2', H - bottom).style('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(ticks).join('text')
    .attr('x', (t) => x(t)).attr('y', H - 6).attr('text-anchor', 'middle').text((t) => (t ? `1 in ${t}` : '0'));
  const tip = d3.select(el).append('div').attr('class', 'tip').style('display', 'none');
  const pct = d3.format('.0%');
  rows.forEach((r, i) => {
    const y = top + i * rowH, g = svg.append('g');
    g.append('text').attr('class', 'name').attr('x', labelW - 8).attr('y', y + rowH / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text(lab(r));
    g.append('rect').attr('x', x(0)).attr('y', y + 5).attr('height', rowH - 10).attr('rx', 2).attr('width', Math.max(2, x(1 / +r.RawChance) - x(0)))
      .style('fill', i === 0 ? LP.STYLE['Worlds win'] : LP.STYLE['Worlds semifinal'])
      .hoverTip(tip, (ev) => {
        tip.style('display', null).html('');
        tip.append('div').text(`${lab(r)}: ${val(r)} to win all three knockout series`);
        ['Quarterfinal', 'Semifinal', 'Final'].forEach((k) => {
          if (r[k + ' opponent']) tip.append('div').attr('class', 'm').text(`${k} vs ${r[k + ' opponent']}, ${r[k + ' score']}: ${pct(+r[k + ' raw'])} chance`);
        });
        LP.tipAt(tip, el, ev);
      });
    g.append('text').attr('x', x(1 / +r.RawChance) + 6).attr('y', y + rowH / 2).attr('dy', '0.35em').text(val(r));
  });
});

dash.draw('weights', (tb) => {
  const d = dash.data('strength');
  tb.replaceChildren();
  if (d.status !== 'ok') {
    if (d.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 13; td.className = 'l'; td.textContent = 'This table could not load its data.'; }
    return;
  }
  d.data.slice().sort((a, b) => +b.Year - +a.Year).forEach((r) => {
    const tr = tb.insertRow();
    const add = (txt, cls) => { const td = tr.insertCell(); td.textContent = txt; if (cls) td.className = cls; return td; };
    add(r.Year, 'l');
    LP.LEAGUES.forEach((g) => add(LP.fmt(+r[g]), +r[g] === 1 ? 'zero' : ''));
    LP.LEAGUES.forEach((g) => add(r[g + ' intl'] == null ? '—' : LP.fmt(+r[g + ' intl']), +r[g + ' intl'] === 1 ? 'zero' : ''));
    LP.LEAGUES.forEach((g) => add(String(Math.round(+r[g + ' Elo']))));
  });
});

LP.draw('table', 'table', (tb) => {
  const d = LP.data('breakdown', 2013, 2026);
  tb.replaceChildren();
  if (d.status !== 'ok') {
    if (d.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 20; td.className = 'l'; td.textContent = 'This table could not load its data.'; }
    return;
  }
  LP.byRole(d.data).slice().sort((a, b) => +a.Rank - +b.Rank).slice(0, LP.TOP).forEach((r, i) => {
    const tr = tb.insertRow();
    const add = (txt, cls) => { const td = tr.insertCell(); td.textContent = txt; if (cls) td.className = cls; return td; };
    add(i + 1); add(r.Player, 'l'); add(r.Region, 'l'); add(LP.fmt(+r.Total), 'tot');
    LP.CATS.forEach((c) => {
      const v = +r[c + ' (pts)'] || 0, n = +r[c + ' (count)'] || 0;
      const td = add(LP.fmt(v), v ? '' : 'zero');
      if (n) td.setAttribute('data-n', '×' + n);
    });
  });
});

dash.draw('player', (dl) => {
  const q = LP.query || '';
  const rows = LP.rows().filter((r) => !q || r.Player.toLowerCase().includes(q))
    .sort((a, b) => (q ? (+b.Player.toLowerCase().startsWith(q)) - (+a.Player.toLowerCase().startsWith(q)) : 0) || (+a.Rank - +b.Rank))
    .slice(0, 30);
  dl.replaceChildren(...rows.map((r) => { const o = document.createElement('option'); o.value = r.Player; o.label = `#${r.Rank} · ${r.Role} · ${r.Region}`; return o; }));
  if (!LP.player) {
    const all = LP.rows();
    const start = all.find((r) => r.Player === 'Uzi') || all[0];
    if (start) {
      LP.player = start.Player;
      document.querySelectorAll('#who').forEach((inp) => { if (!inp.value) inp.value = start.Player; });
      dash.draw('facts'); dash.draw('detail');
    }
  }
});

dash.draw('facts', (el) => {
  const all = LP.rows();
  el.replaceChildren();
  const r = all.find((x) => x.Player === LP.player);
  if (!r) return;
  const roleRank = all.filter((x) => x.Role === r.Role && +x.Total > +r.Total).length + 1;
  LP.factList(el, [
    ['Total', LP.fmt(+r.Total)],
    ['Overall rank', `#${r.Rank} of ${all.length}`],
    [`Rank among ${r.Role.toLowerCase()} players`, `#${roleRank}`],
    ['Region', r.Region],
    ['Years played', r.Years ? String(r.Years) : '—'],
    ['International', LP.fmt(LP.val(r, 'intl'))],
    ['Domestic titles', LP.fmt(LP.val(r, 'Domestic titles'))],
    ['Award credit', LP.fmt(LP.val(r, 'Award credit'))],
    ['Season MVP', LP.fmt(LP.val(r, 'Season MVP'))],
    ['All-Pro', LP.fmt(LP.val(r, 'allpro'))]
  ]);
});

dash.draw('detail', (tb) => {
  const d = dash.data('detail');
  tb.replaceChildren();
  if (d.status !== 'ok') {
    if (d.status === 'error') { const tr = tb.insertRow(); const td = tr.insertCell(); td.colSpan = 4; td.className = 'l'; td.textContent = 'This table could not load its data.'; }
    return;
  }
  d.data.filter((r) => r.Player === LP.player)
    .sort((a, b) => (+b.Year - +a.Year) || (+b.Points - +a.Points))
    .forEach((r) => {
      const tr = tb.insertRow();
      const add = (txt, cls) => { const td = tr.insertCell(); td.textContent = txt; if (cls) td.className = cls; };
      add(r.Year, 'l'); add(r.Achievement, 'l'); add(r.Category, 'l'); add(d3.format('.3f')(+r.Points));
    });
});

// Build your own rankings: every achievement is stored as a "unit" of one knob (MSI title, a year's domestic titles,
// ...). Points = unit x knob x region weight (domestic) or underdog refund (international). Region weight =
// min(1, 2P)^e, where e = 0 ignores region strength, 0.5 is the default (square root) and 1 drops the square root.
LP.KNOB_DEFAULTS = { msi: 1 / 3, fs: 1 / 4, fmvp: 25, titles: 1 / 3, mvp: 1 / 2, ap1: 1 / 4, ap2: 1 / 8, e: 0.5 };
LP.knobs = Object.assign({}, LP.KNOB_DEFAULTS);
LP.MAJORS = new Set(['LCK', 'LPL', 'LEC', 'LCS']);
LP.cw = (L, Y) => {
  const d = dash.data('custom');
  if (!LP.MAJORS.has(L) || d.status !== 'ok') return 1;
  const b = d.data.base[`${L} ${Y}`];
  return b == null ? 1 : Math.pow(b, LP.knobs.e);
};
LP.crefund = (L, Y) => {
  const d = dash.data('custom'), K = LP.knobs;
  if (!LP.MAJORS.has(L) || K.e === 0 || d.status !== 'ok' || d.data.base[`${L} ${Y - 1}`] == null) return 1;
  const f = K.fmvp / 100, dom = K.titles + K.mvp;
  const intl = 1 + (Y >= 2014 ? f : 0) + (Y >= 2015 && Y !== 2020 ? K.msi * (1 + f) : 0) + (Y >= 2025 ? K.fs * (1 + f) : 0);
  return 1 + dom * (1 - LP.cw(L, Y - 1)) / intl;
};
LP.cvalue = (r) => {
  const K = LP.knobs, f = K.fmvp / 100;
  const knob = { worlds: 1, msi: K.msi, fs: K.fs, worlds_mvp: f, msi_mvp: K.msi * f, fs_mvp: K.fs * f, titles: K.titles, mvp: K.mvp, ap1: K.ap1, ap2: K.ap2 }[r.K];
  const dom = r.K === 'titles' || r.K === 'mvp' || r.K === 'ap1' || r.K === 'ap2';
  return r.U * knob * (dom ? LP.cw(r.L, r.Y) : LP.crefund(r.L, r.Y));
};
LP.cache = null;
LP.custom = () => {
  const d = dash.data('custom'), br = dash.data('breakdown');
  if (d.status !== 'ok') return d;
  if (br.status !== 'ok') return br;
  const key = JSON.stringify(LP.knobs);
  if (LP.cache && LP.cache.key === key) return LP.cache.res;
  const info = new Map(br.data.map((r) => [r.Player, r]));
  const agg = new Map(), detail = [];
  d.data.rows.forEach((r) => {
    const v = LP.cvalue(r);
    detail.push(Object.assign({ V: v }, r));
    let a = agg.get(r.P);
    if (!a) {
      const p = info.get(r.P) || {};
      a = { Player: r.P, Region: p.Region || '', Side: p.Side || '', Role: p.Role || '', Years: p.Years, Total: 0, Default: +p.Total || 0, 'Default rank': +p.Rank || null };
      LP.CATS.forEach((c) => { a[c + ' (count)'] = 0; a[c + ' (pts)'] = 0; });
      agg.set(r.P, a);
    }
    a[r.C + ' (count)'] += 1; a[r.C + ' (pts)'] += v; a.Total += v;
  });
  const rows = Array.from(agg.values()).sort((a, b) => b.Total - a.Total || a.Player.localeCompare(b.Player));
  rows.forEach((r, i) => { r.Rank = i + 1; });
  const res = { status: 'ok', data: rows, detail };
  LP.cache = { key, res };
  return res;
};
LP.CUSTOM_DRAWS = ['customchart', 'customrole-Top', 'customrole-Jungle', 'customrole-Mid', 'customrole-Bot', 'customrole-Support',
  'custom-facts', 'custom-detail', 'custom-region-label', 'custom-region-note', 'custom-summary'];
LP.FDRAWS.custom = ['customchart'];
LP.FDRAWS.customroles = ['customrole-Top', 'customrole-Jungle', 'customrole-Mid', 'customrole-Bot', 'customrole-Support'];
LP.redrawCustom = () => LP.CUSTOM_DRAWS.forEach((n) => dash.draw(n));
LP.isDefault = (k) => Math.abs(LP.knobs[k] - LP.KNOB_DEFAULTS[k]) < 0.0005 * Math.max(1, LP.KNOB_DEFAULTS[k]);
document.querySelectorAll('[data-knob]').forEach((inp) => {
  const k = inp.getAttribute('data-knob');
  const upd = () => {
    const v = parseFloat(inp.value);
    if (!Number.isFinite(v) || v < 0) return;
    // the inputs show rounded defaults (0.333): treat those as the exact default
    LP.knobs[k] = Math.abs(v - LP.KNOB_DEFAULTS[k]) < 0.0006 * Math.max(1, LP.KNOB_DEFAULTS[k]) ? LP.KNOB_DEFAULTS[k] : v;
    inp.classList.toggle('changed', inp.type !== 'range' && !LP.isDefault(k));
    LP.redrawCustom();
  };
  inp.addEventListener('input', upd);
  inp.addEventListener('change', upd);
});
document.querySelectorAll('#custom-reset').forEach((btn) => btn.addEventListener('click', () => {
  LP.knobs = Object.assign({}, LP.KNOB_DEFAULTS);
  document.querySelectorAll('[data-knob]').forEach((inp) => {
    const k = inp.getAttribute('data-knob'), v = LP.KNOB_DEFAULTS[k];
    inp.value = k === 'fmvp' ? String(v) : k === 'e' ? '0.5' : String(Math.round(v * 1000) / 1000);
    inp.classList.remove('changed');
  });
  LP.redrawCustom();
}));
dash.draw('custom-region-label', (el) => {
  const e = LP.knobs.e;
  const name = e === 0 ? 'ignored' : Math.abs(e - 0.5) < 1e-9 ? 'default (square root)' : Math.abs(e - 1) < 1e-9 ? 'weighted heavily (no square root)' : e < 0.5 ? 'softer than default' : 'stricter than default';
  el.textContent = `Exponent ${e.toFixed(2)}: ${name}`;
});
dash.draw('custom-region-note', (el) => {
  if (dash.data('custom').status !== 'ok') return;
  const e = LP.knobs.e;
  if (e === 0) { el.textContent = 'Every league counts in full, and there is no underdog refund on international results.'; return; }
  el.textContent = `Domestic weight = min(1, 2 × P)^${e.toFixed(2)}, where P is the league's chance of beating that year's top-rated league. For example, the LCS's 2025 domestic results count ×${LP.cw('LCS', 2025).toFixed(2)} and the LEC's ×${LP.cw('LEC', 2025).toFixed(2)}; in return, their 2026 international results earn ×${LP.crefund('LCS', 2026).toFixed(2)} and ×${LP.crefund('LEC', 2026).toFixed(2)}.`;
});
dash.draw('custom-summary', (el) => {
  const c = LP.custom();
  if (c.status !== 'ok') return;
  const changed = Object.keys(LP.KNOB_DEFAULTS).some((k) => !LP.isDefault(k));
  if (!changed) { el.textContent = 'Showing the default weights.'; return; }
  const moved = c.data.slice(0, 30).filter((r) => r['Default rank'] !== r.Rank).length;
  const top = c.data[0];
  el.textContent = `#1: ${top.Player} (${LP.fmt(top.Total)}). ${moved} of your top 30 sit at a different rank than by default.`;
});
// Label each bar with how far the player moved from the default ranking (within the filters shown).
LP.withMoves = (c, n) => {
  if (c.status !== 'ok') return c;
  const shown = LP.byRole(c.data);
  const defRank = new Map(shown.slice().sort((a, b) => b.Default - a.Default || a.Player.localeCompare(b.Player)).map((r, i) => [r.Player, i + 1]));
  return { status: 'ok', data: shown.map((r, i) => {
    const mv = defRank.get(r.Player) - (i + 1);
    return Object.assign({}, r, { Player: mv ? `${r.Player} ${mv > 0 ? '▲' : '▼'}${Math.abs(mv)}` : r.Player });
  }) };
};
LP.draw('customchart', 'custom', (el) => LP.stacked(el, LP.withMoves(LP.custom()), (a, b) => b.Total - a.Total || a.Player.localeCompare(b.Player),
  'Stacked bars of the top 30 players by legacy points with your weights', 30));
['Top', 'Jungle', 'Mid', 'Bot', 'Support'].forEach((R) => {
  LP.draw('customrole-' + R, 'customroles', (el) => {
    LP.role = R;
    LP.stacked(el, LP.withMoves(LP.custom()), (a, b) => b.Total - a.Total || a.Player.localeCompare(b.Player),
      `Stacked bars of the top 10 ${R.toLowerCase()} players with your weights`, 10);
  });
});
LP.customWho = 'Faker';
document.querySelectorAll('#custom-who').forEach((inp) => {
  const pick = () => {
    const v = inp.value.trim().toLowerCase();
    const hit = LP.rows().find((r) => r.Player.toLowerCase() === v);
    if (hit) { LP.customWho = hit.Player; dash.draw('custom-facts'); dash.draw('custom-detail'); }
  };
  inp.addEventListener('change', pick);
  inp.addEventListener('input', pick);
});
dash.draw('custom-facts', (el) => {
  const c = LP.custom();
  el.replaceChildren();
  if (c.status !== 'ok') return;
  const r = c.data.find((x) => x.Player === LP.customWho);
  if (!r) return;
  const roleRank = c.data.filter((x) => x.Role === r.Role && x.Total > r.Total).length + 1;
  const arrow = (a, b) => (a === b ? `#${b}` : `#${b} (was #${a})`);
  const dRole = LP.rows().filter((x) => x.Role === r.Role && +x.Total > r.Default).length + 1;
  LP.factList(el, [
    ['Your total', `${LP.fmt(r.Total)} (default ${LP.fmt(r.Default)})`],
    ['Overall rank', arrow(r['Default rank'], r.Rank)],
    [`Rank among ${String(r.Role).toLowerCase()} players`, arrow(dRole, roleRank)],
    ['Region', r.Region]
  ]);
});
dash.draw('custom-detail', (tb) => {
  const c = LP.custom();
  tb.replaceChildren();
  if (c.status !== 'ok') return;
  const def = new Map();
  const det = dash.data('detail');
  if (det.status === 'ok') det.data.forEach((r) => { if (r.Player === LP.customWho) def.set(r.Year + '|' + r.Achievement, +r.Points); });
  c.detail.filter((r) => r.P === LP.customWho).sort((a, b) => (b.Y - a.Y) || (b.V - a.V)).forEach((r) => {
    const tr = tb.insertRow();
    const add = (txt, cls) => { const td = tr.insertCell(); td.textContent = txt; if (cls) td.className = cls; };
    add(r.Y, 'l'); add(r.A, 'l'); add(r.C, 'l'); add(d3.format('.3f')(r.V), 'tot');
    const dv = def.get(r.Y + '|' + r.A);
    add(dv == null ? '—' : d3.format('.3f')(dv), 'zero');
  });
});

// Highlight the section in view in the sticky navigation: the last section whose top has passed just under the bar.
(() => {
  const links = Array.from(document.querySelectorAll('nav.toc a'));
  const secs = links.map((a) => document.getElementById(a.getAttribute('href').slice(1)));
  let cur = -1;
  const update = () => {
    let k = -1;
    secs.forEach((el, i) => { if (el && el.getBoundingClientRect().top <= 90) k = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) k = secs.length - 1;  // at the bottom: the last section
    if (k === cur) return;
    cur = k;
    links.forEach((a, i) => a.classList.toggle('on', i === k));
    const a = links[k], bar = a && a.parentElement;
    if (bar && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: a.offsetLeft - 12, behavior: 'smooth' });
  };
  window.addEventListener('scroll', update, { passive: true });
  update();
})();
