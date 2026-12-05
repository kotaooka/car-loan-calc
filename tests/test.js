'use strict';
const L = require('../js/loan.js');
let fail = 0, n = 0;
function ok(name, cond, info = '') { n++; if (!cond) { fail++; console.log(`✕ ${name} ${info}`); } }
function eq(name, got, want, tol = 0) { ok(name, Math.abs(got - want) <= tol, `: ${got} ≠ ${want}（許容 ±${tol}）`); }
const run = o => { const r = L.simulate(Object.assign({ first: 1, round: { unit: 1, adjust: 'last' } }, o)); if (r.errors.length) console.log('入力の誤り', r.errors); return r; };

{
  const a = run({ P: 10000000, apr: 0.03, n: 240 });
  eq('元利均等 毎月返済額', a.A, 55459);
  eq('元利均等 総返済額', a.totalPay, 13310255);
  const p = run({ P: 10000000, apr: 0.03, n: 240, method: 'principal' });
  eq('元金均等 初回', p.firstPay, 66666);
  eq('元金均等 10 年目の最後（120 回目）', p.rows[119].pay, 54270);
  eq('元金均等 総返済額', p.totalPay, 13012429, 1);
}
{
  eq('呉信金 20 万円・1 年 毎月返済額', run({ P: 200000, apr: 0.02, n: 12 }).A, 16847);
  const k5 = run({ P: 2000000, apr: 0.05, n: 60, bonus: { mode: 'share', share: 600000, months: [6, 12] } });
  eq('呉信金 借換え前 5.00% 毎月返済額', k5.A, 26419);
  const k2 = run({ P: 2000000, apr: 0.02, n: 60, bonus: { mode: 'share', share: 600000, months: [6, 12] } });
  eq('呉信金 借換え後 2.00% 毎月返済額', k2.A, 24538);
}

const DEALER = [
  ['マツダ CX-30 3 年', 2572481, 0.054, 37, 1740000, 2, [7, 12], 100000, 'total', 'last', 19900, 19883, 2936983, 0],
  ['マツダ CX-5 5 年', 3539725, 0.054, 61, 1850000, 2, [7, 12], 100000, 'total', 'last', 28900, 28866, 4294966, 0],
  ['マツダ CX-80 7 年', 4421200, 0.054, 85, 1304000, 2, [7, 12], 150000, 'total', 'last', 30900, 30892, 5566992, 0],
  ['ホンダ N-BOX 5 年', 1735470, 0.056, 60, 823910, 12, [7, 1], 60000, 'add', 'first', 11300, 16138, 2095448, 1],
  ['日産 ノート X', 1976000, 0.059, 60, 914000, 3, [7, 12], 52000, 'add', 'last', 16500, 22730, 2413730, 160],
  ['日産 ノート X Black Edition', 2061000, 0.059, 60, 953000, 3, [7, 12], 48000, 'add', 'last', 18300, 22404, 2516804, 160]
];
let maxDiff = 0, maxName = '';
for (const [name, P, apr, cnt, B, first, months, amount, include, adjust, wA, wAdj, wTot, tol] of DEALER) {
  const r = L.simulate({ P, apr, n: cnt, first, balloon: B, bonus: { mode: 'amount', amount, months, include }, round: { unit: 100, adjust } });
  if (r.errors.length) { ok(name, false, r.errors.join(' ')); continue; }
  eq(`${name} 月額`, r.A, wA);
  eq(`${name} 調整回の額`, r.adjPay, wAdj, tol);
  eq(`${name} 最終回（据置額）`, r.finalPay, B, 1);
  eq(`${name} 分割支払金合計`, r.totalPay, wTot, tol);
  ok(`${name} 回数`, r.count === cnt);
  const d = Math.abs(r.adjPay - wAdj) / wAdj;
  if (d > maxDiff) { maxDiff = d; maxName = `${name}（調整回 公表 ${wAdj} 円・計算 ${r.adjPay} 円）`; }
}

