// Build an allow-listed static site, including when hosted under /repository/.
import {rmSync,cpSync, mkdirSync, writeFileSync, readdirSync} from 'node:fs';
const out='pages-dist';
// Never carry stale files into a deployment.
rmSync(out,{recursive:true,force:true});
mkdirSync(out,{recursive:true});
writeFileSync(out+'/.nojekyll','');
writeFileSync(out+'/index.html','<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./player/"><a href="./player/">FretQuest</a>');
function copy(path){
  cpSync(path,out+'/'+path,{recursive:true,filter:name=>!name.endsWith('.map')});
}
for(const name of ['dist','player/dist','player/theme.css','player/index.html']) copy(name);
copy('player/songs.html');
copy('player/progress.html');
for(const file of ['manifest.webmanifest','sw.js','fq192.png','fq512.png'])copy('player/'+file);
copy('player/scales.html');
copy('player/ear.html');
for(const page of ['chords','frets','practice','learn']){
  copy('player/'+page+'.html');
  copy('player/'+page+'.css');
}
const alpha='node_modules/@coderline/alphatab/';
for(const name of readdirSync(alpha)) if(/^license/i.test(name)) copy(alpha+name);
for(const name of readdirSync(alpha+'dist')){
  if(['font','soundfont'].includes(name)) copy(alpha+'dist/'+name);
}
cpSync('node_modules/svelte/LICENSE.md',out+'/svelte-license.md');
