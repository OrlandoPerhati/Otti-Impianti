#!/usr/bin/env node
// One deliberate release, delivered to everyone through their existing app/URL.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { validateReleaseEnvironment } = require('./release-check.cjs');

const EAS_VERSION = '27.10.0';
// Every installed app that workers use (preview APKs and store builds).
const CHANNEL = 'stable';
// Only builds from the eas.json "staging" profile (your own test phone), so a
// test release never reaches workers.
const STAGING_CHANNEL = 'staging';
const MODES = new Set(['all', 'web', 'app']);
const ENVIRONMENTS = new Set(['preview', 'production']);
const root = path.resolve(__dirname, '..');

function parseOptions(args) {
  const prepared = args[0] === '--with-eas-env';
  if (prepared) args = args.slice(1);
  const mode = args.shift() || 'all';
  let environment = 'preview', dryRun = false, staging = false;
  while (args.length) {
    const arg = args.shift();
    if (arg === '--environment') environment = args.shift();
    else if (arg === '--staging') staging = true;
    else if (arg === '--dry-run' && !prepared) dryRun = true;
    else throw new Error(`Unknown publishing option: ${arg}`);
  }
  if (!MODES.has(mode) || !ENVIRONMENTS.has(environment)) {
    throw new Error('Use all, web or app, with --environment preview or production.');
  }
  return {mode, environment, dryRun, prepared, staging};
}

function validatePublishEnvironment(env) {
  validateReleaseEnvironment(env);
  let origin;
  try {origin = new URL(env.EXPO_PUBLIC_APP_URL);} catch {}
  if (!origin || origin.protocol !== 'https:' || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash ||
      /(^|\.)(localhost|example\.(com|org|net|co))$/.test(origin.hostname)) {
    throw new Error('Set EXPO_PUBLIC_APP_URL on EAS to your permanent production HTTPS origin (no page path).');
  }
  if (new URL(env.EXPO_PUBLIC_SUPABASE_URL).origin !== 'https://bubnqsqxeckourwulocq.supabase.co') {
    throw new Error('The selected EAS environment points to a different backend. No update was published.');
  }
}

function releasePlan({mode, environment, staging = false}, releaseId) {
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(releaseId)) throw new Error('Invalid release identifier');
  const channel = staging ? STAGING_CHANNEL : CHANNEL;
  const steps = [];
  // All requested exports must succeed before the first upload. Never reuse an
  // earlier build directory when exporting or validation fails.
  // --clear: Metro reuses its cached build of unchanged files together with the
  // EXPO_PUBLIC values baked into them, so a release could carry the previous
  // release's number (21 Dec 2026: every open tab kept showing "Update ready").
  if (mode !== 'app') steps.push({kind:'export', args:['export', '--platform', 'web', '--output-dir', 'release-web', '--clear']});
  if (mode !== 'web') steps.push({kind:'export', args:['export', '--platform', 'ios', '--platform', 'android', '--dump-assetmap', '--output-dir', 'release-native', '--clear']});
  if (mode !== 'app') steps.push({kind:'manifest', directory:'release-web', releaseId});
  if (mode !== 'web') steps.push({kind:'eas', args:['update', '--channel', channel, '--environment', environment,
    '--input-dir', 'release-native', '--skip-bundler', '--message', `Otti ${staging ? 'staging' : 'release'} ${releaseId}`, '--non-interactive']});
  // Without --prod, EAS Hosting gives the export its own preview address and
  // leaves the production website untouched.
  if (mode !== 'app') steps.push({kind:'eas', args:['deploy', ...(staging ? [] : ['--prod']), '--environment', environment,
    '--export-dir', 'release-web', '--non-interactive']});
  return steps;
}

