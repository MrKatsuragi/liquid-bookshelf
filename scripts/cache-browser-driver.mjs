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
      else await page.waitForTimeout(Number(args[0]));return 'waited';
    }
    if(command==='click'){await page.locator(args[0]).first().click();return 'clicked';}
    if(command==='fill'){await page.locator(args[0]).first().fill(args[1]);return 'filled';}
    if(command==='set'&&args[0]==='viewport'){await page.setViewportSize({width:Number(args[1]),height:Number(args[2])});return 'viewport';}
    if(command==='reload'){await page.reload();return 'reloaded';}
    if(command==='snapshot')return await page.locator('body').innerText();
    if(command==='screenshot'){const path=profile+'/failure.png';await page.screenshot({path,fullPage:true});return path;}
    if(command==='close'){await context?.close();context=null;page=null;return 'closed';}
    throw new Error('Unsupported browser test command '+command);
  };
}
