const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {parseOptions,releasePlan,validatePublishEnvironment,writeManifest,CHANNEL,STAGING_CHANNEL} = require('../scripts/publish-update.cjs');
const environment={
  EXPO_PUBLIC_SUPABASE_URL:'https://bubnqsqxeckourwulocq.supabase.co',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_only_fake_key',
  EXPO_PUBLIC_DEMO_MODE:'false',EXPO_PUBLIC_APP_URL:'https://otti-impianti.expo.app',
  EXPO_PUBLIC_LEGAL_COMPANY:'Azienda di Prova',EXPO_PUBLIC_LEGAL_ADDRESS:'Via di Prova 1, 00100 Roma',
  EXPO_PUBLIC_PRIVACY_EMAIL:'privacy@azienda.invalid',EXPO_PUBLIC_LEGAL_VAT:'12345678901',
};
test('a release exports both native platforms and web before its first upload', () => {
  const plan=releasePlan({mode:'all',environment:'preview'},'release-test-123');
  const upload=plan.findIndex(s=>s.kind==='eas');
  assert.equal(plan.slice(0,upload).filter(s=>s.kind==='export').length,2);
  assert.ok(plan[1].args.includes('ios')&&plan[1].args.includes('android'));
  assert.ok(plan[upload].args.includes('--skip-bundler'));
  assert.ok(plan[upload+1].args.includes('--prod'));
  const eas=require('../eas.json');
  assert.equal(eas.build.preview.channel,CHANNEL);assert.equal(eas.build.production.channel,CHANNEL);
  assert.equal(eas.build.staging.extends,'preview');assert.equal(eas.build.staging.channel,STAGING_CHANNEL);
});
test('staging releases reach only staging builds and never replace the production website', () => {
  assert.notEqual(STAGING_CHANNEL,CHANNEL);
  const channelOf=plan=>{const update=plan.find(s=>s.kind==='eas'&&s.args[0]==='update');return update.args[update.args.indexOf('--channel')+1];};
  const deployOf=plan=>plan.find(s=>s.kind==='eas'&&s.args[0]==='deploy');
  const staging=releasePlan({mode:'all',environment:'preview',staging:true},'release-test-123');
  assert.equal(channelOf(staging),STAGING_CHANNEL);
  assert.ok(!deployOf(staging).args.includes('--prod'));
  const release=releasePlan({mode:'all',environment:'preview'},'release-test-123');
  assert.equal(channelOf(release),CHANNEL);
  assert.ok(deployOf(release).args.includes('--prod'));
  assert.equal(require('../package.json').scripts['publish:staging'],'node scripts/publish-update.cjs all --staging');
});
test('web-only releases do not publish native updates; app-only releases do not deploy a website', () => {
  const web=releasePlan({mode:'web',environment:'preview'},'release-test-123');
  assert.equal(web.filter(s=>s.kind==='export').length,1);
  assert.equal(web.filter(s=>s.kind==='eas').length,1);assert.equal(web.at(-1).args[0],'deploy');
  const app=releasePlan({mode:'app',environment:'production'},'release-test-123');
  assert.equal(app.filter(s=>s.kind==='eas').length,1);assert.equal(app.at(-1).args[0],'update');
  assert.ok(app.at(-1).args.includes('production'));
});
test('publishing refuses a different backend, demo credentials and non-production app origins', () => {
  assert.doesNotThrow(()=>validatePublishEnvironment(environment));
  for(const patch of [{EXPO_PUBLIC_SUPABASE_URL:'https://another.supabase.co'},
    {EXPO_PUBLIC_DEMO_MODE:'true'},{EXPO_PUBLIC_APP_URL:'http://localhost:8081'},
    {EXPO_PUBLIC_APP_URL:'https://otti-impianti.expo.app/login'},
    {EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_secret_never_print_this'}]) {
    assert.throws(()=>validatePublishEnvironment({...environment,...patch}));
  }
});
test('arguments are restricted before constructing the EAS environment command', () => {
  assert.equal(parseOptions(['all','--dry-run']).dryRun,true);
  assert.equal(parseOptions(['app','--environment','production']).environment,'production');
  assert.equal(parseOptions(['all']).staging,false);
  assert.equal(parseOptions(['all','--staging']).staging,true);
  assert.equal(parseOptions(['--with-eas-env','all','--environment','preview','--staging']).staging,true);
  for(const args of [['all','--environment','preview;echo bad'],['web;echo bad'],['all','--unknown'],['--with-eas-env','all','--dry-run']]) assert.throws(()=>parseOptions(args));
});
test('the web release manifest needs an export whose code carries the same release number', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'otti-release-'));
  try {
    assert.throws(()=>writeManifest(dir,'release-test-123'),/index.html/);
    fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html>');
    assert.throws(()=>writeManifest(dir,'release-test-123'),/does not carry release release-test-123/);
    const scripts=path.join(dir,'_expo','static','js','web');
    fs.mkdirSync(scripts,{recursive:true});
    // A cached build kept the previous release's number: refuse, and write no manifest.
    fs.writeFileSync(path.join(scripts,'entry-abc.js'),'var releaseId="release-test-099";');
    assert.throws(()=>writeManifest(dir,'release-test-123'),/Update ready/);
    assert.equal(fs.existsSync(path.join(dir,'version.json')),false);
    fs.writeFileSync(path.join(scripts,'entry-abc.js'),'var releaseId="release-test-123";');
    writeManifest(dir,'release-test-123');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'version.json'))),{schemaVersion:1,releaseId:'release-test-123'});
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
test('every export rebuilds from scratch and is checked before the first upload', () => {
  // Without --clear, Metro reused a cached file with the previous release's number.
  for (const mode of ['all','web','app']) {
    const plan=releasePlan({mode,environment:'preview'},'release-test-123');
    for (const step of plan.filter(s=>s.kind==='export')) assert.ok(step.args.includes('--clear'),`${mode}: ${step.args.join(' ')}`);
    const manifest=plan.findIndex(s=>s.kind==='manifest'), upload=plan.findIndex(s=>s.kind==='eas');
    if (mode!=='app') assert.ok(manifest>=0&&manifest<upload,`${mode}: the release number is checked before uploading`);
  }
});
test('native configuration uses the existing Expo project and fails closed on runtime incompatibility', () => {
  const config=require('../app.json').expo;
  const output=require('../app.config.js')({config});
  assert.equal(output.updates.url,`https://u.expo.dev/${config.extra.eas.projectId}`);
  assert.equal(output.runtimeVersion.policy,'fingerprint');
  assert.equal(output.updates.checkAutomatically,'ON_LOAD');
  assert.equal(output.updates.fallbackToCacheTimeout,0);
  assert.notEqual(output.updates.disableAntiBrickingMeasures,true);
});
test('store configuration: one version source, iPhone only, standard encryption only', () => {
  const config=require('../app.json').expo;
  const output=require('../app.config.js')({config});
  assert.equal(output.version,config.version);
  assert.equal(output.ios.supportsTablet,false);
  assert.equal(output.ios.config.usesNonExemptEncryption,false);
});
