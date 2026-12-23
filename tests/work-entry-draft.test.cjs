const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), http = require('node:http'), ts = require('typescript');
const {randomUUID} = require('node:crypto');
const {createClient} = require('@supabase/supabase-js');

const compile = (file) => ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText;
const load = (file, deps = {}) => {
  const exports = {};
  vm.runInNewContext(compile(file), {exports, require: (id) => deps[id] ?? require(id)});
  return exports;
};
const today = '2026-12-23';
const date = {...load('src/lib/date.ts'), businessDateISO: () => today};
const authErrors = load('src/lib/authErrors.ts');
const errors = load('src/lib/errorMessages.ts', {'./authErrors': authErrors});
const workEntries = (supabase) => load('src/lib/workEntries.ts', {
  'expo-crypto': {randomUUID}, './supabase': {supabase, demoMode: false}, './date': date, './errorMessages': errors,
});
const entries = workEntries(null);
const {compareWithSaved, draftToStore, isUntouched, readyToSave, restoreDraft} = load('src/lib/workEntryDraft.ts', {'./date': date, './workEntries': entries});

const written = (values) => ({...entries.newEntry(), description: 'Posa cavi', ...values});
// The same report as the database answers it.
const saved = (values) => ({...written({revision: 1}), worker_id: 'w1', start_time: '08:00:00', end_time: '17:00:00', rejection_note: null, ...values});
const store = (draft) => draftToStore(draft);

// 23 Dec 2026: opening the Report page stored that day's date, so a report filled in
// two days later went to the wrong day.
test('an empty form is never kept, so it always opens on today', () => {
  const empty = {...entries.newEntry(), work_date: '2026-12-21'};
  assert.equal(isUntouched(empty), true);
  assert.equal(store({entry: empty, unsaved: false}), null);
  // Older versions did keep it: that copy must not bring its day back.
  const old = restoreDraft(JSON.stringify(empty), today);
  assert.equal(old.entry.work_date, today);
  assert.notEqual(old.entry.id, empty.id);
  assert.equal(old.unsaved, false);
});

test('anything the worker filled in is kept with its own day', () => {
  for (const change of [{description: 'Posa cavi'}, {job_site_id: 's1'}, {work_kind: 'ferie', break_minutes: 0}, {end_time: '16:30'}, {break_minutes: 30}, {material_notes: '2 scatole'}]) {
    const entry = {...entries.newEntry(), work_date: '2026-12-21', ...change};
    const back = restoreDraft(store({entry, unsaved: true}), today);
    assert.equal(back.entry.id, entry.id, JSON.stringify(change));
    assert.equal(back.entry.work_date, '2026-12-21');
    assert.equal(back.unsaved, true);
  }
});

test('a report already sent leaves the form free the next day', () => {
  for (const status of ['submitted', 'approved']) {
    const sent = saved({status, work_date: '2026-12-22'});
    assert.notEqual(restoreDraft(store({entry: sent, unsaved: false}), today).entry.id, sent.id, status);
    const sentToday = saved({status, work_date: today});
    assert.equal(restoreDraft(store({entry: sentToday, unsaved: false}), today).entry.id, sentToday.id, status);
  }
  // One that was sent back still needs the worker, whatever its day.
  const back = saved({status: 'rejected', work_date: '2026-12-15'});
  assert.equal(restoreDraft(store({entry: back, unsaved: false}), today).entry.id, back.id);
});

test('damaged copies on the phone never stop the page', () => {
  for (const stored of [null, '', '{', 'null', '[]', '{}', '"text"', JSON.stringify({id: 'x'})])
    assert.equal(restoreDraft(stored, today).entry.work_date, today, String(stored));
  // An older version could store a break that was not a number (JSON turns NaN into null).
  assert.equal(restoreDraft(JSON.stringify(written({break_minutes: NaN})), today).entry.break_minutes, 60);
  assert.equal(restoreDraft(JSON.stringify(written({break_minutes: NaN, work_kind: 'ferie'})), today).entry.break_minutes, 0);
});

// 23 Dec 2026: after a report was sent or deleted elsewhere, the page kept showing the old
// one and refused every save.
test('a report sent from another phone leaves the form, unless something was not saved', () => {
  const local = saved({work_date: '2026-12-22'});
  const sent = {...local, status: 'submitted', revision: 2};
  const next = compareWithSaved({entry: local, unsaved: false}, false, sent, today);
  assert.notEqual(next.entry.id, local.id);
  assert.equal(next.entry.work_date, today);
  assert.equal(next.problem, undefined);
  // Sent today: show it as sent.
  const sentToday = {...sent, work_date: today};
  assert.equal(compareWithSaved({entry: {...local, work_date: today}, unsaved: false}, false, sentToday, today).entry, sentToday);
  // Text or photos that did not go with it are never thrown away silently.
  const edited = {...local, description: 'Posa cavi e quadro'};
  const kept = compareWithSaved({entry: edited, unsaved: true}, false, sent, today);
  assert.equal(kept.entry, edited);
  assert.equal(kept.problem, 'sent');
  assert.equal(compareWithSaved({entry: local, unsaved: false}, true, sent, today).problem, 'sent');
});

test('a deleted report leaves the form, and unsaved work becomes a new report', () => {
  const local = saved({work_date: '2026-12-22'});
  const gone = compareWithSaved({entry: local, unsaved: false}, false, null, today);
  assert.equal(gone.problem, 'deleted');
  assert.equal(gone.entry.work_date, today);
  assert.equal(isUntouched(gone.entry), true);

  for (const [unsaved, photos] of [[true, false], [false, true]]) {
    const kept = compareWithSaved({entry: local, unsaved}, photos, null, today);
    assert.equal(kept.problem, 'deleted');
    assert.notEqual(kept.entry.id, local.id, 'the deleted report can not be written to again');
    assert.equal(kept.entry.revision, 0);
    assert.equal(kept.entry.status, 'draft');
    assert.equal(kept.entry.description, local.description);
    assert.equal(kept.entry.work_date, '2026-12-22', 'the work was done that day');
    assert.equal(kept.entry.worker_id, undefined);
    assert.equal(kept.unsaved, true);
  }
});

