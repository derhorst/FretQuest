import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {readdirSync,readFileSync,statSync,cpSync,mkdtempSync,symlinkSync,rmSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const run=promisify(execFile);
function inputPaths(){
  const paths=['package.json','package-lock.json','tsconfig.json','tsconfig.build.json','tsconfig.player.json'];
  for(const dir of ['src','player/src','player/ui','player/assets','player']){
    for(const entry of readdirSync(dir,{recursive:dir!=='player'})){
      if(/\.(ts|svelte|mjs|wat|html|css|gp|webmanifest|png|js|webp|woff2|txt)$/.test(entry)) paths.push(dir+'/'+entry);
    }
  }
  return paths.sort();
}
function inputs(){
  return inputPaths().map(path=>path+':'+statSync(path,{throwIfNoEntry:false})?.mtimeMs).join('|');
}

// Serve one immutable snapshot until a complete replacement is ready.
export async function watchBuild(allowed){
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
      for(const dir of ['player','dist','player/dist','node_modules/@coderline/alphatab/dist']){
        for(const entry of readdirSync(join(cwd,dir),{recursive:dir!=='player'})){
          const path=dir+'/'+entry;
          if(!allowed.some(re=>re.test(path))) continue;
          const bytes=readFileSync(join(cwd,path));
          if(!bytes.length) throw Error('Empty file: '+path);
          next.set(path,bytes);
        }
      }
      for(const path of ['player/practice.html','player/dist/home.js','player/dist/language.js','player/dist/learn.js','player/dist/player.js','player/dist/scales.js','dist/index.js']){
        if(!next.has(path)) throw Error('Missing file: '+path);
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
