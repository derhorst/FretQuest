import {tmpdir} from 'node:os';
import {join,resolve,relative} from 'node:path';
import {readdirSync,readFileSync,statSync,cpSync,mkdtempSync,symlinkSync,rmSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const run=promisify(execFile);
function inputPaths(){
  const paths=['package.json','package-lock.json','tsconfig.json','tsconfig.build.json','tsconfig.ui.json'];
  for(const dir of ['src','scripts','public']){
    for(const entry of readdirSync(dir,{recursive:true})){
      if(/\.(ts|svelte|mjs|wat|html|css|webmanifest|png|js|webp|svg|woff2|txt)$/.test(entry)) paths.push(dir+'/'+entry);
    }
  }
  return paths.sort();
}
function inputs(){
  return inputPaths().map(path=>path+':'+statSync(path,{throwIfNoEntry:false})?.mtimeMs).join('|');
}

// Serve one immutable snapshot until a complete replacement is ready.
export async function watchBuild(){
  let active, last;
  async function update(){
    const before=inputs();
    if(before===last) return;
    last=before;
    console.log('Starting LAN build…');
    // Never snapshot dist/ while a test or Pages build is rewriting its files.
    const cwd=mkdtempSync(join(tmpdir(),'guitar-lan-build-'));
    const next=new Map();
    try {
      for(const path of inputPaths()) cpSync(path,join(cwd,path));
      symlinkSync(resolve('node_modules'),join(cwd,'node_modules'),'dir');
      await run('npm',['run','build'],{cwd});
      const site=join(cwd,'pages-dist');
      for(const entry of readdirSync(site,{recursive:true,withFileTypes:true})){
        if(!entry.isFile()||entry.name==='.nojekyll')continue;
        const path=join(entry.parentPath,entry.name);
        const name=relative(site,path).replaceAll('\\','/');
        const bytes=readFileSync(path);
        if(!bytes.length)throw Error('Empty file: '+name);
        next.set(name,bytes);
      }
      for(const name of ['index.html','practice.html','dist/home.js','dist/practice.js','dist/offline-list.js']){
        if(!next.has(name))throw Error('Missing file: '+name);
      }
    } finally {
      rmSync(cwd,{recursive:true,force:true});
    }
    if(before!==inputs()) return;
    active=next;
    console.log('LAN updated',new Date().toISOString(),active.size,'files');
  }
  async function poll(){
    try { await update(); }
    catch(error){ console.error('Keeping the last successful LAN build.',error.stdout||error.message); }
    setTimeout(poll,1000).unref();
  }
  while(!active) await update();
  setTimeout(poll,1000).unref();
  return name=>active.get(name);
}