test('a draft changed elsewhere shows the newest text unless this phone has its own changes', () => {
  const local = saved({});
  const newer = {...local, description: 'Testo nuovo', revision: 2};
  assert.equal(compareWithSaved({entry: local, unsaved: false}, false, newer, today).entry, newer);
  const edited = {...local, description: 'Testo mio'};
  const kept = compareWithSaved({entry: edited, unsaved: true}, false, newer, today);
  assert.equal(kept.entry, edited);
  assert.equal(kept.unsaved, true);
  // Same text as the saved one, only written differently (08:00 and 08:00:00): nothing to protect.
  const same = {...local, start_time: '8.00', end_time: '17:00', revision: 1};
  assert.equal(compareWithSaved({entry: same, unsaved: true}, false, local, today).unsaved, false);
});

test('times and dates are accepted the way people type them', () => {
  const times = {'07:30': '07:30', '7:30': '07:30', '7.30': '07:30', ' 7:05 ': '07:05', '07:30:00': '07:30', '07:30:00.5': '07:30', '00:00': '00:00', '24:00': '24:00'};
  for (const [typed, stored] of Object.entries(times)) assert.equal(date.displayTimeToHHMM(typed), stored, typed);
  for (const typed of ['', '7', '730', '25:00', '24:01', '12:60', '7:3', 'sette', '-7:30', '7:30 pm']) assert.equal(date.displayTimeToHHMM(typed), null, typed);
  const dates = {'2026-12-03': '2026-12-03', '03.12.2026': '2026-12-03', '3.12.2026': '2026-12-03', '3/12/2026': '2026-12-03', '29.02.2028': '2028-02-29'};
  for (const [typed, stored] of Object.entries(dates)) assert.equal(date.displayDateToISO(typed), stored, typed);
  for (const typed of ['', '31.11.2026', '2026-02-30', '29.02.2026', '3.12.26', '12/2026', '0.1.2026', '1.13.2026']) assert.equal(date.displayDateToISO(typed), null, typed);

  const ready = readyToSave(written({work_date: '3.12.2026', start_time: '7:30', end_time: '16.00'}));
  assert.deepEqual([ready.work_date, ready.start_time, ready.end_time], ['2026-12-03', '07:30', '16:00']);
  for (const wrong of [{work_date: '31.11.2026'}, {start_time: '7'}, {end_time: '25:00'}, {break_minutes: NaN}, {break_minutes: 7.5}])
    assert.equal(readyToSave(written(wrong)), null, JSON.stringify(wrong));
});

// A stand-in for Supabase that remembers one report, like the save_work_entry function.
async function fakeSupabase(state) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (part) => { body += part; });
    req.on('end', () => {
      const answer = (status, value) => {
        res.writeHead(status, {'Content-Type': 'application/json'});
        res.end(JSON.stringify(value));
      };
      if (req.url.includes('/rpc/save_work_entry')) {
        const {p_entry} = JSON.parse(body);
        state.saves++;
        if (state.report && state.report.revision !== p_entry.revision)
          return answer(400, {code: 'P0001', message: 'Report changed. Reload before saving.', details: null, hint: null});
        state.report = {...p_entry, revision: p_entry.revision + 1};
        // The save arrived, but the signal dropped before the answer did.
        if (state.loseAnswer) { state.loseAnswer = false; return req.socket.destroy(); }
        return answer(200, state.report);
      }
      if (state.signedOut) return answer(200, []);
      if (req.url.includes('/profiles')) return answer(200, [{id: 'w1'}]);
      return answer(200, state.report && !state.deleted ? [state.report] : []);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const client = createClient(`http://127.0.0.1:${server.address().port}`, 'test-anon-key', {auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false}});
  return {...workEntries(client), close: () => new Promise((resolve) => server.close(resolve))};
}

test('a first save whose answer got lost can simply be tried again', async () => {
  const state = {saves: 0, report: null, loseAnswer: true};
  const app = await fakeSupabase(state);
  try {
    const entry = written({});
    await assert.rejects(app.saveDraft(entry, 'w1'));
    const after = await app.saveDraft({...entry, description: 'Posa cavi, secondo tentativo'}, 'w1');
    assert.equal(after.id, entry.id, 'still one report, not two');
    assert.equal(after.revision, 2);
    assert.equal(state.report.description, 'Posa cavi, secondo tentativo');
    // A report changed by someone else after it was saved here is a real conflict: say so.
    state.report = {...state.report, revision: 5};
    await assert.rejects(app.saveDraft(after, 'w1'), {message: 'Report changed. Reload before saving.'});
    assert.equal(state.report.revision, 5);
  } finally { await app.close(); }
});

test('a report counts as deleted only when the sign-in still works', async () => {
  const state = {saves: 0, report: saved({}), deleted: false, signedOut: false};
  const app = await fakeSupabase(state);
  try {
    assert.equal((await app.findEntry(state.report.id, 'w1')).id, state.report.id);
    state.deleted = true;
    assert.equal(await app.findEntry(state.report.id, 'w1'), null);
    // An expired sign-in reads nothing at all, without any error.
    state.signedOut = true;
    await assert.rejects(app.findEntry(state.report.id, 'w1'), /Not authenticated/);
  } finally { await app.close(); }
});
