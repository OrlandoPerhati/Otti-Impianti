const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const walk = dir => fs.readdirSync(path.join(root, dir), {withFileTypes: true}).flatMap(entry =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : entry.name.endsWith('.tsx') ? [path.join(dir, entry.name)] : []);
const rowBleed = () => Number(read('src/theme.ts').match(/export const ROW_BLEED = (\d+);/)?.[1]);

// 21 Dec 2026: on rows without side padding, the 2 px border plus the 2 px inner
// ring sat on the first letter and the last arrow ("ylliperhati … 0 h ⌄").
test('a bleed row moves its ring outward by more than the ring is thick', () => {
  const source = read('src/components/HoverableRow.tsx');
  const ring = [...source.matchAll(/borderWidth:(\d+)/g)].map(m => Number(m[1]));
  assert.ok(ring.length >= 2, 'the row border and the inner ring are found');
  assert.ok(rowBleed() >= ring.reduce((a, b) => a + b, 0) + 6, `bleed ${rowBleed()}px must clear a ${ring.join('+')}px ring with room to spare`);
  // Padding and negative margin cancel out, so the text stays where the layout put it,
  // and the 100% width cap is dropped only for bleed rows (it would cut one side).
  assert.match(source, /bleed \? \{paddingHorizontal:ROW_BLEED, marginHorizontal:-ROW_BLEED\} : \{maxWidth:"100%"\}/);
});

test('every text row on the monthly hours page keeps its text clear of the ring', () => {
  const source = read('src/app/(admin)/monthly-hours.tsx');
  const rows = source.match(/<HoverableRow\b[^>]*?(?=\bonPress|\bstyle|>)/gs) || [];
  assert.ok(rows.length >= 6, 'the page rows are found');
  for (const row of rows) {
    // The month arrows are glass squares with centred arrows; every other row is text.
    if (/\bsurface\b/.test(row)) continue;
    assert.match(row, /\bbleed\b/, row.replace(/\s+/g, ' ').slice(0, 90));
  }
});

// A scroll area clips at its own edge, so a bleed row at the edge of the page lost
// the sides of its ring until the scroll area made room for it.
test('pages with bleed rows give them room at the page edge without moving anything', () => {
  const scroll = read('src/components/AppScrollView.tsx');
  assert.match(scroll, /rowRoom \? \[contentContainerStyle, \{paddingHorizontal: ROW_BLEED\}\] : contentContainerStyle/);
  // The margin goes on a wrapper, never on the scroll area: with pull-to-refresh the
  // web version repeats the scroll area's style on an outer box, doubling a margin.
  assert.match(scroll, /rowRoom \? <View style=\{styles\.room\}>\{scroll\}<\/View> : scroll/);
  assert.match(scroll, /room: \{flexGrow: 1, flexShrink: 1, minHeight: 0, marginHorizontal: -ROW_BLEED\}/);
  assert.equal(scroll.match(/marginHorizontal/g).length, 1, 'only the wrapper has a side margin');
  const pages = walk('src/app').filter(file => /<HoverableRow\b[^>]*\bbleed\b/.test(read(file)));
  assert.ok(pages.length >= 5, `pages with bleed rows are found (${pages.length})`);
  for (const page of pages) {
    const source = read(page);
    const tags = source.split('<ScrollView').slice(1).map(rest => rest.slice(0, rest.indexOf('contentContainerStyle=') + 60));
    const vertical = tags.filter(tag => !/\bhorizontal\b/.test(tag.split('contentContainerStyle=')[0]));
    assert.ok(vertical.length >= 1, `${page}: its scroll area is found`);
    for (const tag of vertical) {
      assert.match(tag.split('contentContainerStyle=')[0], /\browRoom\b/, `${page}: the scroll area needs rowRoom`);
      // The room is padding inside a wider scroll area: content with its own side
      // padding or width cap would come out narrower or shifted.
      const key = tag.match(/contentContainerStyle=\{(?:styles|s)\.(\w+)\}/)?.[1];
      assert.ok(key, `${page}: the content style is a named style`);
      const style = source.match(new RegExp(`\\b${key}\\s*:\\s*\\{([^}]*)\\}`))?.[1];
      assert.ok(style !== undefined, `${page}: the ${key} style is found`);
      assert.doesNotMatch(style, /\bpadding(Horizontal|Left|Right|Start|End)?\s*:|\bmaxWidth\s*:/, `${page}: ${key} must set no side padding or width cap`);
    }
  }
});
