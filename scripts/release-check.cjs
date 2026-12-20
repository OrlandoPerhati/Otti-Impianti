function validateReleaseEnvironment(env) {
  const missing = [];
  const internalPages = {
    EXPO_PUBLIC_PRIVACY_URL: '/privacy',
    EXPO_PUBLIC_SUPPORT_URL: '/account-request',
    EXPO_PUBLIC_ACCOUNT_REQUEST_URL: '/account-request',
  };
  function policyUrl(name) {
    if (env[name]) return env[name];
    if (!internalPages[name] || !env.EXPO_PUBLIC_APP_URL) return undefined;
    try { return new URL(internalPages[name], env.EXPO_PUBLIC_APP_URL).toString(); }
    catch { return undefined; }
  }
  for (const name of ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_PRIVACY_URL', 'EXPO_PUBLIC_SUPPORT_URL', 'EXPO_PUBLIC_ACCOUNT_REQUEST_URL']) {
    try {
      const url = new URL(policyUrl(name) || env[name]);
      if (url.username || url.password || url.protocol !== 'https:' || /(^|\.)(localhost|example\.(com|org|net|co))$/.test(url.hostname)) throw new Error();
    } catch { missing.push(name + ' must be a real HTTPS URL'); }
  }
  const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  let validKey = key.startsWith('sb_publishable_') && key.length > 25;
  if (key.split('.').length === 3) {
    try { validKey = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role === 'anon'; } catch {}
  }
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith('EXPO_PUBLIC_') || typeof value !== 'string') continue;
    let privileged = value.startsWith('sb_secret_') || /SERVICE_ROLE|SECRET_KEY|PRIVATE_KEY|DATABASE_PASSWORD|DATABASE_URL/.test(name);
    if (value.split('.').length === 3) {
      try { privileged ||= JSON.parse(Buffer.from(value.split('.')[1], 'base64url')).role === 'service_role'; } catch {}
    }
    if (privileged) missing.push(name + ' contains a server credential and cannot be bundled');
  }
  if (!validKey) missing.push('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a publishable/anon key, never a server key');
  // The company named on the privacy, terms and support pages. These live in the
  // Expo environment, not in the public repository; without them the published
  // pages would show placeholders.
  const legal = [
    ['EXPO_PUBLIC_LEGAL_COMPANY', (v) => v.trim().length >= 2, "the company's legal name"],
    ['EXPO_PUBLIC_LEGAL_ADDRESS', (v) => v.trim().length >= 8, "the company's registered address"],
    ['EXPO_PUBLIC_PRIVACY_EMAIL', (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && !/@example\.(com|org|net)$/i.test(v), 'the real privacy contact email'],
    ['EXPO_PUBLIC_LEGAL_VAT', (v) => /^\d{11}$/.test(v), "the company's 11-digit VAT number (partita IVA)"],
  ];
  for (const [name, valid, what] of legal) {
    if (!valid(String(env[name] || ''))) missing.push(`${name} must hold ${what}`);
  }
  if (env.EXPO_PUBLIC_DEMO_MODE !== 'false') missing.push('EXPO_PUBLIC_DEMO_MODE must be false');
  if (missing.length) throw new Error('Release configuration incomplete:\n- ' + missing.join('\n- '));
}
module.exports = { validateReleaseEnvironment };
if (require.main === module) {
  try { validateReleaseEnvironment(process.env); console.log('Release variables valid. Page availability, account ownership and store declarations still require review.'); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
