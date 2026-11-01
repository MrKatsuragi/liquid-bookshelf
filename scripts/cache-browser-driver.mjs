import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
const run=promisify(execFile);
// Optional isolated Playwright runtime; it is not an application dependency.
export async function cacheBrowserDriver(session,profile) {
  if(!process.env.WEBKIT_MODULE) {
    const cli=process.env.FEEDBACK_BROWSER_CLI;
    if(!cli)throw new Error('Set FEEDBACK_BROWSER_CLI or WEBKIT_MODULE');
    return async(...args)=>{
      if(args[0]==='swipe') {
        const box=JSON.parse((await run(cli,['--session',session,...(profile?['--profile',profile]:[]),'eval',`document.querySelector('.discovery-stage').getBoundingClientRect().toJSON()`],{timeout:30000})).stdout.trim());
        const left=args[1]==='left',center=box.x+box.width/2,from=center+(left?110:-110),to=center+(left?-110:110),y=box.y+Math.min(110,box.height/2);
        for(const action of [['move',String(Math.round(from)),String(Math.round(y))],['down'],['move',String(Math.round(to)),String(Math.round(y))],['up']])await run(cli,['--session',session,...(profile?['--profile',profile]:[]),'mouse',...action],{timeout:30000});
        return 'swiped';
      }
      if(args[0]==='click'&&(args[1].startsWith('.discovery-card-previous')||args[1].startsWith('.discovery-card-next'))) {
        const point=JSON.parse((await run(cli,['--session',session,...(profile?['--profile',profile]:[]),'eval',flatPeekPoint(args[1])],{timeout:30000})).stdout.trim());
        for(const action of [['move',String(Math.round(point.x)),String(Math.round(point.y))],['down'],['up']])await run(cli,['--session',session,...(profile?['--profile',profile]:[]),'mouse',...action],{timeout:30000});
        return 'clicked exposed flat peek';
      }
      if(args[0]==='click'&&args[1].startsWith('.discovery-demo-')) {
        const point=JSON.parse((await run(cli,['--session',session,...(profile?['--profile',profile]:[]),'eval',peekPoint(args[1])],{timeout:30000})).stdout.trim());
        for(const action of [['move',String(Math.round(point.x)),String(Math.round(point.y))],['down'],['up']])await run(cli,['--session',session,...(profile?['--profile',profile]:[]),'mouse',...action],{timeout:30000});
        return 'clicked visible peek';
      }
      for(let attempt=0;;attempt++) {
        try {const output=(await run(cli,['--session',session,...(profile?['--profile',profile]:[]),...args],{timeout:30000})).stdout;
          if(args[0]==='close')await new Promise(resolve=>setTimeout(resolve,1500));return output;
        } catch(error) {if(args[0]!=='open'||attempt>=2||!String(error.stderr).includes('10061'))throw error;await new Promise(resolve=>setTimeout(resolve,1500));}
      }
    };
  }
  const {webkit,devices}=await import(pathToFileURL(process.env.WEBKIT_MODULE).href);
  let context,page;
  return async(command,...args)=>{
    if(command==='open') {
      if(!context) {
        const options={...devices['iPhone 13'],headless:true};
        context=await webkit.launchPersistentContext(profile,options);
        page=context.pages()[0]||await context.newPage();
      }
      await page.goto(args[0]);return 'opened';
    }
    if(command==='eval'){const result=await page.evaluate(args[0]);await page.waitForTimeout(40);return JSON.stringify(result);}
    if(command==='wait') {
      if(args[0]==='--load')await page.waitForLoadState(args[1]);
      else if(Number.isFinite(Number(args[0])))await page.waitForTimeout(Number(args[0]));else await page.locator(args[0]).first().waitFor();return 'waited';
    }
    if(command==='click'){if((args[0].startsWith('.discovery-card-previous')||args[0].startsWith('.discovery-card-next'))){const point=await page.evaluate(flatPeekPoint(args[0]));await page.mouse.click(point.x,point.y);return 'clicked exposed flat peek';}if(args[0].startsWith('.discovery-demo-')){const point=await page.evaluate(peekPoint(args[0]));await page.mouse.move(point.x,point.y);await page.waitForTimeout(100);await page.mouse.click(point.x,point.y);}else await page.locator(args[0]).first().click();await page.waitForTimeout(40);await page.evaluate(() => Array.from(document.querySelectorAll('.discovery-card'),element=>getComputedStyle(element).transform));return 'clicked';}
    if(command==='press'){await page.keyboard.press(args[0]);return 'pressed';}
    if(command==='fill'){await page.locator(args[0]).first().fill(args[1]);return 'filled';}
    if(command==='set'&&args[0]==='viewport'){await page.setViewportSize({width:Number(args[1]),height:Number(args[2])});await page.waitForTimeout(40);await page.evaluate(() => Array.from(document.querySelectorAll('.discovery-card'),element=>getComputedStyle(element).transform));return 'viewport';}
    if(command==='swipe'){const box=await page.locator('.discovery-stage').boundingBox();const left=args[0]==='left',center=box.x+box.width/2,from=center+(left?110:-110),to=center+(left?-110:110),y=box.y+Math.min(110,box.height/2);await page.mouse.move(from,y);await page.mouse.down();await page.mouse.move(to,y,{steps:8});await page.mouse.up();await page.waitForTimeout(40);return 'swiped';}
    if(command==='reload'){await page.reload();return 'reloaded';}
    if(command==='snapshot')return await page.locator('body').innerText();
    if(command==='screenshot'){const path=args[0]||profile+'/failure.png';await page.screenshot({path,fullPage:true});return path;}
    if(command==='close'){await context?.close();context=null;page=null;return 'closed';}
    throw new Error('Unsupported browser test command '+command);
  };
}

