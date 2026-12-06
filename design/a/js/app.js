(function () {
  'use strict';
  const LC = window.LoanCalc;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const fmt = (v, d = 0) => !Number.isFinite(v) ? '―' : (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d });
  const yen = v => fmt(Math.round(v), 0);
  const pct = (v, d = 3) => fmt(v * 100, d).replace(/0+$/, '').replace(/\.$/, '.0');
  function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 2200); }
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const KEY = 'car-loan-calc-inputs';
  const num = s => { const t = String(s ?? '').trim().replace(/[０-９．－，]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[,\s円]/g, ''); return t === '' ? NaN : Number(t); };
  const nextMonth = () => (new Date().getMonth() + 1) % 12 + 1;

  const DEF = () => ({ price: '3,000,000', down: '500,000', preset: '', apr: '3.0', n: '60', first: String(nextMonth()), method: 'level',
    balloon: '', bmode: 'none', bamt: '', binc: 'add', bshare: '', bm1: '7', bm2: '12', unit: '1', adj: 'last',
    ppk: '', ppx: '', target: '30,000', dir: 'fwd', rc: [{ k: '', apr: '' }, { k: '', apr: '' }, { k: '', apr: '' }], rule: 'recalc' });
  let st = store.get(KEY);
  if (!st || !st.c) st = { mode: 'calc', view: 'base', chart: 'bal', c: DEF() };
  if (!['bal', 'bars'].includes(st.chart)) st.chart = 'bal';
  st.c = Object.assign(DEF(), st.c);
  if (!Array.isArray(st.c.rc) || st.c.rc.length !== 3) st.c.rc = DEF().rc;
  const save = () => store.set(KEY, st);

  const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  const GROUPS = { bank: '銀行（公表値）', dealer: 'ディーラー・信販（支払例・キャンペーン）', range: '相場の目安' };
  const presetLabel = p => `${p.name}　${pct(p.lo)}${p.hi > p.lo ? '〜' + pct(p.hi) : ''}%（${p.type}）`;
  $('cPreset').innerHTML = opt('', '直接入れる（見積書の金利など）') +
    Object.entries(GROUPS).map(([g, t]) => `<optgroup label="${esc(t)}">${LC.PRESETS.filter(p => p.group === g).map(p => opt(p.id, presetLabel(p))).join('')}</optgroup>`).join('');
  const MONTHS = Array.from({ length: 12 }, (_, i) => opt(i + 1, `${i + 1}月`)).join('');
  ['cFirst', 'cBm1', 'cBm2'].forEach(id => { $(id).innerHTML = MONTHS; });
  $('cRc').innerHTML = '<span class="lab">変わる回（その回の利息から）</span><span class="lab">変わったあとの金利 [%]</span>' +
    [0, 1, 2].map(i => `<input type="text" id="cRcK${i}" inputmode="numeric" aria-label="金利が変わる回${i + 1}"><input type="text" id="cRcA${i}" inputmode="decimal" aria-label="変わったあとの金利${i + 1}">`).join('');

  const IN = { cPrice: 'price', cDown: 'down', cPreset: 'preset', cApr: 'apr', cN: 'n', cFirst: 'first', cBalloon: 'balloon', cBamt: 'bamt', cBshare: 'bshare', cBm1: 'bm1', cBm2: 'bm2', cUnit: 'unit', cPpk: 'ppk', cPpx: 'ppx', cTarget: 'target' };
  const findPreset = id => LC.PRESETS.find(p => p.id === id) || null;
  function fillInputs() {
    Object.entries(IN).forEach(([id, k]) => { $(id).value = st.c[k] ?? ''; });
    st.c.rc.forEach((r, i) => { $(`cRcK${i}`).value = r.k; $(`cRcA${i}`).value = r.apr; });
    document.querySelectorAll('[data-b]').forEach(el => { const b = el.dataset.b; el.hidden = b === 'any' ? st.c.bmode === 'none' : st.c.bmode !== b; });
    document.querySelectorAll('[data-dir]').forEach(el => { el.hidden = el.dataset.dir !== st.c.dir; });
    if (String(st.c.balloon).trim() || st.c.bmode !== 'none') $('oBal').open = true;
    if (st.c.ppx || st.c.ppk) $('cPpBox').open = true;
    if (st.c.rc.some(r => r.k || r.apr)) $('cRcBox').open = true;
  }
  Object.entries(IN).forEach(([id, k]) => $(id).addEventListener($(id).tagName === 'SELECT' ? 'change' : 'input', () => {
    st.c[k] = $(id).value;
    if (k === 'preset') {
      const p = findPreset(st.c.preset);
      if (p) { st.c.apr = String(+(p.lo * 100).toFixed(4)); if (p.rule) st.c.rule = p.rule; }
      fillInputs();
    }
    if (k === 'apr') { const p = findPreset(st.c.preset); if (p && !(num(st.c.apr) / 100 >= p.lo - 1e-9 && num(st.c.apr) / 100 <= p.hi + 1e-9)) { st.c.preset = ''; $('cPreset').value = ''; } }
    save(); render();
  }));
  ['cPrice', 'cDown', 'cBalloon', 'cBamt', 'cBshare', 'cPpx', 'cTarget'].forEach(id => $(id).addEventListener('blur', () => {
    const v = num($(id).value);
    if (Number.isFinite(v) && v >= 0) { const t = Math.round(v).toLocaleString('ja-JP'); $(id).value = t; st.c[IN[id]] = t; save(); }
  }));
  [0, 1, 2].forEach(i => {
    $(`cRcK${i}`).addEventListener('input', e => { st.c.rc[i].k = e.target.value; save(); render(); });
    $(`cRcA${i}`).addEventListener('input', e => { st.c.rc[i].apr = e.target.value; save(); render(); });
  });
  $('cReset').addEventListener('click', () => { st.c = DEF(); fillInputs(); save(); render(); });
  $('cEx').addEventListener('click', () => {
    st.c = Object.assign(DEF(), { price: '3,190,000', down: '617,519', preset: 'mazda', apr: '5.4', n: '37', first: '2', balloon: '1,740,000', bmode: 'amount', bamt: '100,000', binc: 'total', bm1: '7', bm2: '12', unit: '100', adj: 'last' });
    fillInputs(); save(); render(); toast('マツダの公表の支払例（CX-30・3年）と同じ条件を入れました');
  });

  function segs(id, get, set) {
    document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener('click', () => { set(b.dataset.v); fillInputs(); save(); render(); }));
    return () => document.querySelectorAll(`#${id} button`).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === get())));
  }
  const tabBtns = document.querySelectorAll('nav.tabs button');
  tabBtns.forEach(b => b.addEventListener('click', () => { st.mode = b.dataset.tab; save(); render(); window.scrollTo(0, 0); }));
  const segUpd = [
    () => tabBtns.forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === st.mode))),
    segs('cMethod', () => st.c.method, v => { st.c.method = v; }),
    segs('cBmode', () => st.c.bmode, v => { st.c.bmode = v; }),
    segs('cBinc', () => st.c.binc, v => { st.c.binc = v; }),
    segs('cAdj', () => st.c.adj, v => { st.c.adj = v; }),
    segs('cRule', () => st.c.rule, v => { st.c.rule = v; }),
    segs('cDir', () => st.c.dir, v => { st.c.dir = v; }),
    segs('cChart', () => st.chart, v => { st.chart = v; })
  ];

  function read() {
    const c = st.c, bad = new Set(), o = {};
    const rev = c.dir === 'rev';
    const price = num(c.price), down = String(c.down).trim() === '' ? 0 : num(c.down);
    if (rev) {
      o.target = num(c.target); if (!(o.target > 0)) bad.add('cTarget');
      if (!(down >= 0)) bad.add('cDown');
      o.P = NaN;
    } else {
      if (!(price > 0)) bad.add('cPrice');
      if (!(down >= 0) || down >= price) bad.add('cDown');
      o.P = Math.round(price - down);
    }
    o.apr = num(c.apr) / 100; if (!(o.apr >= 0 && o.apr < 0.3)) bad.add('cApr');
    o.n = num(c.n); if (!(Number.isInteger(o.n) && o.n >= 2 && o.n <= 180)) bad.add('cN');
    o.first = +c.first; o.method = c.method;
    o.balloon = String(c.balloon).trim() === '' ? 0 : num(c.balloon);
    if (!(o.balloon >= 0) || (!rev && o.P > 0 && o.balloon >= o.P) || (o.method === 'principal' && o.balloon > 0)) bad.add('cBalloon');
    o.bonus = { mode: c.method === 'principal' ? 'none' : c.bmode, months: [+c.bm1, +c.bm2], include: c.binc };
    if (c.bmode === 'amount') { o.bonus.amount = num(c.bamt); if (!(o.bonus.amount > 0)) bad.add('cBamt'); }
    if (c.bmode === 'share') { o.bonus.share = num(c.bshare); if (!(o.bonus.share > 0 && (rev || o.bonus.share < o.P - o.balloon))) bad.add('cBshare'); }
    if (c.bmode !== 'none' && c.bm1 === c.bm2) { bad.add('cBm1'); bad.add('cBm2'); }
    o.round = { unit: +c.unit, adjust: c.adj };
    const pk = num(c.ppk), px = num(c.ppx);
    o.pp = null;
    if (String(c.ppk).trim() !== '' || String(c.ppx).trim() !== '') {
      if (!(Number.isInteger(pk) && pk >= 1 && pk < o.n)) bad.add('cPpk');
      if (!(px > 0)) bad.add('cPpx');
      if (!bad.has('cPpk') && !bad.has('cPpx')) o.pp = { k: pk, amount: px };
    }
    o.rc = [];
    c.rc.forEach((r, i) => {
      if (String(r.k).trim() === '' && String(r.apr).trim() === '') return;
      const k = num(r.k), a = num(r.apr) / 100;
      if (!(Number.isInteger(k) && k >= 2 && k <= o.n)) bad.add(`cRcK${i}`);
      if (!(a >= 0 && a < 0.3)) bad.add(`cRcA${i}`);
      if (!bad.has(`cRcK${i}`) && !bad.has(`cRcA${i}`)) o.rc.push({ k, apr: a });
    });
    o.rc.sort((a, b) => a.k - b.k);
    o.rule = c.rule;
    [...Object.keys(IN), 'cRcK0', 'cRcK1', 'cRcK2', 'cRcA0', 'cRcA1', 'cRcA2'].forEach(id => $(id).classList.toggle('bad', bad.has(id)));
    return { o, bad, down: down >= 0 ? down : 0, rev };
  }
  const baseOf = o => ({ P: o.P, apr: o.apr, n: o.n, first: o.first, method: o.method, balloon: o.balloon, bonus: o.bonus, round: o.round });

  const svgOpen = (W, H, label) => `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}" font-family="${esc(css('--f-ui'))}">`;
  function niceTicks(lo, hi, nt = 5) {
    const span = hi - lo || 1, raw = span / nt, p = 10 ** Math.floor(Math.log10(raw));
    const m = [1, 2, 2.5, 5, 10].find(v => v * p >= raw) * p;
    const t = []; for (let v = Math.ceil(lo / m) * m; v <= hi + m * 1e-9; v += m) t.push(+v.toFixed(10));
    return { t, step: m };
  }
  const NUMF = () => esc(css('--f-num'));

  let R = null; const cCopy = [];
  function summaries(o) {
    const c = st.c;
    const bal = [String(c.balloon).trim() ? `残価${yen(num(c.balloon))}円` : '残価なし',
      c.bmode === 'none' ? 'ボーナスなし' : c.bmode === 'amount' ? `ボーナス${String(c.bamt).trim() ? yen(num(c.bamt)) + '円' : '（額を入れてください）'}` : `ボーナス返済分${String(c.bshare).trim() ? yen(num(c.bshare)) + '円' : '（額を入れてください）'}`];
    $('sBal').textContent = bal.join('・');
    $('sPay').textContent = `${c.method === 'principal' ? '元金均等' : '元利均等'}・初回${c.first}月・${(+c.unit).toLocaleString('ja-JP')}円単位で${c.adj === 'first' ? '初回' : '最後'}に調整`;
    $('sPp').textContent = o.pp ? `${o.pp.k}回目のあとに${yen(o.pp.amount)}円` : 'なし';
    $('sRc').textContent = o.rc.length ? `${o.rc.map(r => `${r.k}回目から${pct(r.apr)}%`).join('、')}（${c.rule === '5y125' ? '5年ルール' : 'その都度計算'}）` : 'なし';
  }

  function drawRevTable(o, down) {
    if (!o.target) { $('cRevTable').innerHTML = ''; return; }
    const base = Object.assign(baseOf(o), { P: 1 });
    const rows = [...new Set([24, 36, 48, 60, 72, 84, 96, 120, o.n])].sort((a, b) => a - b).map(n => {
      const mm = LC.maxPrincipal(Object.assign({}, base, { n }), o.target);
      if (mm.errors.length) return `<tr${n === o.n ? ' class="cur"' : ''}><th>${n}回</th><td>―</td><td>―</td><td>―</td></tr>`;
      const rr = LC.simulate(Object.assign({}, base, { n, P: mm.P }));
      return `<tr${n === o.n ? ' class="cur"' : ''}><th>${n}回</th><td>${yen(mm.P)}</td><td>${yen(mm.P + down)}</td><td>${yen(rr.totalInterest)}</td></tr>`;
    }).join('');
    $('cRevTable').innerHTML = `<details class="opt"><summary>回数を変えたときの上限</summary><div class="scroll"><table class="revn"><thead><tr><th>回数</th><th style="text-align:right">借りられる額</th><th style="text-align:right">頭金込み</th><th style="text-align:right">利息</th></tr></thead><tbody>${rows}</tbody></table></div></details>` +
      `<div class="row"><button class="btn" type="button" id="cRevUse">この額で「借入額 → 月々」に切り替える</button></div>`;
    $('cRevUse').addEventListener('click', () => {
      st.c.price = (o.P + down).toLocaleString('ja-JP'); st.c.dir = 'fwd'; fillInputs(); save(); render(); toast('「借入額 → 月々」に切り替え、支払う額に上限と頭金の合計を入れました');
    });
  }

  function renderCalc() {
    const { o, bad, down, rev } = read();
    summaries(o);
    const p = findPreset(st.c.preset);
    $('cPresetNote').innerHTML = p ? `${esc(p.src)}（<a href="${esc(p.url)}" target="_blank" rel="noopener">出典</a>・${esc(LC.RATES_CHECKED)}確認）${p.hi > p.lo ? `。${pct(p.lo)}〜${pct(p.hi)}%の下限を入れています` : ''}` : '見積書の金利（実質年率）を入れるか、例から選んでください。';
    $('cBnote').textContent = st.c.bmode === 'amount' ? (st.c.binc === 'add' ? 'ディーラーのローンの形です。ボーナス月は「月額＋この額」を払い、残りを月額で割ります。' : 'ボーナス月は月額の代わりにこの額だけ払います（マツダの支払例の形）。') :
      st.c.bmode === 'share' ? '銀行の形です。借入額のうちこの額を、年2回のボーナス月だけで返します（ふつう借入額の50%まで）。' : '';
    $('cRuleNote').textContent = st.c.rule === '5y125' ? '金利が変わっても60回（5年）は返済額が変わらず、利息と元金の内訳だけが変わります。61回目に出し直し、その後は金利が変わるたびに出し直します。増えるときは前の1.25倍までです。払いきれない利息は最終回にまとめて払います（三菱UFJ銀行の目的別ローンなど）。' : '金利が変わった回から、残りの元金を残りの回数で返す額に出し直します。';
    cCopy.length = 0; R = null;
    const msgs = [];
    const clear = () => { ['cSum', 'cKpi', 'cRevTable', 'cFig', 'cCmp', 'cLegend', 'cFigNote'].forEach(id => { $(id).innerHTML = ''; }); $('cCmpBox').hidden = true; };
    if (bad.size) {
      msgs.push(['err', '赤い欄の値を確かめてください。']);
      if (bad.has('cDown')) msgs.push(['err', '頭金は支払う額より小さくしてください。']);
      if (bad.has('cTarget')) msgs.push(['err', '払える月々の額は0より大きい値を入れてください。']);
      if (bad.has('cN')) msgs.push(['err', '支払回数は2〜180回の整数で入れてください。']);
      if (bad.has('cBalloon')) msgs.push(['err', o.method === 'principal' ? '元金均等では残価（据置）は使えません。' : '残価は借入額より小さくしてください。']);
      if (bad.has('cBshare')) msgs.push(['err', 'ボーナスで返す分は、借入額から残価を引いた額より小さくしてください。']);
      if (bad.has('cPpk')) msgs.push(['err', '繰上げ返済の回は1〜最終回の前で入れてください。']);
      if ([0, 1, 2].some(i => bad.has(`cRcK${i}`))) msgs.push(['err', '金利が変わる回は2〜最終回で入れてください。']);
      showMsgs(msgs); clear(); return;
    }
    if (rev) {
      const m = LC.maxPrincipal(Object.assign(baseOf(o), { P: 1 }), o.target);
      if (m.errors.length) { msgs.push(['err', m.errors[0]]); showMsgs(msgs); clear(); return; }
      o.P = m.P;
      if (o.bonus.mode === 'share' && !(o.bonus.share < o.P - o.balloon)) { msgs.push(['err', 'ボーナスで返す分が、借りられる額から残価を引いた額以上になります。ボーナス返済分を減らしてください。']); showMsgs(msgs); clear(); return; }
    }
    const base = LC.simulate(baseOf(o));
    if (base.errors.length) { base.errors.forEach(e => msgs.push(['err', e])); showMsgs(msgs); clear(); return; }
    const V = { base };
    if (o.rc.length) V.rate = LC.simulate(Object.assign(baseOf(o), { rateChanges: o.rc, rule: o.rule }));
    let ppErr = '';
    if (o.pp) {
      const rcx = o.rc.length ? { rateChanges: o.rc, rule: o.rule } : {};
      const sh = LC.simulate(Object.assign(baseOf(o), rcx, { prepay: Object.assign({ mode: 'shorten' }, o.pp) }));
      const rd = LC.simulate(Object.assign(baseOf(o), rcx, { prepay: Object.assign({ mode: 'reduce' }, o.pp) }));
      if (sh.errors.length) ppErr = sh.errors[0]; else { V.short = sh; V.reduce = rd; }
    }
    R = { o, V, down };

    if (o.balloon > 0) msgs.push(['info', '残価にも最後まで利息がかかります。車を返すときは走行距離や傷の条件を満たさないと追加の支払が出ます。']);
    if (p && !p.official) msgs.push(['warn', `選んだ金利の例は${p.group === 'range' ? '相場の目安' : '販売店の掲載や比較記事'}の値で、会社の公式の値ではありません。見積書の金利で計算し直してください。`]);
    if (p && /変動/.test(p.type) && !o.rc.length) msgs.push(['info', '変動金利です。「条件を足す」の「金利の変化」で、金利が上がったときを試せます。']);
    if (o.n > 120) msgs.push(['info', '自動車ローンの期間は多くが10年（120回）以内です。']);
    if (ppErr) msgs.push(['warn', ppErr]);
    if (V.rate && V.rate.unpaidEnd > 0) msgs.push(['warn', `金利が上がって利息が返済額を超え、払いきれない利息（未払利息）が最大${yen(V.rate.unpaidEnd)}円たまります。最終回にまとめて払うことになります。`]);
    if (V.rate && V.rate.capped) msgs.push(['warn', '61回目以降の返済額が125%ルールの上限で止まっています。残りの元金と利息は最終回にまとめて払います。']);
    if (o.bonus.mode === 'share' && o.bonus.share > (o.P - o.balloon) * 0.5) msgs.push(['info', 'ボーナスで返す分が借入額の50%を超えています。多くの銀行は50%までです。']);
    showMsgs(msgs);

    drawKpi(base, o, down, rev);
    drawSummary(base, o, rev, down);
    if (rev) drawRevTable(o, down); else $('cRevTable').innerHTML = '';
    if (st.chart === 'bars') drawBars(base); else drawBalance(V, o);
    drawCompare(V, o, ppErr);
  }

  function showMsgs(list) {
    $('cMsgs').innerHTML = list.map(([k, t]) => `<div class="msg ${k}">${k === 'err' ? '× ' : k === 'warn' ? '! ' : ''}${esc(t)}</div>`).join('');
  }

  function kpiItems(r, o, down, rev) {
    const princ = o.method === 'principal';
    const bonusPay = r.rows.find(x => x.bonus);
    const items = [];
    if (rev) {
      items.push(['main', '借りられる額の上限', `${yen(o.P)}<small> 円</small>`, `月々${yen(o.target)}円以下・${pct(o.apr)}%・${o.n}回`]);
      items.push(['', '頭金を足した支払う額', `${yen(o.P + down)}<small> 円</small>`, `車両・諸費用の上限（頭金${yen(down)}円）`]);
    }
    if (princ) items.push(['main', '初回の支払額', `${yen(r.firstPay)}<small> 円</small>`, `元金${yen(r.A)}円＋利息。回を追うごとに減ります`]);
    else items.push([rev ? '' : 'main', '月々の支払額', `${yen(r.A)}<small> 円</small>`, `丸める前${fmt(r.rawA, 1)}円`]);
    if (!princ && r.adjK != null && r.adjK !== r.count) items.push(['', `${r.adjK === 1 ? '初回' : `${r.adjK}回目`}（端数の調整）`, `${yen(r.adjPay)}<small> 円</small>`, (d => `月額との差${d >= 0 ? '+' : '−'}${yen(Math.abs(d))}円`)(r.adjPay - r.A - (bonusPay && bonusPay.k === r.adjK ? bonusPay.pay - r.A : 0))]);
    if (bonusPay) items.push(['', 'ボーナス月の支払額', `${yen(bonusPay.pay)}<small> 円</small>`, `${o.bonus.months.map(m => m + '月').join('・')}、${r.rows.filter(x => x.bonus).length}回`]);
    items.push(['', o.balloon > 0 ? '最終回（残価）' : '最終回', `${yen(r.finalPay)}<small> 円</small>`, `${r.count}回目・${r.rows[r.count - 1].month}月`]);
    let alt = `借入額の${fmt(r.totalInterest / o.P * 100, 1)}%`;
    if (!princ && !(o.balloon > 0) && o.bonus.mode === 'none') {
      const pr = LC.simulate({ P: o.P, apr: o.apr, n: o.n, first: o.first, round: o.round, method: 'principal' });
      if (!pr.errors.length) alt += `。元金均等なら${yen(r.totalInterest - pr.totalInterest)}円少ない`;
    }
    items.push(['', '利息の合計', `${yen(r.totalInterest)}<small> 円</small>`, alt]);
    if (!rev) items.push(['', 'ローンの支払総額', `${yen(r.totalPay)}<small> 円</small>`, down > 0 ? `頭金を足すと${yen(r.totalPay + down)}円` : '借入額＋利息']);
    return items;
  }
  function drawKpi(r, o, down, rev) {
    $('cTitle').textContent = rev ? `借りられる額（月々${yen(o.target)}円まで）` : `返済額（借入${yen(o.P)}円・${pct(o.apr)}%・${o.n}回）`;
    $('cKpi').innerHTML = kpiItems(r, o, down, rev).map(([cls, lab, val, sub]) => `<div class="${cls}"><span>${esc(lab)}</span><b>${val}</b><small>${esc(sub)}</small></div>`).join('');
    countUp($('cKpi').querySelector('.main'));
  }
  // [A案] 月々の支払額（.main）の数字を、前の値から新しい値へ数え上げる（約420ms・ease-out）。動きを減らす設定では止める
  let cuPrev = null, cuRaf = 0;
  function countUp(box) {
    cancelAnimationFrame(cuRaf);
    const node = box && box.querySelector('b').firstChild;
    if (!node) { cuPrev = null; return; }
    const lab = box.querySelector('span').textContent, to = num(node.textContent);
    const from = cuPrev && cuPrev.lab === lab ? cuPrev.v : null;
    cuPrev = { lab, v: to };
    if (from == null || from === to || !Number.isFinite(to) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now(), D = 420;
    const step = t => { const p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 3); node.textContent = yen(from + (to - from) * e); if (p < 1) cuRaf = requestAnimationFrame(step); };
    node.textContent = yen(from); cuRaf = requestAnimationFrame(step);
  }
  function drawSummary(r, o, rev, down) {
    const princ = o.method === 'principal';
    $('cSum').innerHTML = rev ? `<span class="lab">借りられる額の上限</span><b>${esc(yen(o.P))}<small> 円</small></b><span class="sub">頭金を足すと${esc(yen(o.P + down))}円・利息の合計${esc(yen(r.totalInterest))}円</span><a href="#cKpi" class="more">詳しい結果へ</a>` :
      `<span class="lab">${princ ? '初回の支払額' : '月々の支払額'}</span><b>${esc(yen(princ ? r.firstPay : r.A))}<small> 円</small></b>` +
      `<span class="sub">利息の合計${esc(yen(r.totalInterest))}円・支払総額${esc(yen(r.totalPay))}円${o.balloon > 0 ? `・最終回${esc(yen(r.finalPay))}円` : ''}</span><a href="#cKpi" class="more">詳しい結果へ</a>`;
    $('cSum').querySelector('.more').addEventListener('click', e => { e.preventDefault(); const y = $('cKpi').getBoundingClientRect().top + scrollY - document.querySelector('header.top').offsetHeight - 60; window.scrollTo({ top: y, behavior: 'smooth' }); });
  }

  const SERIES = [['base', '契約どおり', '--s1'], ['rate', '金利の変化あり', '--s2'], ['short', '繰上げ（期間短縮）', '--s3'], ['reduce', '繰上げ（返済額軽減）', '--s4']];
  let revealT0 = null;
  function drawBalance(V, o) {
    const el = $('cFig'), narrow = el.clientWidth && el.clientWidth < 480;
    const W = narrow ? 420 : 600, H = narrow ? 270 : 290, L = 52, Rm = 14, T = 26, Bm = 34;
    const xt = niceTicks(0, o.n, narrow ? 4 : 6), yt0 = niceTicks(0, o.P / 1e4, 5);
    const ymax = yt0.t[yt0.t.length - 1] < o.P / 1e4 ? yt0.t[yt0.t.length - 1] + yt0.step : yt0.t[yt0.t.length - 1];
    const X = k => L + k / o.n * (W - L - Rm), Y = v => T + (ymax - v / 1e4) / ymax * (H - T - Bm);
    const ink2 = css('--ink2'), gr = css('--grid'), nf = NUMF();
    let s = svgOpen(W, H, '借入残高の推移の図');
    s += `<rect x="${L}" y="${T}" width="${W - L - Rm}" height="${H - T - Bm}" fill="${css('--surface')}" stroke="${css('--line')}"/>`;
    niceTicks(0, ymax, 5).t.forEach(v => { const y = T + (ymax - v) / ymax * (H - T - Bm); s += `<line x1="${L}" x2="${W - Rm}" y1="${y}" y2="${y}" stroke="${gr}"/><text x="${L - 6}" y="${y + 4}" font-size="11" fill="${ink2}" text-anchor="end" font-family="${nf}">${esc(fmt(v, 0))}</text>`; });
    xt.t.forEach(v => { const x = X(v); s += `<line x1="${x}" x2="${x}" y1="${T}" y2="${H - Bm}" stroke="${gr}" stroke-opacity=".7"/><text x="${x}" y="${H - Bm + 15}" font-size="11" fill="${ink2}" text-anchor="middle" font-family="${nf}">${v}</text>`; });
    s += `<text x="${L - 6}" y="11" font-size="10.5" fill="${ink2}" text-anchor="end">万円</text>`;
    s += `<text x="${W - Rm}" y="${H - 4}" font-size="11" fill="${ink2}" text-anchor="end">支払回</text>`;
    // [A案] 残高の線を左から引く（初回の表示だけ。途中で描き直しても続きから動く）
    if (revealT0 == null) revealT0 = performance.now();
    const rvT = performance.now() - revealT0, rv = rvT < 1400 ? ` class="reveal" style="animation-delay:-${Math.round(rvT)}ms"` : '';
    s += `<defs><clipPath id="cFigClip"><rect x="${L - 2}" y="0" width="${W - L + 2}" height="${H}"${rv}/></clipPath></defs><g clip-path="url(#cFigClip)">`;
    const used = [];
    SERIES.forEach(([key, name, c], i) => {
      const r = V[key]; if (!r) return;
      used.push([name, c]);
      const pts = [[0, o.P], ...r.rows.map(x => [x.k, x.balance])];
      s += `<polyline fill="none" stroke="${css(c)}" stroke-width="${i ? 2 : 2.6}" ${i === 1 ? 'stroke-dasharray="6 3"' : ''} points="${pts.map(([k, b]) => `${X(k).toFixed(1)},${Y(b).toFixed(1)}`).join(' ')}"/>`;
    });
    s += '</g>';
    if (o.balloon > 0) { const y = Y(o.balloon); s += `<line x1="${L}" x2="${W - Rm}" y1="${y}" y2="${y}" stroke="${css('--muted')}" stroke-dasharray="3 3"/><text x="${L + 6}" y="${y - 4}" font-size="10.5" fill="${css('--muted')}">残価${esc(fmt(o.balloon / 1e4, 1))}万円</text>`; }
    el.innerHTML = s + '</svg>';
    $('cFigTitle').textContent = '借入残高の推移';
    $('cLegend').innerHTML = used.length > 1 ? used.map(([n, c]) => `<span class="line" style="--c:var(${c})">${esc(n)}</span>`).join('') : '';
    $('cFigNote').textContent = o.balloon > 0 ? '残価の分は最後まで残高が下がらず、利息がかかり続けます。' : V.short ? '期間短縮は早く0になり、返済額軽減は同じ回に0になります。' : '';
  }

  function drawBars(r) {
    $('cFigTitle').textContent = '毎回の支払の内訳';
    $('cLegend').innerHTML = '<span style="--c:var(--s1)">元金</span><span style="--c:var(--s2)">利息</span>';
    $('cFigNote').textContent = '返済の初めほど利息の割合が大きくなります。高い棒はボーナス月と残価です。';
    const el = $('cFig'), narrow = el.clientWidth && el.clientWidth < 480;
    const W = narrow ? 420 : 600, H = narrow ? 210 : 230, L = 52, Rm = 14, T = 24, Bm = 30;
    const rows = r.rows, n = rows.length;
    const capV = Math.max(...rows.filter((x, i) => !(r.balloon > 0 && i === n - 1)).map(x => x.pay));
    const yt0 = niceTicks(0, capV, 4), ymax = yt0.t[yt0.t.length - 1] < capV ? yt0.t[yt0.t.length - 1] + yt0.step : yt0.t[yt0.t.length - 1];
    const bw = (W - L - Rm) / n, Y = v => T + (ymax - Math.min(v, ymax)) / ymax * (H - T - Bm);
    const ink2 = css('--ink2'), gr = css('--grid'), nf = NUMF();
    let s = svgOpen(W, H, '毎回の支払の内訳の図');
    s += `<rect x="${L}" y="${T}" width="${W - L - Rm}" height="${H - T - Bm}" fill="${css('--surface')}" stroke="${css('--line')}"/>`;
    niceTicks(0, ymax, 4).t.forEach(v => { const y = Y(v); s += `<line x1="${L}" x2="${W - Rm}" y1="${y}" y2="${y}" stroke="${gr}"/><text x="${L - 6}" y="${y + 4}" font-size="11" fill="${ink2}" text-anchor="end" font-family="${nf}">${esc(fmt(v / 1e4, (yt0.step / 1e4) % 1 ? 1 : 0))}</text>`; });
    s += `<text x="${L - 6}" y="10" font-size="10.5" fill="${ink2}" text-anchor="end">万円</text>`;
    const s1 = css('--s1'), s2 = css('--s2'), gap = bw > 4 ? 1 : 0;
    rows.forEach((x, i) => {
      const x0 = L + i * bw, yP = Y(x.principal + x.interest), yI = Y(x.interest);
      s += `<rect x="${x0.toFixed(2)}" y="${yI.toFixed(2)}" width="${Math.max(0.6, bw - gap).toFixed(2)}" height="${(H - Bm - yI).toFixed(2)}" fill="${s2}"/>`;
      s += `<rect x="${x0.toFixed(2)}" y="${yP.toFixed(2)}" width="${Math.max(0.6, bw - gap).toFixed(2)}" height="${Math.max(0, yI - yP).toFixed(2)}" fill="${s1}"/>`;
      if (x.pay > ymax) s += `<text x="${(x0 + bw / 2).toFixed(1)}" y="${T - 6}" font-size="10" fill="${ink2}" text-anchor="end" font-family="${nf}">↑ ${esc(fmt(x.pay / 1e4, 1))}万円</text>`;
    });
    niceTicks(1, n, narrow ? 4 : 6).t.filter(v => v >= 1).forEach(v => { s += `<text x="${(L + (v - 0.5) * bw).toFixed(1)}" y="${H - Bm + 15}" font-size="11" fill="${ink2}" text-anchor="middle" font-family="${nf}">${v}</text>`; });
    s += `<text x="${W - Rm}" y="${H - 3}" font-size="11" fill="${ink2}" text-anchor="end">支払回</text>`;
    el.innerHTML = s + '</svg>';
  }

  function drawCompare(V, o, ppErr) {
    const head = ['', '回数', '月々', '最終回', '利息の合計', '差'];
    const sec = [], copy = [];
    const row = (label, note, r, monthly, ref, cls = '') => {
      const d = ref == null ? '' : `${r.totalInterest - ref >= 0 ? '+' : '−'}${yen(Math.abs(r.totalInterest - ref))}`;
      copy.push([label, r.count, Math.round(monthly), Math.round(r.finalPay), Math.round(r.totalInterest), ref == null ? '' : Math.round(r.totalInterest - ref)]);
      return `<tr class="${cls}"><th>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</th><td>${r.count}</td><td>${yen(monthly)}</td><td>${yen(r.finalPay)}</td><td>${yen(r.totalInterest)}</td><td class="${ref != null && r.totalInterest > ref ? 'ng' : ''}">${d}</td></tr>`;
    };
    const grp = t => { copy.push([t]); return `<tr><th colspan="6" style="padding-top:10px;color:var(--ink);font-weight:700">${esc(t)}</th></tr>`; };
    const b = V.base;
    if (o.balloon > 0) {
      const nb = LC.simulate(Object.assign(baseOf(o), { balloon: 0 }));
      sec.push(grp('残価（据置）'));
      sec.push(row('残価なし', '同じ金利・回数で全額を分割', nb, nb.A, null));
      sec.push(row(`残価${yen(o.balloon)}円`, '今の入力', b, b.A, nb.totalInterest));
    }
    if (V.short) {
      const ref = V.rate || b;
      sec.push(grp(`繰上げ返済（${o.pp.k}回目のあとに${yen(o.pp.amount)}円）`));
      sec.push(row('繰上げなし', V.rate ? '金利の変化ありの計算' : '契約どおり', ref, ref.A, null));
      sec.push(row('期間短縮', `月額はそのまま。${ref.count - V.short.count}回早く終わる`, V.short, V.short.A, ref.totalInterest, 'best'));
      const after = V.reduce.rows.find(x => x.k > o.pp.k && !x.bonus) || V.reduce.rows[V.reduce.count - 1];
      sec.push(row('返済額軽減', '回数はそのまま。月々は繰上げのあとの額', V.reduce, after.pay, ref.totalInterest));
    }
    if (V.rate) {
      sec.push(grp(`金利の変化（${o.rc.map(r => `${r.k}回目から${pct(r.apr)}%`).join('、')}・${o.rule === '5y125' ? '5年ルール' : 'その都度計算'}）`));
      sec.push(row('契約どおり', `${pct(o.apr)}%のまま`, b, b.A, null));
      const mx = Math.max(...V.rate.rows.filter(x => !x.bonus && x.k < V.rate.count).map(x => x.pay));
      sec.push(row('金利の変化あり', `月々は変化のあとの最大の額${V.rate.unpaidEnd > 0 ? '。未払利息あり' : ''}`, V.rate, mx, b.totalInterest));
    }
    if (ppErr) sec.push(`<tr><td colspan="6" style="text-align:left;font-family:var(--f-ui);color:var(--warn)">! ${esc(ppErr)}</td></tr>`);
    $('cCmpBox').hidden = !sec.length;
    $('cCmp').innerHTML = `<table class="sch"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${sec.join('')}</tbody></table>` +
      '<p class="hint">金額は円。「差」は各まとまりの最初の行と比べた利息の差です。</p>';
    cCopy.push(['項目', '値']);
    cCopy.push(['借入額', o.P], ['金利（実質年率）%', +(o.apr * 100).toFixed(4)], ['支払回数', o.n], ['初回の支払月', o.first]);
    kpiItems(b, o, R.down).forEach(([, lab, val]) => cCopy.push([lab, val.replace(/<[^>]+>/g, '').replace(/[,\s円]/g, '')]));
    cCopy.push([]); cCopy.push(head.map(h => h || '比べるもの')); copy.forEach(c => cCopy.push(c));
  }

  const rCopy = [];
  function renderRates() {
    const { o, bad, rev } = read();
    rCopy.length = 0;
    $('rNote').innerHTML = `金利は${esc(LC.RATES_CHECKED)}に出典のページで確かめた値です。実際の金利は審査・借入日・申込方法・車種で変わります。最新の値は出典のページで確かめてください。行を押すと、その金利の下限で「計算」タブを開きます。`;
    if (bad.size) { $('rCond').textContent = ''; $('rTable').innerHTML = '<div class="msg err">× 「計算」タブの赤い欄の値を確かめてください。</div>'; return; }
    const cond = Object.assign(baseOf(o), {});
    const princ = o.method === 'principal';
    const opts = `${o.n}回${o.balloon > 0 ? `・残価${yen(o.balloon)}円` : ''}${o.bonus.mode !== 'none' ? '・ボーナス併用' : ''}・${princ ? '元金均等' : '元利均等'}`;
    $('rTitle').textContent = '金利の比較';
    let val, cols;
    if (rev) {
      $('rCond').textContent = `今の条件（月々${yen(o.target)}円まで・${opts}）で、各社の金利の下限と上限のときに借りられる額と利息の合計です。`;
      cols = ['借りられる額', '利息'];
      val = apr => { const m = LC.maxPrincipal(Object.assign({}, cond, { apr, P: 1 }), o.target); if (m.errors.length) return { a: NaN, i: NaN }; const r = LC.simulate(Object.assign({}, cond, { apr, P: m.P })); return { a: m.P, i: r.totalInterest }; };
    } else {
      $('rCond').textContent = `今の条件（借入${yen(o.P)}円・${opts}）で、各社の金利の下限と上限のときの月々の支払額と利息の合計です。`;
      cols = [princ ? '初回' : '月々', '利息'];
      val = apr => { const r = LC.simulate(Object.assign({}, cond, { apr })); return r.errors.length ? { a: NaN, i: NaN } : { a: princ ? r.firstPay : r.A, i: r.totalInterest }; };
    }
    const cur = val(o.apr);
    const head = ['', '金利%', `${cols[0]}（下限）`, `${cols[1]}（下限）`, `${cols[0]}（上限）`, `${cols[1]}（上限）`];
    rCopy.push(['会社・商品', '種類', '金利 下限%', '金利 上限%', ...head.slice(2), '出典', 'URL']);
    let body = `<tr class="cur"><th>今の入力<small>${esc(st.c.preset ? (findPreset(st.c.preset) || {}).name || '' : '直接入れた金利')}</small></th><td>${pct(o.apr)}</td><td>${yen(cur.a)}</td><td>${yen(cur.i)}</td><td>―</td><td>―</td></tr>`;
    Object.entries(GROUPS).forEach(([g, t]) => {
      body += `<tr class="grp"><th colspan="6">${esc(t)}</th></tr>`;
      LC.PRESETS.filter(p => p.group === g).forEach(p => {
        const lo = val(p.lo), hi = p.hi > p.lo ? val(p.hi) : null;
        body += `<tr data-id="${esc(p.id)}"${st.c.preset === p.id ? ' class="cur"' : ''}><th>${esc(p.name)}<span class="tag">${esc(p.type)}</span>${p.official ? '' : '<span class="tag sec">二次情報</span>'}<small>${esc(p.note)}。<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.src)}</a></small></th>` +
          `<td>${pct(p.lo)}${hi ? `〜${pct(p.hi)}` : ''}</td><td>${yen(lo.a)}</td><td>${yen(lo.i)}</td><td>${hi ? yen(hi.a) : '―'}</td><td>${hi ? yen(hi.i) : '―'}</td></tr>`;
        rCopy.push([p.name, p.type, +(p.lo * 100).toFixed(4), +(p.hi * 100).toFixed(4), Math.round(lo.a), Math.round(lo.i), hi ? Math.round(hi.a) : '', hi ? Math.round(hi.i) : '', p.src, p.url]);
      });
    });
    $('rTable').innerHTML = `<table class="pr"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
    $('rTable').querySelectorAll('tr[data-id]').forEach(tr => tr.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      const p = findPreset(tr.dataset.id);
      st.c.preset = p.id; st.c.apr = String(+(p.lo * 100).toFixed(4)); if (p.rule) st.c.rule = p.rule;
      st.mode = 'calc'; fillInputs(); save(); render(); window.scrollTo(0, 0);
    }));
  }

  const tCopy = [];
  function renderTable() {
    tCopy.length = 0;
    renderCalc();
    if (!R) { $('tKpi').innerHTML = ''; $('tTable').innerHTML = '<div class="msg err">× 「計算」タブの赤い欄の値を確かめてください。</div>'; return; }
    const avail = SERIES.filter(([k]) => R.V[k]);
    if (!R.V[st.view]) st.view = 'base';
    const r = R.V[st.view], name = SERIES.find(s => s[0] === st.view)[1];
    $('tTitle').innerHTML = `返済表　${avail.length > 1 ? `<span class="seg" id="tView" role="group" aria-label="表示する計算" style="vertical-align:middle">${avail.map(([k, n]) => `<button type="button" data-v="${k}" aria-pressed="${k === st.view}">${esc(n)}</button>`).join('')}</span>` : esc(name)}`;
    $('tTitle').querySelectorAll('#tView button').forEach(b => b.addEventListener('click', () => { st.view = b.dataset.v; save(); render(); }));
    $('tKpi').innerHTML = [['回数', `${r.count}<small> 回</small>`], ['支払総額', `${yen(r.totalPay)}<small> 円</small>`], ['利息の合計', `${yen(r.totalInterest)}<small> 円</small>`]].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
    const hasUnpaid = r.rows.some(x => x.unpaid > 0), hasPre = r.prepaid > 0, rateVar = r.rows.some(x => x.apr !== r.rows[0].apr);
    const head = ['回', '月', ...(rateVar ? ['金利%'] : []), '支払額', '元金', '利息', ...(hasPre ? ['繰上げ'] : []), ...(hasUnpaid ? ['未払利息'] : []), '残高'];
    tCopy.push(head);
    const body = r.rows.map(x => {
      const cells = [x.k, `${x.month}月`, ...(rateVar ? [pct(x.apr)] : []), yen(x.pay), yen(x.principal), yen(x.interest), ...(hasPre ? [x.prepay ? yen(x.prepay) : ''] : []), ...(hasUnpaid ? [x.unpaid ? yen(x.unpaid) : ''] : []), yen(x.balance)];
      tCopy.push([x.k, x.month, ...(rateVar ? [+(x.apr * 100).toFixed(4)] : []), Math.round(x.pay), Math.round(x.principal), Math.round(x.interest), ...(hasPre ? [Math.round(x.prepay)] : []), ...(hasUnpaid ? [Math.round(x.unpaid)] : []), Math.round(x.balance)]);
      const cls = [x.bonus ? 'bonus' : '', x.adj || x.k === r.count ? 'adj' : '', x.prepay ? 'pre' : ''].join(' ').trim();
      return `<tr${cls ? ` class="${cls}"` : ''}><th>${x.k}</th>${cells.slice(1).map(c => `<td>${esc(c)}</td>`).join('')}</tr>`;
    }).join('');
    $('tTable').innerHTML = `<table class="sch"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function render() {
    segUpd.forEach(f => f());
    if (!['calc', 'rates', 'table', 'explain'].includes(st.mode)) st.mode = 'calc';
    $('calcPanel').hidden = st.mode !== 'calc'; $('ratesPanel').hidden = st.mode !== 'rates'; $('tablePanel').hidden = st.mode !== 'table'; $('explainPanel').hidden = st.mode !== 'explain';
    if (st.mode === 'calc') renderCalc(); else if (st.mode === 'rates') renderRates(); else if (st.mode === 'table') renderTable();
  }

  function copyRows(rows) {
    if (!rows.length) { toast('先に正しい値を入れてください'); return; }
    const text = rows.map(r => r.join('\t')).join('\n');
    const done = () => toast('コピーしました。Excelに貼り付けられます');
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
      ta.remove(); toast(ok ? 'コピーしました。Excelに貼り付けられます' : 'コピーできませんでした。表を選んでコピーしてください');
    }
  }
  $('cCopy').addEventListener('click', () => copyRows(cCopy));
  $('rCopy').addEventListener('click', () => copyRows(rCopy));
  $('tCopy').addEventListener('click', () => copyRows(tCopy));

  const THEMES = ['auto', 'light', 'dark'], THEME_LABEL = { auto: '表示：自動', light: '表示：ライト', dark: '表示：ダーク' }, THEME_KEY = 'qc-workbench-theme';
  const readTheme = () => { try { const t = localStorage.getItem(THEME_KEY); return THEMES.includes(t) ? t : 'auto'; } catch (e) { return 'auto'; } };
  let theme = readTheme();
  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
    $('themeBtn').textContent = THEME_LABEL[t];
  }
  $('themeBtn').addEventListener('click', () => {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % 3];
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) { }
    applyTheme(theme);
  });
  window.addEventListener('storage', e => { if (e.key === THEME_KEY || e.key === null) { theme = readTheme(); applyTheme(theme); } });
  applyTheme(theme);
  new MutationObserver(() => render()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => render());
  let rz = 0; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(render, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => render());

  fillInputs(); render();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(reg => {
        reg.addEventListener('updatefound', () => {
          const w = reg.installing; if (!w) return;
          w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('新しい版を取り込みました。開き直すと反映されます'); });
        });
      }).catch(() => { });
    });
  }
})();
