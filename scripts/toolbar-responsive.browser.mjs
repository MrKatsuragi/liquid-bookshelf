// Isolated responsive toolbar harness; restores the real home page in finally.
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
const browser = async (...args) => (await runFile(cli, ['--session', 'toolbar-responsive-tests', ...args], { timeout: 30000 })).stdout;
const evaluate = async (code) => JSON.parse((await browser('eval', code)).trim());
let server;
let checks = 0;

try {
  await writeFile(page, `"use client";
import { Menu, Search, ArrowDownAZ, Grid2X2, Rows3, CheckSquare, BookPlus, Ellipsis } from 'lucide-react';
export default function Harness(){return <main className="app-shell"><section className="toolbar glass"><div className="toolbar-group toolbar-left">
 <div className="filter-popover-root"><button className="filter-menu-button" aria-label="Library filters"><Menu size={18}/></button></div>
 <div className="search-filter"><Search size={18}/><input placeholder="Search library"/></div>
 </div><div className="toolbar-group toolbar-center">
 <div className="toolbar-sort-wrapper"><div className="sort-control"><ArrowDownAZ size={16}/><span>Recently Added</span></div></div>
 <div className="view-switcher"><button><Rows3 size={17}/></button><button><Grid2X2 size={17}/></button></div>
 <button className="select-mode-button"><CheckSquare size={18}/><span>Select</span></button>
 </div><div className="toolbar-group toolbar-right">
 <button className="add-button toolbar-add-button"><BookPlus size={18}/><span>Add Book</span></button>
 <div className="account-popover-root"><button className="profile-button"><span className="avatar fallback">A</span></button></div>
 </div>
 </section><section style={{height:400}}><article className="book-card glass medium"><div className="book-menu"><button className="menu-trigger" aria-label="Book actions"><Ellipsis size={18}/></button></div><div className="book-cover-wrap" style={{width:80,height:120}}/><div className="book-info"><h2>A very long book title that needs all the available horizontal room on a phone</h2><p>Example Author</p></div></article></section></main>}`);
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '--hostname', 'localhost', '--port', '3009'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (chunk) => process.stdout.write(chunk));
  server.stderr.on('data', (chunk) => process.stderr.write(chunk));
  let ready = false;
  for (let index=0; index<60; index+=1) { try { ready=(await fetch('http://localhost:3009')).ok; } catch {} if(ready) break; await new Promise((resolve)=>setTimeout(resolve,500)); }
  assert.ok(ready);
  await browser('open','http://localhost:3009');
  await browser('wait','--load','networkidle');

  for (const [width,height] of [[1180,820],[944,820],[820,1180],[787,820],[674,820],[590,820],[844,390],[430,844],[393,844],[390,844]]) {
    await browser('set','viewport',String(width),String(height));
    const layout = await evaluate(`(()=>{const toolbar=document.querySelector('.toolbar').getBoundingClientRect();const controls=['.filter-menu-button','.search-filter','.toolbar-add-button','.profile-button'].map(selector=>document.querySelector(selector).getBoundingClientRect());const avatar=document.querySelector('.avatar').getBoundingClientRect();const profile=document.querySelector('.profile-button').getBoundingClientRect();const centers=controls.map(rect=>(rect.top+rect.bottom)/2);return {toolbar:{left:toolbar.left,right:toolbar.right,height:toolbar.height,center:(toolbar.top+toolbar.bottom)/2},centers,maxDelta:Math.max(...centers)-Math.min(...centers),sizes:controls.map(rect=>[rect.width,rect.height]),avatarDelta:Math.max(Math.abs((avatar.left+avatar.right-profile.left-profile.right)/2),Math.abs((avatar.top+avatar.bottom-profile.top-profile.bottom)/2)),overflow:document.documentElement.scrollWidth>innerWidth,compact:getComputedStyle(document.querySelector('.toolbar-sort-wrapper')).display==='none'};})()`);
    assert.ok(layout.toolbar.left>=0 && layout.toolbar.right<=width+1 && !layout.overflow, `toolbar fits ${width}`);
    assert.ok(layout.maxDelta<=1 && layout.avatarDelta<=1, `controls align ${width}`);
    layout.sizes.forEach(([controlWidth,controlHeight])=>assert.ok(
      width<=800 ? controlWidth>=44 && controlHeight>=44 : controlWidth>=42 && controlHeight>=42,
      `control target ${width}`,
    ));
    assert.equal(layout.compact,width<=800,`compact layout ${width}`);
    if ([390,393,430].includes(width)) {
      const menu = await evaluate(`(()=>{const button=document.querySelector('.book-menu .menu-trigger'),glyph=button.querySelector('svg'),title=document.querySelector('.book-info h2'),b=button.getBoundingClientRect(),g=glyph.getBoundingClientRect(),t=title.getBoundingClientRect(),pseudo=getComputedStyle(button,'::before');return {target:[b.width,b.height],visual:b.width-parseFloat(pseudo.left)-parseFloat(pseudo.right),center:Math.max(Math.abs((g.left+g.right-b.left-b.right)/2),Math.abs((g.top+g.bottom-b.top-b.bottom)/2)),collision:t.right>b.left+6&&t.top<b.bottom-6&&t.bottom>b.top+6};})()`);
      assert.deepEqual(menu.target,[44,44]);assert.equal(menu.visual,32);assert.ok(menu.center<=1);assert.equal(menu.collision,false);checks+=4;
    }
    if(width===787 || width===393) console.log(await browser('screenshot',`.git/toolbar-${width}.png`));
    checks += 4;
  }
  console.log(`Toolbar browser checks passed: ${checks}; desktop, zoom-like widths, iPad, landscape and iPhone alignment.`);
} finally {
  await writeFile(page, original);
  try { await browser('close'); } catch {}
  server?.kill();
}
