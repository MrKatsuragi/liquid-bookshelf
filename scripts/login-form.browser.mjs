import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';

const cli = process.env.FEEDBACK_BROWSER_CLI;
if (!cli) throw new Error('Set FEEDBACK_BROWSER_CLI to the installed agent-browser executable.');
const runFile = promisify(execFile);
const root = new URL('../', import.meta.url);
const browser = async (...args) => (await runFile(cli, ['--session', 'login-form-tests', ...args], { timeout: 30000 })).stdout;
const evaluate = async (code) => JSON.parse((await browser('eval', code)).trim());
let server;
let checks = 0;

try {
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', 'localhost', '--port', '3011'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (chunk) => process.stdout.write(chunk));
  server.stderr.on('data', (chunk) => process.stderr.write(chunk));
  let ready = false;
  for (let index=0; index<60; index+=1) { try { ready=(await fetch('http://localhost:3011')).ok; } catch {} if(ready) break; await new Promise((resolve)=>setTimeout(resolve,500)); }
  assert.ok(ready);
  await browser('open','http://localhost:3011');
  await browser('wait','--load','networkidle');
  let signInReady=false;for(let index=0;index<40;index+=1){signInReady=await evaluate(`document.querySelector("#signin-identifier")!==null`);if(signInReady)break;await new Promise(resolve=>setTimeout(resolve,100));}
  assert.ok(signInReady);assert.equal(await evaluate(`document.querySelector("#signup-username")===null`),true);checks++;
  await browser('set','viewport','390','844');
  await browser('screenshot','.git/login-mobile.png');
  await evaluate(`window.__loginCalls=0;const original=window.fetch;window.fetch=async(...args)=>{if(String(args[0])==='/api/auth/username-login'){window.__loginCalls++;if(window.__network)throw new Error('offline');await new Promise(resolve=>setTimeout(resolve,120));return Response.json({error:'Username/email or password is incorrect.'},{status:401});}return original(...args)};true`);

  await browser('fill','#signin-identifier','AdaExample');
  await browser('click','#signin-identifier');
  await browser('press','Enter');
  assert.equal(await evaluate('window.__loginCalls'),0);
  assert.equal(await evaluate('document.activeElement.id'),'signin-password');
  assert.equal(await evaluate('document.querySelector("form.auth-stack").noValidate'),true);
  assert.equal(await evaluate('document.querySelector(".login-error").textContent'),'');
  assert.deepEqual(await evaluate(`({identifier:document.querySelector('#signin-identifier').enterKeyHint,password:document.querySelector('#signin-password').enterKeyHint})`),{identifier:'next',password:'go'});
  checks += 5;

  await browser('set','viewport','1280','900');
  await browser('screenshot','.git/login-desktop.png');
  await browser('fill','#signin-password','correct horse battery staple');
  await browser('click','#signin-identifier');
  await browser('press','Enter');
  await new Promise((resolve)=>setTimeout(resolve,180));
  assert.equal(await evaluate('window.__loginCalls'),1);
  checks += 1;

  await browser('click','#signin-password');
  await browser('press','Enter');
  await new Promise((resolve)=>setTimeout(resolve,180));
  assert.equal(await evaluate('window.__loginCalls'),2);
  checks += 1;

  await evaluate(`const form=document.querySelector('form.auth-stack');form.requestSubmit();form.requestSubmit();true`);
  await new Promise((resolve)=>setTimeout(resolve,180));
  assert.equal(await evaluate('window.__loginCalls'),3);
  assert.ok(await evaluate(`document.body.textContent.includes('Username/email or password is incorrect')`));
  checks += 2;
  await browser('click','#signin-identifier');await evaluate('document.querySelector('+JSON.stringify('#signin-identifier')+').select();true');await browser('press','Backspace');assert.equal(await evaluate('document.querySelector('+JSON.stringify('#signin-identifier')+').value'),'');await browser('press','Enter');assert.ok(await evaluate(`document.querySelector('.login-error').textContent.includes('Enter your username or email.')`));assert.equal(await evaluate('window.__loginCalls'),3);checks+=2;
  await browser('fill','#signin-identifier','AdaExample');await evaluate('window.__network=true;true');await browser('press','Enter');assert.ok(await evaluate(`document.querySelector('.login-error').textContent.includes("Couldn't sign you in right now")`));assert.equal(await evaluate(`document.querySelector('#signin-password').value`),'correct horse battery staple');checks+=2;
  console.log(`Login form browser checks passed: ${checks}; required fields, Enter from both controls, submit parity and double-submit lock.`);
} finally {
  try { await browser('close'); } catch {}
  server?.kill();
}
