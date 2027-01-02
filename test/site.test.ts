import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';

const site='pages-dist';
const source=readFileSync(resolve(site,'dist/offline-list.js'),'utf8');
const files=new Set<string>(JSON.parse(source.slice(source.indexOf('=')+1,source.lastIndexOf(';'))).files);
const pages=['index','progress','practice','learn','ear','chords','songs','frets','scales'];

test('the offline cache contains the full app and stays inside the Pages project',()=>{
  for(const name of [
    ...pages.map(page=>page+'.html'),'dist/sync-worker.js','dist/spectrum.wasm',
    'assets/studio.webp','assets/mark.svg',
    'dist/notation/alphaTab.core.mjs','dist/notation/alphaTab.engine.mjs',
    'dist/notation/alphaTab.worker.mjs','dist/notation/alphaTab.worklet.mjs',
    'dist/notation/font/Bravura.woff2','dist/notation/soundfont/default.sf3'
  ])assert.ok(files.has('./'+name),name);
  const scope='https://example.org/Fretted/';
  for(const path of files){
    assert.ok(new URL(path,scope).href.startsWith(scope),path);
    assert.ok(existsSync(resolve(site,path)),path);
    if(/\.(woff2?|otf|ttf)$/i.test(path))assert.ok(path.startsWith('./dist/notation/font/'),path);
  }
  for(const dir of ['node_modules','src','test-audio','player','demo']){
    assert.ok(!existsSync(resolve(site,dir)),dir);
  }
});

test('import and player load versioned entry scripts and the current analysis worker',()=>{
  const version=(path:string)=>createHash('sha256').update(readFileSync(resolve(site,path))).digest('hex').slice(0,16);
  for(const name of ['songs','practice']){
    const entry='./dist/'+name+'.js';
    const page=readFileSync(resolve(site,name+'.html'),'utf8');
    assert.ok(page.includes('src="'+entry+'?v='+version(entry)+'"'),name);
  }
  const workerVersion=version('./dist/sync-worker.js');
  assert.ok([...files].some(path=>path.startsWith('./dist/chunks/') && path.endsWith('.js') &&
    readFileSync(resolve(site,path),'utf8').includes(workerVersion)));
});

test('each page loads its scripts and styles from the site root or a project subdirectory',()=>{
  const home=readFileSync(resolve(site,'index.html'),'utf8');
  assert.match(home,/dist\/home\.js/);
  assert.doesNotMatch(home,/http-equiv="refresh"/i);
  for(const page of pages){
    const html=readFileSync(resolve(site,page+'.html'),'utf8');
    for(const [,asset] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
      for(const root of ['https://example.org/','https://example.org/Fretted/']){
        const url=new URL(asset,root+page+'.html');
        assert.ok(url.href.startsWith(root),page+' '+asset);
        url.search='';
        assert.ok(files.has('./'+url.href.slice(root.length)),page+' '+asset);
      }
    }
  }
});
