const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');

const exports_ = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/amount.ts', 'utf8'), {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText, {exports: exports_});
const {amountFromText} = exports_;

test('amounts are read the way Italians and the English version write them', () => {
  const amounts = {'2,5': 2.5, '2.5': 2.5, '0,5': 0.5, '0,125': 0.125, '0.125': 0.125, ' 12 ': 12, '1000': 1000, '1000,5': 1000.5, '12,75': 12.75, '0': 0, '1234,567': 1234.567};
  for (const [typed, amount] of Object.entries(amounts)) assert.equal(amountFromText(typed), amount, typed);
});

test('text that is not one clear number is refused instead of guessed', () => {
  // "1.000" is a thousand in Italian and one in English: the stock must not depend on a guess.
  for (const typed of ['1.000', '1,000', '12.500', '999,999', '', ' ', '2,', ',5', '2,,5', '2,5,1', '1.000,50', '-3', '+3', 'dieci', '2 5', '1e3', '0x10', 'Infinity', 'NaN'])
    assert.equal(amountFromText(typed), null, typed);
});

// 23 Dec 2026: the materials check turned the text into a number at every key press.
// "2," became 2, the comma vanished, and "2,5" ended up as 25: ten times the cable.
test('a field never turns what is being typed into a decimal number', () => {
  const screens = (dir) => fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? screens(file) : entry.name.endsWith('.tsx') ? [file] : [];
  });
  for (const file of screens('src')) {
    const source = fs.readFileSync(file, 'utf8');
    assert.ok(!/Number\(\s*\w+\.replace\(\s*["'],["']/.test(source), `${file}: read typed amounts with amountFromText, and only when saving`);
  }
  const review = fs.readFileSync('src/components/MaterialReview.tsx', 'utf8');
  assert.match(review, /value=\{l\.quantity\}/);
  assert.match(review, /quantity: amountFromText\(line\.quantity\)/);
});

test('a refused quantity never leaves the earlier "stock updated" message on screen', () => {
  const save = fs.readFileSync('src/components/MaterialReview.tsx', 'utf8').replace(/\r\n/g, '\n').match(/async function save\(\)[\s\S]*?\n  \}\n/)[0];
  assert.ok(save.includes('setFeedback("")') && save.indexOf('setFeedback("")') < save.indexOf('amountFromText'), 'the old message goes before the new check');
});