const ann = (P, r, m) => r === 0 ? P / m : P * r / (1 - Math.pow(1 + r, -m));
{
  const z = run({ P: 1200000, apr: 0, n: 60 });
  eq('0% 均等額', z.A, 20000); eq('0% 利息', z.totalInterest, 0); eq('0% 総額', z.totalPay, 1200000);
  const r = run({ P: 1000000, apr: 0.03, n: 36, round: { unit: 100, adjust: 'last' } });
  eq('100 円単位の月額', r.A, Math.floor(ann(1000000, 0.0025, 36) / 100) * 100);
  ok('最終回が月額以上', r.finalPay >= r.A);
  eq('元金の合計 = 借入額', r.rows.reduce((a, x) => a + x.principal, 0), 1000000, 0.5);
  const f = run({ P: 1000000, apr: 0.03, n: 36, round: { unit: 100, adjust: 'first' } });
  eq('初回で調整したときの最終回', f.finalPay, f.A, 1);
  ok('初回で調整したときの初回 > 月額', f.firstPay > f.A);
}
{
  const P = 2000000, B = 800000, r = 0.05 / 12, m = 48;
  const want = (P - B / Math.pow(1 + r, m)) * r / (1 - Math.pow(1 + r, -(m - 1)));
  const x = run({ P, apr: 0.05, n: m, balloon: B });
  eq('据置 均等額（丸め前）', x.rawA, want, 0.01);
  eq('据置 最終回', x.finalPay, B, 1);
}
{
  const base = { P: 3000000, apr: 0.02, n: 60 };
  const r = run(Object.assign({}, base, { rateChanges: [{ k: 13, apr: 0.035 }], rule: 'recalc' }));
  const bal12 = r.rows[11].balance;
  eq('再計算後の均等額', r.rows[12].pay, Math.floor(ann(bal12, 0.035 / 12, 48)), 1);
  ok('再計算で総額が増える', r.totalPay > run(base).totalPay);
  const f = run(Object.assign({}, base, { n: 84, rateChanges: [{ k: 13, apr: 0.035 }], rule: '5y125' }));
  ok('5 年ルール 60 回目まで同額', f.rows.slice(0, 59).every(x => x.pay === f.A));
  ok('5 年ルール 61 回目で増額', f.rows[60].pay > f.A);
  ok('5 年ルール 増額は 1.25 倍まで', f.rows[60].pay <= Math.floor(f.A * 1.25) + 1);
  const g = run(Object.assign({}, base, { n: 120, rateChanges: [{ k: 13, apr: 0.025 }, { k: 73, apr: 0.03 }], rule: '5y125' }));
  ok('5 年ルール 61 回目以降の金利の変化で出し直す', g.rows[72].pay > g.rows[71].pay);
  ok('5 年ルール 61〜72 回目は同額', g.rows.slice(60, 72).every(x => x.pay === g.rows[60].pay));
  const h = run({ P: 3000000, apr: 0.01, n: 120, rateChanges: [{ k: 2, apr: 0.15 }], rule: '5y125' });
  ok('5 年ルール 未払利息が出る', h.unpaidEnd > 0);
  eq('5 年ルール 元金と利息を返し切る', h.rows[h.rows.length - 1].balance, 0, 0.5);
}
{
  const base = { P: 3000000, apr: 0.03, n: 60 };
  const none = run(base);
  const sh = run(Object.assign({}, base, { prepay: { k: 12, amount: 500000, mode: 'shorten' } }));
  const rd = run(Object.assign({}, base, { prepay: { k: 12, amount: 500000, mode: 'reduce' } }));
  ok('期間短縮 回数が減る', sh.count < 60, sh.count);
  ok('期間短縮 月額は同じ', sh.rows[12].pay === none.A);
  eq('返済額軽減 回数は同じ', rd.count, 60);
  eq('返済額軽減 新しい月額', rd.rows[12].pay, Math.floor(ann(none.rows[11].balance - 500000, 0.0025, 48)), 1);
  ok('利息は 期間短縮 < 返済額軽減 < なし', sh.totalInterest < rd.totalInterest && rd.totalInterest < none.totalInterest);
  eq('元金の合計 = 借入額（期間短縮）', sh.rows.reduce((a, x) => a + x.principal, 0), 3000000, 0.5);
  const rc = { rateChanges: [{ k: 13, apr: 0.045 }], rule: 'recalc' };
  const sh2 = run(Object.assign({}, base, rc, { prepay: { k: 12, amount: 500000, mode: 'shorten' } }));
  const rd2 = run(Object.assign({}, base, rc, { prepay: { k: 12, amount: 500000, mode: 'reduce' } }));
  ok('金利変化＋期間短縮 回数が減る', sh2.count < 60, sh2.count);
  ok('金利変化＋期間短縮の利息 < 返済額軽減', sh2.totalInterest < rd2.totalInterest);
}
{
  const a = run({ P: 3000000, apr: 0.04, n: 84 }), p = run({ P: 3000000, apr: 0.04, n: 84, method: 'principal' });
  ok('元金均等の利息 < 元利均等の利息', p.totalInterest < a.totalInterest);
  eq('元金均等 初回 = 元金 + 1 か月分の利息', p.firstPay, Math.floor(3000000 / 84) + Math.floor(3000000 * 0.04 / 12));
}

