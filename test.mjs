// Money logic check: node test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const [core, ui] = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
new Function(ui); // syntax only
const { parseAmount, sum, inPeriod, shift, byCat, sanitize, merge, toCSV, catchUp, monthly, tips, parseStart, rescale, balance, clean, restoreInto, fromMuse } = new Function(core + ';return{parseAmount,sum,inPeriod,shift,byCat,sanitize,merge,toCSV,catchUp,monthly,tips,parseStart,rescale,balance,clean,restoreInto,fromMuse}')();

for (const [text, cents] of [['12.5', 1250], ['$1,250.99', 125099], ['1,250', 125000], ['7,5', 750], ['.5', 50], ['0.1', 10], ['19.99', 1999], ['0', null], ['-5', null], ['abc', null], ['', null], ['1.234', null]])
  assert.equal(parseAmount(text), cents, text);

const txs = [
  { id: 'a', type: 'income', amount: 100000, category: 'salary', wallet: 'w', note: '', date: '2026-11-01', created: 1 },
  { id: 'b', type: 'expense', amount: 2550, category: 'food', wallet: 'w', note: '=1+1 "x"', date: '2026-11-03', created: 2 },
  { id: 'c', type: 'income', amount: 1000, category: 'gift', wallet: 'w', note: '', date: '2026-12-03', created: 3 },
];
assert.equal(sum(txs, 'income'), 101000);
assert.equal(sum(inPeriod(txs, '2026-11'), 'expense'), 2550);
assert.deepEqual(byCat(txs, 'income'), [['Job', 100000], ['Gift', 1000]]);
assert.deepEqual([shift('2026-12', 1), shift('2026-01', -1), shift('2026-03', -5)], ['2027-01', '2025-12', '2025-10']);
assert.deepEqual(sanitize(txs), txs);
assert.equal(sanitize([null, { id: 1, type: 'income', amount: 1.5, date: '2026-01-01' }, { id: 1, type: 'toString', amount: 1, date: '2026-01-01' }, { id: 1, type: 'income', amount: 1, date: '2026-13-45' }]).length, 0);
assert.deepEqual(sanitize('junk'), []);
const merged = merge([{ ...txs[0], amount: 5 }], txs);
assert.equal(merged.length, 3);
assert.equal(merged.find((t) => t.id === 'a').amount, 5);
assert.equal(toCSV(txs, [{ id: 'w', name: 'Cash' }]).split('\r\n')[2], `2026-11-03,expense,Food,"Cash","'=1+1 ""x""",-25.50`);
assert.deepEqual([shift('2026-12-31', 1), shift('2024-03-01', -1), shift('2026', -1)], ['2027-01-01', '2024-02-29', '2025']);
assert.deepEqual([rescale('2026-12', 10, '2026-12-27'), rescale('2026', 7, '2027-01-05'), rescale('2026-11-03', 4, '2026-12-27')], ['2026-12-27', '2026-01', '2026']);
assert.deepEqual(['', '0.00', '-80', '12.5', 'x'].map(parseStart), [0, 0, -8000, 1250, null]);
assert.equal(balance({ id: 'w', start: -500 }, txs), 97950);
const empty = clean({}), full = clean({ txs, wallets: [{ id: 'main', name: 'Cash', start: 0 }], debts: [{ id: 'd', name: 'Sam', amount: 5, dir: 'in' }, { id: 'x', name: 'Bad', amount: -1, dir: 'in' }] });
assert.equal(empty.wallets[0].name, 'Main');
assert.equal(full.debts.length, 1);
assert.ok(full.txs.every((t) => t.wallet === 'main'));
assert.equal(restoreInto(empty, full).wallets[0].name, 'Cash');
assert.equal(restoreInto(full, full).txs.length, 3);
const rent = [{ id: 'r', type: 'expense', amount: 100, category: 'bills', wallet: 'w', note: '', date: '2026-01-31', created: 1, repeat: 31 }];
const run = catchUp(rent, '2026-03-31');
assert.deepEqual(run.map((t) => [t.date, t.repeat]), [['2026-01-31', undefined], ['2026-02-28', undefined], ['2026-03-31', 31]]);
assert.equal(catchUp(run, '2026-04-29'), run);
assert.equal(merge(run, catchUp(rent, '2026-02-28')).length, 3);
assert.deepEqual(sanitize(run), run);
const bill = [{ id: 'c', name: 'Claude', amount: 3176, dir: 'pay', day: 18 }], purse = [{ id: 'w' }];
const first = monthly(bill, [], purse, '2026-12-28T19:00');
assert.deepEqual([first.txs.length, first.debts[0].done], [0, '2026-12']);
assert.equal(monthly(first.debts, [], purse, '2027-01-18T07:59'), null);
const paid = monthly(first.debts, [], purse, '2027-01-18T08:00');
assert.deepEqual(paid.txs.map((t) => [t.date, t.time, t.amount, t.note, t.wallet, t.type]), [['2027-01-18', '08:00', 3176, 'Claude', 'w', 'expense']]);
assert.equal(monthly(paid.debts, paid.txs, purse, '2027-01-30T09:00'), null);
assert.equal(monthly(paid.debts, [], purse, '2027-03-20T09:00').txs.length, 2);
assert.equal(monthly([{ ...bill[0], day: 31, done: '2027-01' }], [], purse, '2027-02-28T08:00').txs[0].date, '2027-02-28');
const cash = (c) => `${c / 100} CA$`;
const eat = (date, amount, category = 'food') => ({ type: 'expense', category, amount, date });
assert.deepEqual(tips([eat('2026-10-02', 1000), eat('2026-11-02', 9000), eat('2026-11-03', 500000, 'business')], '2026-12', cash),
  ['Food: 90 CA$ in November, 80 CA$ more than the month before. Time to ease up.']);
