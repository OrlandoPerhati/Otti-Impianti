const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), ts = require('typescript');

const read = (file) => fs.readFileSync(file, 'utf8');
const load = (file, deps = {}) => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(file), {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}}).outputText, {exports, require: (id) => deps[id] ?? {}});
  return exports;
};
const files = (dir, pattern) => fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
  const file = path.join(dir, entry.name);
  return entry.isDirectory() ? files(file, pattern) : pattern.test(entry.name) ? [file] : [];
});
const screens = [...files('src/app', /\.tsx$/), ...files('src/components', /\.tsx$/)];
const i18n = load('src/i18n.ts');

// 23 Dec 2026: a report sent back after a week was not in the last five, and the worker
// had no other page that showed it.
test('a worker always sees the reports waiting for them', () => {
  const {homeReports} = load('src/lib/data.ts');
  const report = (id, workDate, status) => ({id, workDate, status, hours: 8, description: ''});
  const latest = [report('5', '2026-12-22', 'submitted'), report('4', '2026-12-21', 'approved'), report('3', '2026-12-18', 'draft')];
  const waiting = [report('3', '2026-12-18', 'draft'), report('2', '2026-12-10', 'draft'), report('1', '2026-12-04', 'rejected')];
  const shown = [...homeReports(latest, waiting)];
  assert.deepEqual(shown.map((r) => r.id), ['1', '5', '4', '3', '2'], 'sent back first, then the newest day, each report once');
  assert.deepEqual([...homeReports([], [])], []);
});

test('back buttons work after a refresh too', () => {
  const steps = [];
  let earlierPage = true;
  const {goBack} = load('src/lib/navigation.ts', {'expo-router': {router: {canGoBack: () => earlierPage, back: () => steps.push('back'), replace: (href) => steps.push(href)}}});
  goBack('/(admin)/(tabs)/reports');
  earlierPage = false;
  goBack('/(admin)/(tabs)/reports');
  assert.deepEqual(steps, ['back', '/(admin)/(tabs)/reports']);
  // After a refresh there is no earlier page: a plain back() did nothing when tapped.
  for (const file of screens) {
    const source = read(file);
    const plain = source.split('router.back()').length - 1;
    const guarded = source.match(/router\.canGoBack\(\)\s*\)?\s*\??\s*\{?\s*router\.back\(\)/g)?.length ?? 0;
    assert.equal(plain, guarded, `${file}: use goBack() with the page to open instead`);
  }
});

