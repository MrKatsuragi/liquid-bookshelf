// Isolated browser harness: restores the real home page even on test failure.
// Run with FEEDBACK_BROWSER_CLI pointing to the installed agent-browser executable.
import { readFile, writeFile } from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
const cli = process.env.FEEDBACK_BROWSER_CLI;
if (!cli) throw new Error('Set FEEDBACK_BROWSER_CLI to the agent-browser executable.');
const runFile = promisify(execFile);
const root = new URL('../', import.meta.url);
const page = new URL('app/page.js', root);
const original = await readFile(page);
let server;
const browser = async (...args) => (await runFile(cli, ['--session', 'feedback-v2-tests', ...args], { timeout: 30000 })).stdout;
const evaluate = async (code) => { const output = await browser('eval', code); return JSON.parse(output.trim()); };
const waitClosed = async () => {
  for(let i=0;i<40;i++) { if(await evaluate('!document.querySelector("dialog")')) return; await new Promise(r=>setTimeout(r,100)); }
  console.log(await browser('screenshot'));
  console.log(await evaluate('({calls:window.__feedbackCalls, text:document.querySelector("dialog")?.textContent, errors:window.__feedbackErrors})'));
  throw new Error('Modal did not close after successful submission');
};
const assertPath = async () => assert.equal(await evaluate('location.pathname'), '/');
let checks = 0;
try {
  await writeFile(page, `"use client";
import { useState, useRef } from 'react';
import { Menu, Search, BookPlus } from 'lucide-react';
import FeedbackMenu from '@/components/feedback-menu';
import FeedbackForm from '@/components/feedback-form';
import { createDismissInteractionGuard } from '@/lib/ui/dismiss-interaction-guard';
export default function Harness() {
 const [kind, setKind] = useState(null); const [toast, setToast] = useState(''); const [hits,setHits] = useState(0);
 const guard = useRef(createDismissInteractionGuard());
 return <main className="app-shell"><section className="toolbar glass">
  <button className="filter-menu-button" aria-label="Library filters"><Menu size={18}/></button>
  <div className="search-filter"><Search size={18}/><input placeholder="Search library"/></div>
  <button className="add-button toolbar-add-button" aria-label="Add Book"><BookPlus size={18}/></button>
  <button className="profile-button" aria-label="Profile">A</button>
 </section><FeedbackMenu onOpenFeedback={setKind}/><button id="underlying" onClick={()=>setHits(hits+1)}>Underlying book</button><output id="hits">{hits}</output>
 <output role="status">{toast}</output>{kind && <FeedbackForm kind={kind} dismissGuard={guard.current} onClose={()=>setKind(null)} onSuccess={(message)=>{setKind(null);setToast(message)}}/>}</main>;
}`);
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', 'localhost', '--port', '3004'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', chunk => process.stdout.write(chunk));
  server.stderr.on('data', chunk => process.stderr.write(chunk));
  let ready = false;
  for (let i=0;i<60;i++) { try { ready=(await fetch('http://localhost:3004')).ok; } catch {} if(ready) break; await new Promise(r=>setTimeout(r,500)); }
  assert.ok(ready, 'local harness starts');
  await browser('open', 'http://localhost:3004');
  await browser('wait', '--load', 'networkidle');
  const initialHistory=await evaluate('history.length');
  await evaluate(`window.__feedbackCalls=0; window.__failFeedback=false; window.__feedbackErrors=[]; window.addEventListener('error',e=>window.__feedbackErrors.push(e.message)); window.addEventListener('unhandledrejection',e=>window.__feedbackErrors.push(String(e.reason))); const originalFetch=window.fetch; window.fetch=async (...args)=>{ if(String(args[0]).startsWith('/api/feedback/')) { window.__feedbackCalls++; await new Promise(r=>setTimeout(r,150)); return Response.json(window.__failFeedback?{error:'Could not send. Please retry.'}:{ok:true},{status:window.__failFeedback?503:201}); } return originalFetch(...args); }; true`);
  await evaluate("document.documentElement.dataset.resolvedTheme='light'; true");
  for (const [width,height] of [[390,844],[393,844],[430,844],[820,1180],[844,390]]) {
    console.log('Checking width', width);
    await browser('set','viewport',String(width),String(height));
    await browser('click','button[role=menuitem]:nth-of-type(1)');
    await assertPath();
    const bounds = await evaluate(`(()=>{ const d=document.querySelector('dialog');const r=d.getBoundingClientRect();return {open:d.open,width:r.width,left:r.left,right:r.right,height:r.height,scroll:d.scrollHeight> d.clientHeight};})()`);
    assert.ok(bounds.open && bounds.left>=0 && bounds.right<=width+1 && bounds.height<=height, 'modal fits '+width);
    const headingLayout = await evaluate(`(()=>{ const heading=document.querySelector('.feedback-compose-heading');const row=heading.querySelector('.feedback-title-row').getBoundingClientRect();const icon=heading.querySelector('.feedback-emblem').getBoundingClientRect();const title=heading.querySelector('h1').getBoundingClientRect();const copy=heading.querySelector('.feedback-intro').getBoundingClientRect();return {alignment:Math.abs((icon.top+icon.bottom-title.top-title.bottom)/2),copyBelow:copy.top>=row.bottom+8,copySpansRow:copy.left<=icon.left+1};})()`);
    assert.ok(headingLayout.alignment<=1 && headingLayout.copyBelow && headingLayout.copySpansRow, 'feedback title row and full-width description align at '+width);
    if(width===393) console.log(await browser('screenshot','.git/feedback-v2-mobile-light.png'));
    const controls = await evaluate(`Array.from(document.querySelectorAll('.toolbar button')).map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height]})`);
    if(width<700) controls.forEach(([w,h])=>assert.ok(w>=44 && h>=44));
    await browser('click','button[aria-label="Close feedback form"]');
    await assertPath(); checks+=4;
  }
  for(let cycle=0;cycle<20;cycle++) {
    await browser('click','button[role=menuitem]:nth-of-type(1)');
    await evaluate(`(()=>{const button=document.querySelector('button[aria-label="Close feedback form"]');button.click();button.click();button.click();return true})()`);
    await new Promise(resolve=>setTimeout(resolve,25));
    assert.equal(await evaluate('document.querySelectorAll("dialog").length'),0);
  }
  assert.deepEqual(await evaluate('window.__feedbackErrors'),[]); checks+=21;
  await browser('set','viewport','393','844');
  await evaluate(`document.documentElement.dataset.resolvedTheme='dark'; true`);
  await browser('click','button[role=menuitem]:nth-of-type(1)');
  await evaluate('document.querySelector(".feedback-form").requestSubmit(); true');
  assert.equal(await evaluate('window.__feedbackCalls'),0);
  assert.equal(await evaluate('document.querySelectorAll(".feedback-field-error").length'),2);
  assert.ok(await evaluate('document.querySelector("form").noValidate'));
  await browser('fill','input[name=title]','Test bug report');
  await browser('fill','textarea[name=description]','Feedback submission verification');
  assert.equal(await evaluate('document.querySelectorAll(".feedback-field-error").length'),0);
  await browser('fill','textarea[name=expected_behavior]','Expected behavior stays here');
  await browser('fill','textarea[name=reproduction_steps]','These steps stay here too');
  await evaluate('const attachment=new DataTransfer(); attachment.items.add(new File(["test screenshot"],"draft.png",{type:"image/png"})); document.querySelector("input[name=screenshot]").files=attachment.files; true');
  console.log(await browser('screenshot','.git/feedback-v2-mobile-dark.png'));
  await browser('click','button[aria-label="Close feedback form"]');
  assert.ok(await evaluate(`document.body.textContent.includes('Discard this report?')`));
  assert.equal(await evaluate('document.querySelectorAll("dialog[open]").length'),2);
  assert.ok(await evaluate('document.querySelector(".feedback-discard-popup .danger-button").textContent.includes("Discard")'));
  console.log(await browser('screenshot','.git/feedback-discard-popup.png'));
  await browser('click','.feedback-discard-popup .ghost-button');
  assert.equal(await evaluate(`document.querySelector('input[name=title]').value`),'Test bug report');
  assert.equal(await evaluate('document.querySelector("textarea[name=expected_behavior]").value'),'Expected behavior stays here');
  assert.equal(await evaluate('document.querySelector("textarea[name=reproduction_steps]").value'),'These steps stay here too');
  assert.equal(await evaluate('document.querySelector("input[name=screenshot]").files[0].name'),'draft.png');
  await evaluate(`window.__failFeedback=true; document.querySelector('form').requestSubmit(); true`);
  await browser('wait','[role=alert]');
  assert.equal(await evaluate(`document.querySelector('input[name=title]').value`),'Test bug report');
  assert.ok(await evaluate(`document.querySelector('dialog').open`));
  await assertPath();
  await evaluate(`window.__failFeedback=false; document.querySelector('form').requestSubmit(); document.querySelector('form').requestSubmit(); true`);
  await waitClosed();
  assert.equal(await evaluate('window.__feedbackCalls'),2);
  assert.ok(await evaluate(`document.body.textContent.includes('Bug captured')`));
  await assertPath(); checks+=16;
  await evaluate(`document.documentElement.dataset.resolvedTheme='light'; true`);
  await browser('click','button[role=menuitem]:nth-of-type(2)');
  await browser('fill','input[name=title]','Test idea');
  await browser('fill','textarea[name=description]','Feedback suggestion verification');
  assert.ok(await evaluate('document.querySelector("form").checkValidity()'));
  const ideaSnapshot=await browser('snapshot','-i');
  const ideaRef=ideaSnapshot.match(/button "Add to the idea box" \[ref=(e\d+)\]/)[1];
  await browser('click','@'+ideaRef);

  await waitClosed();
  await assertPath();
  assert.ok(await evaluate(`document.body.textContent.includes('Idea added to the box')`));
  assert.equal(await evaluate('window.__feedbackCalls'),3); checks+=3;
  await browser('click','button[role=menuitem]:nth-of-type(1)');
  await evaluate(`const d=document.querySelector('dialog');d.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:0,clientY:0,pointerId:1}));d.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));true`);
  assert.equal(await evaluate(`document.querySelector('#hits').textContent`),'0');
  assert.equal(await evaluate(`document.querySelectorAll('dialog').length`),0);
  await assertPath();
  assert.deepEqual(await evaluate('window.__feedbackErrors'),[]);
  assert.equal(await evaluate('history.length'),initialHistory);
  assert.notEqual(await evaluate('document.body.style.overflow'),'hidden'); checks+=6;
  console.log('Feedback browser checks passed: '+checks+'; URL, phone/tablet dimensions, dark/light, retry, discard, double-submit, dismissal.');
} finally {
  await writeFile(page, original);
  try { await browser('close'); } catch {}
  server?.kill();
}