function run(args, env) {
  const result = spawnSync(process.execPath, args, {cwd:root, env, stdio:'inherit', shell:false});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Command failed (${result.status ?? result.signal}). Release stopped; no later publishing step ran.`);
}
function npmCli() {
  const cli = process.env.npm_execpath;
  if (!cli || !fs.existsSync(cli)) throw new Error('Start publishing with npm run publish:all (or publish:web / publish:app).');
  return cli;
}
function eas(args, env) {
  // npm's JS entry point avoids Windows .cmd/shell quoting, even in folders
  // containing spaces. No credentials or user-provided text enter a shell.
  run([npmCli(), 'exec', '--yes', `--package=eas-cli@${EAS_VERSION}`, '--', 'eas', ...args], env);
}
function writeManifest(directory, releaseId) {
  if (!fs.existsSync(path.join(directory, 'index.html'))) throw new Error('Web export did not produce index.html.');
  // Open tabs compare the release number built into the code with version.json;
  // if the two differ, every tab shows "Update ready" again after each reload.
  const scripts = path.join(directory, '_expo', 'static', 'js', 'web');
  const code = fs.existsSync(scripts) ? fs.readdirSync(scripts).filter(name => name.endsWith('.js')) : [];
  if (!code.some(name => fs.readFileSync(path.join(scripts, name), 'utf8').includes(releaseId))) {
    throw new Error(`The website code does not carry release ${releaseId}, so open tabs would keep showing "Update ready". Nothing was uploaded.`);
  }
  fs.writeFileSync(path.join(directory, 'version.json'), JSON.stringify({schemaVersion:1, releaseId})+'\n');
}

function main(args = process.argv.slice(2)) {
  const options = parseOptions([...args]);
  if (options.dryRun) {
    console.log('Dry run: no export, login or upload. TypeScript and tests run before publishing.');
    console.log(`EAS environment: ${options.environment}; app channel: ${options.staging ? STAGING_CHANNEL : CHANNEL}`);
    console.log(JSON.stringify(releasePlan(options, 'example-release-1234'), null, 2));
    return;
  }
  const cleanEnv = {...process.env, EXPO_NO_DOTENV:'1'};
  if (!options.prepared) {
    run([path.join(root, 'node_modules/typescript/bin/tsc'), '--noEmit'], process.env);
    run([npmCli(), 'test'], process.env);
    // Fixed, validated words only: env:exec uses the platform's shell internally.
    const command = `node scripts/publish-update.cjs --with-eas-env ${options.mode} --environment ${options.environment}${options.staging ? ' --staging' : ''}`;
    eas(['env:exec', options.environment, command, '--non-interactive'], cleanEnv);
    return;
  }
  validatePublishEnvironment(cleanEnv);
  const releaseId = randomUUID();
  const env = {...cleanEnv, EXPO_PUBLIC_WEB_RELEASE_ID:releaseId, OTTI_RELEASE_CHECK:'true'};
  const expoCli = path.join(path.dirname(require.resolve('expo/package.json')), 'bin/cli');
  for (const directory of ['release-web', 'release-native']) fs.rmSync(path.join(root, directory), {recursive:true, force:true});
  let appPublished = false;
  try {
    for (const step of releasePlan(options, releaseId)) {
      if (step.kind === 'export') run([expoCli, ...step.args], env);
      else if (step.kind === 'manifest') writeManifest(path.join(root, step.directory), releaseId);
      else {
        eas(step.args, env);
        if (step.args[0] === 'update') appPublished = true;
      }
    }
  } catch (error) {
    if (appPublished && options.mode === 'all') {
      console.error(options.staging
        ? 'The staging app update was published, but the preview website failed. Run npm run publish:staging again.'
        : 'The app update was published, but website deployment failed. Retry npm run publish:web; do not resend installation links.');
    }
    throw error;
  }
  if (options.staging) {
    console.log(`Test release ${releaseId} published to the staging channel only. Workers' apps and the production website did not change.`);
    console.log(`Check it on your staging-build phone${options.mode !== 'app' ? ' and at the preview web address above' : ''}. If it is right, release the same code to everyone with npm run publish:all.`);
    return;
  }
  console.log(`Release ${releaseId} published. Keep sharing the same production website URL.`);
  if (options.mode !== 'web') console.log('Compatible stable-channel builds receive the update. New native dependencies, permissions or SDK changes still require a new build.');
}

module.exports = {parseOptions, validatePublishEnvironment, releasePlan, writeManifest, main, EAS_VERSION, CHANNEL, STAGING_CHANNEL};
if (require.main === module) {
  try {main();} catch (error) {console.error(error.message); process.exitCode = 1;}
}