// 23 Dec 2026: refreshing any page opened Home, because the page sent everyone away before
// the saved sign-in had been read.
test('a refresh waits for the saved sign-in and stays on the page', () => {
  for (const side of ['(admin)', '(worker)']) {
    const layout = read(`src/app/${side}/_layout.tsx`);
    const waits = layout.indexOf('if (loading && !user) return <LoadingScreen />;');
    const leaves = layout.search(/if \(!user\)|if \(user\.role/);
    assert.ok(waits > 0 && leaves > waits, `${side}: wait first, then decide`);
  }
  const {pageForSide} = load('src/lib/navigation.ts', {'expo-router': {router: {}}});
  assert.equal(pageForSide('(admin)', '/profile'), '/(admin)/profile');
  assert.equal(pageForSide('(worker)', '/edit-account'), '/(worker)/edit-account');
  assert.equal(pageForSide('(admin)', '/edit-report/123'), '/(admin)/edit-report/123');
  // Pages only the other side has: their own start page.
  for (const other of ['/dashboard', '/cantiere/1', '/edit-report', '/edit-report/1/2', '/profile/x', '/']) assert.equal(pageForSide('(worker)', other), '/', other);
  // Every address both sides have is covered.
  const addresses = (side) => files(`src/app/${side}`, /^(?!_).*\.tsx$/).map((file) => path.relative(`src/app/${side}`, file).replaceAll('\\', '/').replace('(tabs)/', '').replace(/\.tsx$/, ''));
  const worker = addresses('(worker)');
  const both = addresses('(admin)').filter((page) => worker.includes(page));
  assert.ok(both.includes('profile') && both.includes('edit-account'));
  for (const page of both) assert.notEqual(pageForSide('(admin)', `/${page.replace('[id]', '123')}`), '/', `${page} exists on both sides`);
});

// 23 Dec 2026: turning a tablet or resizing the window swapped the whole page for a new
// copy, and photos attached to a report but not sent yet disappeared.
// 23 Dec 2026: on a phone, "Invia report" with no job site chosen looked as if it had done
// nothing: the message was at the top of the form, 893 px above the visible part.
test('a message appears where the person is looking when they press a button', () => {
  // The long report form goes up to its messages, next to the field to fix. It watches the
  // whole object, not its text: the same mistake twice has to bring them up again.
  const form = read('src/components/WorkEntryEditor.tsx');
  assert.match(form, /<ScrollView\s+ref=\{page\}/);
  assert.match(form, /if \(problem\.text\) showTop\(\);\s*\}, \[problem\]\);/);
  assert.match(form, /if \(feedback\) showTop\(\);\s*\}, \[feedback\]\);/);
  // The other two pages keep them just above the buttons.
  const near = (file, message, button) => {
    const source = read(file), at = source.indexOf(message), end = source.indexOf(button);
    assert.ok(at > 0 && end > at && end - at < 1000, `${file}: "${message}" is just above "${button}"`);
  };
  near('src/components/MaterialReview.tsx', '{error ? (', 'Conferma verifica materiali');
  near('src/components/MaterialReview.tsx', '{feedback ? (', 'Conferma verifica materiali');
  near('src/app/(admin)/report/[id].tsx', 'Motivo della restituzione al tecnico', 'label={labels.reject}');
  near('src/app/(admin)/report/[id].tsx', '{actionFeedback ? (', 'label={labels.reject}');
});

test('changing the window width keeps the open page', () => {
  for (const side of ['(admin)', '(worker)']) {
    const layout = read(`src/app/${side}/_layout.tsx`);
    assert.equal(layout.match(/\{pages\}/g).length, 1, `${side}: the pages are placed once, for every width`);
    assert.doesNotMatch(layout, /if \(!?isDesktopWeb\)|return pages;/, side);
  }
});