ok('借入額 0', L.simulate({ P: 0, apr: 0.03, n: 60, first: 1 }).errors.length > 0);
ok('回数 1', L.simulate({ P: 1e6, apr: 0.03, n: 1, first: 1 }).errors.length > 0);
ok('金利 30%', L.simulate({ P: 1e6, apr: 0.3, n: 60, first: 1 }).errors.length > 0);
ok('据置額 ≧ 借入額', L.simulate({ P: 1e6, apr: 0.03, n: 60, first: 1, balloon: 1e6 }).errors.length > 0);
ok('ボーナス月が 1 つ', L.simulate({ P: 1e6, apr: 0.03, n: 60, first: 1, bonus: { mode: 'amount', amount: 1e4, months: [6] } }).errors.length > 0);
ok('元金均等に据置', L.simulate({ P: 1e6, apr: 0.03, n: 60, first: 1, method: 'principal', balloon: 1e5 }).errors.length > 0);
ok('据置に一部繰上げ', L.simulate({ P: 1e6, apr: 0.03, n: 60, first: 1, balloon: 1e5, prepay: { k: 10, amount: 1e5, mode: 'shorten' } }).errors.length > 0);

{
  const cases = [
    ['元利均等 3%・60 回・1 円単位', { apr: 0.03, n: 60 }, 44921],
    ['元利均等 0%', { apr: 0, n: 60 }, 20000],
    ['元金均等 4%・84 回（初回の額）', { apr: 0.04, n: 84, method: 'principal' }, 50000],
    ['マツダ CX-30 の条件・100 円単位', { apr: 0.054, n: 37, first: 2, balloon: 1740000, bonus: { mode: 'amount', amount: 100000, months: [7, 12], include: 'total' }, round: { unit: 100, adjust: 'last' } }, 19900],
    ['銀行のボーナス併用（60 万円）', { apr: 0.05, n: 60, bonus: { mode: 'share', share: 600000, months: [6, 12] } }, 26419]
  ];
  for (const [name, o, target] of cases) {
    const m = L.maxPrincipal(Object.assign({ first: 1, round: { unit: 1, adjust: 'last' } }, o), target);
    if (m.errors.length) { ok(name, false, m.errors.join(' ')); continue; }
    const pay = P => { const r = run(Object.assign({}, o, { P })); return o.method === 'principal' ? r.firstPay : r.A; };
    ok(`逆算 ${name} 月額が目標以下`, pay(m.P) <= target, `${pay(m.P)} > ${target}`);
    ok(`逆算 ${name} 1 円増やすと目標を超える`, pay(m.P + 1) > target, `${pay(m.P + 1)}`);
  }
  const af = (1 - Math.pow(1.0025, -60)) / 0.0025;
  eq('逆算 3%・60 回の上限（手計算）', L.maxPrincipal({ P: 1, apr: 0.03, n: 60, first: 1, round: { unit: 1, adjust: 'last' } }, 44921).P, Math.ceil(44922 * af) - 1, 1);
  eq('逆算 0% の上限', L.maxPrincipal({ P: 1, apr: 0, n: 60, first: 1, round: { unit: 1, adjust: 'last' } }, 20000).P, 20000 * 60 + 59, 0);
  const m100 = L.maxPrincipal({ P: 1, apr: 0.05, n: 60, first: 1, round: { unit: 100, adjust: 'last' } }, 30000);
  ok('逆算 100 円単位 月額と調整回', m100.monthly === 30000 && m100.adjPay > 30000, JSON.stringify(m100));
  ok('逆算 月額 0', L.maxPrincipal({ P: 1, apr: 0.03, n: 60, first: 1 }, 0).errors.length > 0);
  const big = { P: 1, apr: 0.05, n: 60, first: 1, round: { unit: 1, adjust: 'last' }, balloon: 1000000, bonus: { mode: 'amount', amount: 50000, months: [6, 12], include: 'total' } };
  const mb = L.maxPrincipal(big, 10);
  ok('逆算 ボーナスと残価が大きいときの月額', mb.errors.length === 0 && mb.monthly >= 0 && mb.monthly <= 10, JSON.stringify(mb));
  ok('月額がマイナスになる借入額', L.simulate(Object.assign({}, big, { P: 1000001 })).errors.length > 0);
}

for (const p of L.PRESETS) {
  ok(`プリセット ${p.name} の出典`, /^https:\/\//.test(p.url || ''));
  ok(`プリセット ${p.name} の値`, p.lo > 0 && p.hi >= p.lo && p.hi < 0.3);
}

console.log(`${n} 件中 ${n - fail} 件一致。支払例の調整回の最大の差：${(maxDiff * 100).toFixed(2)}% ${maxName}`);
process.exit(fail ? 1 : 0);
