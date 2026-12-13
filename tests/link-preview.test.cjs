const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');

// The web export uses public/index.html as its page template whenever the file exists.
const html=fs.readFileSync('public/index.html','utf8');
const meta=(attribute,key)=>html.match(new RegExp(`<meta ${attribute}="${key}" content="([^"]*)"`))?.[1];

test('the page template still mounts the app the way Expo\'s default template does', () => {
  assert.match(html,/<div id="root"><\/div>/);
  assert.match(html,/<style id="expo-reset">[\s\S]*#root[\s\S]*<\/style>/);
  assert.match(html,/<title>%WEB_TITLE%<\/title>/,'Expo fills in the title from app.json');
  assert.match(html,/<html lang="it">/,'Italian is the default language before the app loads');
});

test('a shared link shows a title, a description and the preview picture', () => {
  for(const key of ['og:type','og:site_name','og:title','og:description','og:url','og:image'])assert.ok(meta('property',key),`missing ${key}`);
  assert.ok(meta('name','description'),'missing description');
  const page=new URL(meta('property','og:url')),image=new URL(meta('property','og:image'));
  assert.equal(page.protocol,'https:');
  assert.equal(image.origin,page.origin,'the preview picture must come from the website itself');
  const file=`public${image.pathname}`;
  assert.ok(fs.existsSync(file),`${file} is missing`);
  const png=fs.readFileSync(file);
  assert.equal(png.toString('ascii',1,4),'PNG');
  assert.equal(png.readUInt32BE(16),Number(meta('property','og:image:width')));
  assert.equal(png.readUInt32BE(20),Number(meta('property','og:image:height')));
  assert.ok(png.length<300*1024,'keep the preview picture under 300 KB so chat apps load it reliably');
});

test('search engines are asked not to list the staff-only site', () => {
  assert.match(meta('name','robots')??'',/noindex/);
});