assert.deepEqual(tips(Array.from({ length: 8 }, () => eat('2026-11-02', 1000)), '2026-12', cash), ['Food: 8 times in November, 80 CA$. Half as often would save about 40 CA$.']);
assert.deepEqual(tips([eat('2026-11-02', 1000)], '2026-12', cash), []);
console.log('ok');
assert.deepEqual(byCat([{ type: 'expense', category: 'Car', amount: 5 }, { type: 'expense', category: '', amount: 1 }], 'expense'), [['Car', 5], ['Other', 1]]);
{
  const main = { id: 'main', name: 'Main', start: 0 }, td = { id: 'main', name: 'TD', start: 5 }, t = { id: 'x' };
  assert.deepEqual(restoreInto({ txs: [t], wallets: [main], debts: [] }, { txs: [], wallets: [td], debts: [] }).wallets, [td]);
}
// A category may be named anything, including an object's built-in names, commas or formulas.
const odd = (category) => ({ id: category, type: 'expense', amount: 100, category, wallet: 'w', note: '', date: '2026-01-01', created: 1 });
assert.deepEqual(byCat([odd('constructor'), odd('toString')], 'expense'), [['constructor', 100], ['toString', 100]]);
assert.ok(toCSV([odd('=1,2')], [{ id: 'w', name: 'Cash' }]).includes(`,"'=1,2",`));
console.log('ok, odd names');
{
  const state = { txs: [{ id: 'a', type: 'expense', amount: 500, category: 'food', wallet: 'main', note: '', date: '2026-12-01', created: 1 }], wallets: [{ id: 'main', name: 'TD', start: 1000 }], debts: [] };
  const op = (id, kind, action, target, data, isNew) => ({ id, kind, action, target, data, isNew });
  const run = (...ops) => fromMuse(state, ops, []).state;
  assert.equal(run(op(1, 'txs', 'put', 'a', { category: 'something fun', amount: 700 })).txs[0].category, 'fun');
  assert.equal(run(op(1, 'txs', 'put', 'n', { type: 'income', amount: 5, category: 'Boat', wallet: 'main', date: '2026-12-02' }, true)).txs[1].category, 'Boat');
  assert.equal(run(op(1, 'txs', 'put', 'gone', { amount: 9 })).txs.length, 1);
  assert.equal(run(op(1, 'txs', 'delete', 'a')).txs.length, 0);
  assert.equal(run(op(1, 'wallets', 'balance', 'main', 18922)).wallets[0].start, 19422);
  assert.equal(run(op(1, 'wallets', 'delete', 'main')).wallets[0].name, 'TD');
  assert.deepEqual(run(op(1, 'debts', 'put', 'd', { name: 'Sam', amount: 100, dir: 'in' }, true)).debts, [{ id: 'd', name: 'Sam', amount: 100, dir: 'in' }]);
  assert.equal(fromMuse(state, [op('seen', 'txs', 'delete', 'a')], ['seen']).state, state);
  assert.equal(fromMuse(state, undefined, []).count, 0);
}
console.log('ok, muse');