function peekPoint(selector) {
 return `(()=>{const side=document.querySelector(${JSON.stringify(selector)}),r=side.getBoundingClientRect(),a=document.querySelector('.discovery-active').getBoundingClientRect(),s=document.querySelector('.discovery-stack').getBoundingClientRect();const left=${JSON.stringify(selector)}.includes('-left');const x=left?(Math.max(s.left,r.left)+Math.min(a.left,r.right))/2:(Math.max(a.right,r.left)+Math.min(s.right,r.right))/2;const y=(r.top+r.bottom)/2;if(!side.contains(document.elementFromPoint(x,y)))throw new Error('Visible peek is not tappable '+JSON.stringify({width:innerWidth,mobile:matchMedia('(max-width:800px)').matches,css:getComputedStyle(side.parentElement.parentElement).cssText,transform:getComputedStyle(side.parentElement.parentElement).transform,left:getComputedStyle(side.parentElement.parentElement).left,right:getComputedStyle(side.parentElement.parentElement).right,card:side.parentElement.parentElement.getBoundingClientRect().toJSON(),side:r.toJSON(),active:a.toJSON(),stage:s.toJSON(),x,y,hit:document.elementFromPoint(x,y)?.className}));return{x,y};})()`;
}

function flatPeekPoint(selector) {
 return `(()=>{const side=document.querySelector(${JSON.stringify(selector)}).closest('.discovery-card'),r=side.getBoundingClientRect(),a=document.querySelector('.discovery-card-center').getBoundingClientRect(),s=document.querySelector('.discovery-stage').getBoundingClientRect();const previous=side.classList.contains('discovery-card-previous');const x=previous?(Math.max(s.left,r.left)+Math.min(a.left,r.right))/2:(Math.max(a.right,r.left)+Math.min(s.right,r.right))/2,y=(r.top+r.bottom)/2;if(!side.contains(document.elementFromPoint(x,y)))throw Error('Flat carousel peek is not exposed');return{x,y}})()`;
}