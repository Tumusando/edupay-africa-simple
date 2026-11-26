const test = require('node:test');
const assert = require('node:assert/strict');
const loadTs = require('./load-ts.cjs');
const client = () => loadTs('lib/pi-client.ts', {'@/lib/pi-platform': {PI_PAYMENT_CONFIG: {network:'testnet',sandbox:false,sdkVersion:'2.0'}}});
test('unresponsive Pi authentication times out without returning a session', async () => {
  const originalTimer = global.setTimeout;
  const originalWindow = global.window;
  global.window = {Pi:{init:()=>{},authenticate:()=>new Promise(()=>{})}};
  global.setTimeout = (fn, ms, ...args) => originalTimer(fn, ms === 30000 ? 0 : ms, ...args);
  try { await assert.rejects(client().connectPi(), /Pi sign-in did not respond/); }
  finally {global.setTimeout=originalTimer;global.window=originalWindow;}
});
test('Pi authentication returns verified SDK identity and uses native browser mode', async () => {
  const originalWindow = global.window;
  let options;
  global.window={Pi:{init:o=>{options=o},authenticate:async()=>({accessToken:'test-token',user:{uid:'test-user',username:'tester'}})}};
  try { const auth=await client().connectPi(); assert.equal(auth.user.uid,'test-user'); assert.equal(options.sandbox,false); }
  finally {global.window=originalWindow;}
});