test('pages only the owner can use send a supervisor home', () => {
  for (const page of ['activity', 'worker/new', 'accounts']) assert.match(read(`src/app/(admin)/${page}.tsx`), /if \(user\?\.role !== "admin"\) return <Redirect href="\/"\s*\/>;/, page);
  assert.match(read('src/components/WebSidebar.tsx'), /user\?\.role === "admin" \? \[\{label: t\("common\.activityLog"\)/);
  assert.match(read('src/app/(admin)/(tabs)/operai.tsx'), /right=\{user\?\.role !== 'admin' \? undefined : <Pressable [^\n]*worker\/new'/);
});

test('nobody becomes a supervisor with a single tap', () => {
  const profile = read('src/app/(admin)/worker/profile/[workerId].tsx');
  assert.match(profile, /onPress=\{askRole\}/);
  assert.equal(profile.match(/changeRole\(next\)/g).length, 1);
  assert.ok(profile.indexOf('changeRole(next)') > profile.indexOf('function askRole()'));
  // "Caposquadra" is a professional level without any powers: the role needs its own word.
  assert.doesNotMatch(profile, /caposquadra/i);
});

test('screens show words, not the codes stored in the database', () => {
  const codes = [/\.status\.toUpperCase\(\)/, /\.phase\.toUpperCase\(\)/, /\.type\.replace\(/, /role === "admin" \? "admin" : "worker"/];
  for (const file of screens) for (const code of codes) assert.ok(!code.test(read(file)), `${file} shows a raw code (${code})`);
  const {photoPhaseLabel, stockMovementLabel, stockMovementNote} = i18n;
  assert.deepEqual(['before', 'during', 'after'].map((phase) => photoPhaseLabel(phase, 'it')), ['Prima', 'Durante', 'Dopo']);
  assert.deepEqual(['before', 'during', 'after'].map((phase) => photoPhaseLabel(phase, 'en')), ['Before', 'During', 'After']);
  assert.equal(stockMovementLabel('job_use', 'it'), 'Uso in cantiere');
  assert.equal(stockMovementLabel('job_use', 'en'), 'Used on site');
  // A note typed by a person is theirs: never translated, never tidied up.
  assert.equal(stockMovementNote('Fornitore_Rossi bolla 12', 'it'), 'Fornitore_Rossi bolla 12');
  assert.equal(stockMovementNote('toString', 'it'), 'toString');
});

// Labels nobody sees are still read aloud by VoiceOver: the bin next to a report said
// "Delete report" in the Italian version too (23 Dec 2026).
test('labels read aloud and hints in empty fields are never written in one language only', () => {
  for (const file of screens) for (const [text] of read(file).matchAll(/\b(?:accessibilityLabel|accessibilityHint|aria-label|placeholder)="[^"]*\p{L}{2,}[^"]*"/gu))
    assert.fail(`${file}: ${text} is the same in Italian and English`);
});

// 23 Dec 2026: on the job site page each photo was a button inside another button, and the
// rounded corners of the outer one cut the first letter off the date and "DOPO".
test('a photo is never a button inside a row that is a button too', () => {
  let rows = 0;
  for (const file of screens) for (const [row] of read(file).matchAll(/<(HoverableRow|Pressable)\b(?:(?!<\1\b)[\s\S])*?<\/\1>/g)) {
    rows += 1;
    assert.ok(!row.includes('<ReportPhoto'), `${file}: put the photo next to the row, not inside it`);
  }
  assert.ok(rows > 20, `the rows are found (${rows})`);
});

test('a missing photo says so in text that can be read on its light box', () => {
  // The photo grid sits on the dark page, where text is white by default.
  assert.match(read('src/components/ReportPhoto.tsx'), /<TextTone tone="surface"><View style=\{styles\.missing\}>/);
});

test('every movement type and automatic note the database writes has its label', () => {
  const sql = files('supabase', /\.sql$/).map(read).join('\n');
  const types = /create type public\.(?:stock_)?movement_type as enum\s*\(([^)]*)\)/i.exec(sql)?.[1].match(/'(\w+)'/g).map((type) => type.slice(1, -1));
  assert.ok(types?.includes('adjustment'), 'the movement types are found');
  const notes = new Set();
  for (const insert of sql.matchAll(/insert\s+into\s+public\.stock_movements\s*\(([^)]*)\)\s*(?:values|select)([\s\S]*?);/gi))
    for (const text of insert[2].matchAll(/'([A-Z][a-z]+ [a-z ]+)'/g)) notes.add(text[1]);
  assert.ok(notes.has('Report material reconciliation') && notes.has('Deleted report reversal'), [...notes].join(', '));
  for (const language of ['en', 'it']) {
    for (const type of types) assert.ok(Object.hasOwn(i18n.translations[language].stockMovements.types, type), `${language}: ${type}`);
    for (const note of notes) assert.ok(Object.hasOwn(i18n.translations[language].stockMovements.notes, note), `${language}: ${note}`);
  }
});

test('every text a screen asks for exists in Italian and English', () => {
  const text = (language, key) => key.split('.').reduce((value, part) => value?.[part], i18n.translations[language]);
  let asked = 0;
  for (const file of [...screens, ...files('src/lib', /\.ts$/)])
    for (const [, key] of read(file).matchAll(/\bt\(\s*["']([a-zA-Z]+(?:\.[a-zA-Z_]+)+)["']/g)) {
      asked++;
      for (const language of ['en', 'it']) assert.equal(typeof text(language, key), 'string', `${file}: no ${language} text for ${key}`);
    }
  assert.ok(asked > 100, `only ${asked} texts found`);
});

test('a wrong address shows our own page, and Expo\'s English page list is off', () => {
  assert.match(read('src/app/+not-found.tsx'), /t\("notFound\.title"\)/);
  const router = require('../app.json').expo.plugins.find((plugin) => (Array.isArray(plugin) ? plugin[0] : plugin) === 'expo-router');
  assert.equal(router?.[1]?.sitemap, false);
});
