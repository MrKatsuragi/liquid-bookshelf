// Run the unchanged live benchmark without reading/writing a hosted metadata cache.
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const root=new URL('../',import.meta.url),cache=new URL('lib/server/book-metadata-cache.js',root),original=await readFile(cache);
let server;
try {
  await writeFile(cache,'export async function readBookMetadataCache(){return null;}\nexport async function writeBookMetadataCache(){return false;}\n');
  server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','localhost','--port','3017'],{cwd:root,stdio:['ignore','pipe','pipe']});
  server.stdout.on('data',chunk=>process.stdout.write(chunk));server.stderr.on('data',chunk=>process.stderr.write(chunk));
  let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch('http://localhost:3017')).ok;}catch{}if(ready)break;await new Promise(resolve=>setTimeout(resolve,500));}
  if(!ready)throw new Error('Local benchmark server unavailable');
  const command=process.platform==='win32'?'pnpm.cmd':'pnpm';
  const child=spawn(command,['run','test:search'],{cwd:root,shell:process.platform==='win32',env:{...process.env,SEARCH_BENCHMARK_ORIGIN:'http://localhost:3017'},stdio:'inherit'});
  const code=await new Promise((resolve,reject)=>{child.on('exit',resolve);child.on('error',reject);});
  if(code!==0)throw new Error('Search benchmark failed with '+code);
} finally {await writeFile(cache,original);server?.kill();}
