(() => {
  'use strict';

  const I18N = {
    en: {
      language: 'Language', currency: 'Currency', start: 'Campaign Start', end: 'Campaign End',
      revenue: 'Total Revenue', aov: 'Avg. Order Value',
      prospects: 'Prospects', leads: 'Leads', customers: 'Customers',
      leadRate: 'Lead Response Rate', prospectRate: 'Prospect Response Rate',
      months: 'Months', month: 'Month', people: 'people',
      currencies: { USD: 'US Dollar', EUR: 'Euro', GBP: 'British Pound', BGN: 'Bulgarian Lev' },
      monthNames: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      numberLocale: 'en-US'
    },
    bg: {
      language: 'Език', currency: 'Валута', start: 'Начало на кампанията', end: 'Край на кампанията',
      revenue: 'Общ оборот', aov: 'Средна стойност на поръчката',
      prospects: 'Контакти', leads: 'Потенциални клиенти', customers: 'Клиенти',
      leadRate: 'Процент на отговорите от потенциални клиенти', prospectRate: 'Процент на отговорите от контакти',
      months: 'Месеци', month: 'Месец', people: 'души',
      currencies: { USD: 'Щатски долар', EUR: 'Евро', GBP: 'Британска лира', BGN: 'Български лев' },
      monthNames: ['ян', 'фев', 'мар', 'апр', 'май', 'юни', 'юли', 'авг', 'сеп', 'окт', 'ное', 'дек'],
      numberLocale: 'bg-BG'
    }
  };

  const SYMBOLS = { USD: '$', EUR: '€', GBP: '£', BGN: 'лв' };

  const FLAGS = {
    en: "data:image/svg+xml;utf8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 12"><rect width="18" height="12" fill="#fff"/>' +
      '<g fill="#d5334a"><rect y="0" width="18" height="1"/><rect y="2" width="18" height="1"/><rect y="4" width="18" height="1"/>' +
      '<rect y="6" width="18" height="1"/><rect y="8" width="18" height="1"/><rect y="10" width="18" height="1"/>' +
      '<rect y="11" width="18" height="1"/></g><rect width="8" height="6.4" fill="#2e4a8f"/></svg>'),
    bg: "data:image/svg+xml;utf8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 12"><rect width="18" height="4" fill="#fff"/>' +
      '<rect y="4" width="18" height="4" fill="#00966e"/><rect y="8" width="18" height="4" fill="#d62612"/></svg>')
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    language: $('language'), currency: $('currency'), flag: $('flag'),
    start: $('start'), end: $('end'), startText: $('startText'), endText: $('endText'),
    revenue: $('revenue'), aov: $('aov'),
    svg: $('chartSvg'), chart: $('chart'), tooltip: $('tooltip'),
    leadSlider: $('leadSlider'), prospectSlider: $('prospectSlider'),
    leadValue: $('leadValue'), prospectValue: $('prospectValue')
  };

  const state = { leadRate: 40, prospectRate: 20, tooltipPinned: true };
  let model = null;

  // Chart geometry (pixels), matching the reference layout
  const G = { x0: 44, right: 36.5, gridTop: 36, axisY: 354, barTop: 42.5, pitch: 51.5, barH: 46 };
  const SVGNS = 'http://www.w3.org/2000/svg';

  const t = () => I18N[el.language.value];
  const fmt = (n) => Math.round(n).toLocaleString(t().numberLocale);
  const ceil = (n) => Math.ceil(n - 1e-9);

  function svg(name, attrs, text) {
    const node = document.createElementNS(SVGNS, name);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function formatDate(value) {
    if (!value) return '';
    const [y, m, d] = value.split('-');
    return `${d}-${t().monthNames[Number(m) - 1]}-${y}`;
  }

  function monthCount() {
    const a = new Date(el.start.value);
    const b = new Date(el.end.value);
    const days = (b - a) / 86400000;
    if (!isFinite(days) || days <= 0) return 1;
    return Math.max(1, Math.round(days / 30.4375));
  }

  function compute() {
    const revenue = Math.max(0, parseFloat(el.revenue.value) || 0);
    const aov = Math.max(0, parseFloat(el.aov.value) || 0);
    const customers = aov > 0 ? ceil(revenue / aov) : 0;
    const leads = ceil(customers * 100 / state.leadRate);
    const prospects = ceil(leads * 100 / state.prospectRate);
    return { customers, leads, prospects, months: monthCount() };
  }

  function niceStep(max, maxTicks) {
    for (const base of [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000]) {
      for (const m of [1, 2, 5]) {
        if (max / (m * base) <= maxTicks) return m * base;
      }
    }
    return max;
  }

  function renderStats() {
    const { customers, leads, prospects } = model;
    const pct = (v) => (prospects ? Math.round((v / prospects) * 100) : 0);
    $('prospectsVal').textContent = fmt(prospects);
    $('leadsVal').textContent = fmt(leads);
    $('customersVal').textContent = fmt(customers);
    $('prospectsPct').textContent = `${prospects ? 100 : 0}%`;
    $('leadsPct').textContent = `${pct(leads)}%`;
    $('customersPct').textContent = `${pct(customers)}%`;
    $('prospectsBar').style.width = `${prospects ? 100 : 0}%`;
    $('leadsBar').style.width = `${pct(leads)}%`;
    $('customersBar').style.width = `${pct(customers)}%`;
  }

  function renderChart() {
    const W = el.chart.clientWidth;
    const H = el.chart.clientHeight;
    const { customers, leads, prospects, months } = model;
    const plotW = Math.max(50, W - G.x0 - G.right);
    const max = prospects || 100;
    const sx = plotW / max;
    const s = t();

    el.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    el.svg.textContent = '';

    const grid = svg('g', { class: 'grid' });
    const axis = svg('g', { class: 'axis' });
    const step = niceStep(max, Math.max(2, Math.floor(plotW / 62)));
    for (let v = 0; v <= max + 1e-9; v += step) {
      const x = G.x0 + v * sx;
      grid.appendChild(svg('line', { x1: x, x2: x, y1: G.gridTop, y2: G.axisY }));
      axis.appendChild(svg('line', { x1: x, x2: x, y1: G.axisY, y2: G.axisY + 5 }));
      axis.appendChild(svg('text', { x, y: 363, 'text-anchor': 'middle', 'dominant-baseline': 'middle', style: 'stroke:none' }, `${v.toLocaleString(s.numberLocale)} ${s.people}`));
    }
    el.svg.append(grid, axis);

    const bars = svg('g');
    const ticks = svg('g', { class: 'axis' });
    for (let i = 0; i < months; i++) {
      const f = (i + 1) / months;
      const top = G.barTop + i * G.pitch;
      const mid = top + G.barH / 2;
      const group = svg('g', { 'data-month': i + 1 });
      group.appendChild(svg('rect', { class: 'bar-p', x: G.x0, y: top, width: prospects * f * sx, height: G.barH }));
      group.appendChild(svg('rect', { class: 'bar-l', x: G.x0, y: top + 3.5, width: leads * f * sx, height: G.barH - 7 }));
      group.appendChild(svg('rect', { class: 'bar-c', x: G.x0, y: top + 6.75, width: customers * f * sx, height: G.barH - 13.5 }));
      const show = (e) => showTooltip(e, i, mid, f);
      group.addEventListener('pointerdown', show);
      group.addEventListener('pointermove', show);
      group.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') hideTooltip(); });
      bars.appendChild(group);
      ticks.appendChild(svg('line', { x1: G.x0 - 5, x2: G.x0, y1: mid, y2: mid }));
      ticks.appendChild(svg('text', { x: G.x0 - 7, y: mid, 'text-anchor': 'end', 'dominant-baseline': 'middle' }, i + 1));
    }
    el.svg.append(ticks, bars);
    el.svg.appendChild(svg('text', { x: 26, y: (G.barTop + G.axisY) / 2 - 5, 'text-anchor': 'middle', 'dominant-baseline': 'middle', transform: `rotate(-90 26 ${(G.barTop + G.axisY) / 2 - 5})`, style: 'font-size:8px' }, s.months));

    if (state.tooltipPinned) {
      const idx = Math.min(2, months - 1);
      const mid = G.barTop + idx * G.pitch + G.barH / 2;
      fillTooltip(idx, (idx + 1) / months);
      placeTooltip(156, mid);
    } else {
      hideTooltip();
    }
  }

  function fillTooltip(i, f) {
    const s = t();
    const { customers, leads, prospects } = model;
    el.tooltip.innerHTML = '';
    [`${s.month} #${i + 1}`, `${s.prospects}: ${fmt(prospects * f)}`, `${s.leads}: ${fmt(leads * f)}`, `${s.customers}: ${fmt(customers * f)}`]
      .forEach((line) => {
        const row = document.createElement('div');
        row.textContent = line;
        el.tooltip.appendChild(row);
      });
    el.tooltip.hidden = false;
  }

  function placeTooltip(x, midY) {
    const left = Math.max(0, Math.min(x + 3, el.chart.clientWidth - el.tooltip.offsetWidth));
    el.tooltip.style.left = `${left}px`;
    el.tooltip.style.top = `${midY - el.tooltip.offsetHeight / 2}px`;
  }

  function showTooltip(e, i, mid, f) {
    state.tooltipPinned = false;
    const box = el.chart.getBoundingClientRect();
    fillTooltip(i, f);
    placeTooltip(e.clientX - box.left, mid);
  }

  function hideTooltip() {
    state.tooltipPinned = false;
    el.tooltip.hidden = true;
  }

  function render() {
    model = compute();
    renderStats();
    renderChart();
  }

  // ---------- Controls ----------
  function applyLanguage() {
    const s = t();
    document.documentElement.lang = el.language.value;
    document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = s[n.dataset.i18n]; });
    el.flag.style.backgroundImage = `url("${FLAGS[el.language.value]}")`;
    [...el.currency.options].forEach((o) => { o.textContent = `${SYMBOLS[o.value]} ${s.currencies[o.value]}`; });
    el.startText.textContent = formatDate(el.start.value);
    el.endText.textContent = formatDate(el.end.value);
  }

  function applyCurrency() {
    document.querySelectorAll('[data-currency-symbol]').forEach((n) => { n.textContent = SYMBOLS[el.currency.value]; });
  }

  function setupSlider(slider, valueEl, key) {
    const set = (value) => {
      const v = Math.min(100, Math.max(1, Math.round(value * 100) / 100));
      state[key] = v;
      slider.style.setProperty('--p', v / 100);
      slider.setAttribute('aria-valuenow', v);
      valueEl.textContent = `${v.toFixed(2)}%`;
      render();
    };
    const fromPointer = (e) => {
      const r = slider.getBoundingClientRect();
      set(((e.clientX - r.left) / r.width) * 100);
    };
    slider.addEventListener('pointerdown', (e) => {
      slider.setPointerCapture(e.pointerId);
      slider.focus();
      fromPointer(e);
      const move = (ev) => fromPointer(ev);
      const up = () => {
        slider.removeEventListener('pointermove', move);
        slider.removeEventListener('pointerup', up);
        slider.removeEventListener('pointercancel', up);
      };
      slider.addEventListener('pointermove', move);
      slider.addEventListener('pointerup', up);
      slider.addEventListener('pointercancel', up);
    });
    slider.addEventListener('keydown', (e) => {
      const stepSize = e.shiftKey ? 10 : 1;
      const actions = {
        ArrowRight: state[key] + stepSize, ArrowUp: state[key] + stepSize,
        ArrowLeft: state[key] - stepSize, ArrowDown: state[key] - stepSize,
        Home: 1, End: 100
      };
      if (e.key in actions) { e.preventDefault(); set(actions[e.key]); }
    });
    set(state[key]);
  }

  el.language.addEventListener('change', () => { applyLanguage(); render(); });
  el.currency.addEventListener('change', applyCurrency);
  [el.start, el.end].forEach((input) => {
    input.addEventListener('change', () => { applyLanguage(); render(); });
    input.addEventListener('click', () => { try { input.showPicker(); } catch (_) { /* not supported */ } });
  });
  [el.revenue, el.aov].forEach((input) => input.addEventListener('input', render));
  new ResizeObserver(() => { if (model) renderChart(); }).observe(el.chart);

  applyLanguage();
  applyCurrency();
  setupSlider(el.leadSlider, el.leadValue, 'leadRate');
  setupSlider(el.prospectSlider, el.prospectValue, 'prospectRate');
  render();
})();

