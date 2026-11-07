// Isolated component browser harness; the real home page is restored in finally.
import { readFile, writeFile } from 'node:fs/promises';
process.env.LIQUID_BOOKSHELF_HARNESS = '1'; // the shell layout steps aside for fixture pages
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';

const cli = process.env.FEEDBACK_BROWSER_CLI;
if (!cli) throw new Error('Set FEEDBACK_BROWSER_CLI to the installed agent-browser executable.');
const runFile = promisify(execFile);
const root = new URL('../', import.meta.url);
const page = new URL('app/(shell)/page.js', root);
const original = await readFile(page);
const browser = async (...args) => (await runFile(cli, ['--session', 'daily-book-tests', ...args], { timeout: 30000 })).stdout;
const evaluate = async (code) => JSON.parse((await browser('eval', code)).trim());
let server;
let checks = 0;

try {
  await writeFile(page, `"use client";
import { useState } from 'react';
import LibraryHighlights from '@/components/library-highlights';
const book={id:'daily-id',title:'A Very Long Book Title That Still Wraps Gracefully on a Phone',author:'Ada Reader'};
const words={libraryHighlights:'Library highlights',todaysPick:"Today's Pick",shelfPickedForYou:'Your shelf picked something for you.',shelfNominatedThisOne:'Your shelf nominated this one.'};
export default function Harness(){const [hits,setHits]=useState(0);return <main className="app-shell"><section className="toolbar glass"><strong>Toolbar</strong></section><LibraryHighlights dailyBook={book} cover={<span className="book-cover large placeholder">B</span>} badges={<span className="badges"><span className="badge unread">UNREAD</span></span>} onOpen={()=>setHits(x=>x+1)} t={key=>words[key]||key}/><section id="library" className="library-view"><button id="below" onClick={()=>setHits(x=>x+100)}>Book below</button></section><output id="hits">{hits}</output></main>}`);
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', 'localhost', '--port', '3008'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (chunk) => process.stdout.write(chunk));
  server.stderr.on('data', (chunk) => process.stderr.write(chunk));
  let ready = false;
  for (let index=0; index<60; index+=1) { try { ready=(await fetch('http://localhost:3008')).ok; } catch {} if(ready) break; await new Promise((resolve)=>setTimeout(resolve,500)); }
  assert.ok(ready);
  await browser('open','http://localhost:3008');
  await browser('wait','--load','networkidle');
  const originalPath = await evaluate('location.pathname');
  const originalHistory = await evaluate('history.length');

  for (const [width,height] of [[390,844],[393,844],[430,844],[820,1180],[1180,820],[844,390]]) {
    await browser('set','viewport',String(width),String(height));
    await evaluate(`document.documentElement.dataset.resolvedTheme='${width===820?'dark':'light'}';true`);
    const featured = await evaluate(`(()=>{const h=document.querySelector('.daily-book-highlight').getBoundingClientRect();const p=document.querySelector('.daily-book-panel').getBoundingClientRect();const f=document.querySelector('.daily-book-feature').getBoundingClientRect();const l=document.querySelector('#library').getBoundingClientRect();const c=document.querySelector('.daily-book-feature .book-cover').getBoundingClientRect();return {left:h.left,right:h.right,bottom:h.bottom,libraryTop:l.top,coverWidth:c.width,centerDelta:Math.abs((p.left+p.right-f.left-f.right)/2),overflow:document.documentElement.scrollWidth>innerWidth,title:document.querySelector('.daily-book-copy>strong').textContent,controls:!!document.querySelector('.daily-book-toggle,.daily-book-open')}})()`);
    assert.ok(featured.libraryTop >= featured.bottom && featured.left >= 0 && featured.right <= width + 1 && !featured.overflow);
    assert.ok(featured.coverWidth <= 128 && featured.title.includes('Very Long'));
    assert.ok(featured.centerDelta <= 1 && !featured.controls);
    if(width===393) console.log(await browser('screenshot','.git/daily-book-phone-light.png'));
    if(width===820) console.log(await browser('screenshot','.git/daily-book-ipad-dark.png'));
    assert.equal(await evaluate(`document.querySelector('#hits').textContent`),'0');
    checks += 4;
  }

  await browser('set','viewport','393','844');
  await browser('click','.daily-book-feature');
  assert.equal(await evaluate(`document.querySelector('#hits').textContent`),'1');
  assert.equal(await evaluate('location.pathname'),originalPath);
  assert.equal(await evaluate('history.length'),originalHistory);
  checks += 3;
  console.log(`Daily Book browser checks passed: ${checks}; permanent visibility, centered responsive layout, dark/light, feature interaction and URL stability.`);
} finally {
  await writeFile(page, original);
  try { await browser('close'); } catch {}
  server?.kill();
}
