import {copyFile,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import wabt from 'wabt';
import {build} from 'esbuild';
import {compile} from 'svelte/compiler';

// Compile only browser entry points. TypeScript checks the sources separately.
// Clear generated bundles so a renamed module cannot leak into Pages or the offline cache.
await rm('player/dist',{recursive:true,force:true});
await mkdir('player/dist',{recursive:true});
const wasm = await wabt();
const spectrum = wasm.parseWat('spectrum.wat',await readFile('player/spectrum.wat','utf8'));
spectrum.validate();
await writeFile('player/dist/spectrum.wasm',spectrum.toBinary({}).buffer);
spectrum.destroy();

// Standalone worker and import-map dependencies must not rely on the Svelte runtime.
await build({
  entryPoints:{
    'sync-worker':'player/src/sync/analysis-worker.ts',
    'audio-tags':'player/audio-tags.mjs',
    'midi-reader':'player/midi-reader.mjs',
    'file-hash':'player/file-hash.mjs'
  },
  outdir:'player/dist',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true
});


await build({
  splitting:true, chunkNames:'ui-chunks/[hash]',
  entryPoints: ['home','progress','scales','songs','language','learn','frets','chords','player','practice'].map(page => 'player/ui/'+page+'.ts'),
  outdir:'player/dist', bundle:true, format:'esm', platform:'browser',
  target:'es2022', minify:true, conditions:['browser'], external:['fretted','@coderline/alphatab','music-metadata','midi-file','@noble/hashes/sha2.js'],
  plugins:[{
    name:'svelte',
    setup(builder){
      builder.onLoad({filter:/\.svelte$/},async ({path})=>{
        const {js,warnings}=compile(await readFile(path,'utf8'),{
          filename:path,generate:'client',css:'injected'
        });
        for(const warning of warnings) console.warn(warning.message);
        return {contents:js.code,loader:'js'};
      });
    }
  }]
});

// Bundle the local typefaces, licenses and studio photography for every target.
await mkdir('player/dist/assets',{recursive:true});
for(const name of ['studio.webp','dm-sans.woff2','newsreader.woff2','dm-sans-OFL.txt','newsreader-OFL.txt']){
  await copyFile('player/assets/'+name,'player/dist/assets/'+name);
}

// Worker modules must live inside the PWA scope, including their relative imports.
await mkdir('player/dist/notation',{recursive:true});
for(const name of ['alphaTab','alphaTab.worker','alphaTab.worklet','alphaTab.core']){
  await copyFile('node_modules/@coderline/alphatab/dist/'+name+'.mjs','player/dist/notation/'+name+'.mjs');
}
// Generate a self-contained offline asset list for both the dev server and Pages.
const files=[];
for(const dir of ['player','dist','player/dist','node_modules/@coderline/alphatab/dist']){
  for(const path of await readdir(dir,{recursive:dir!=='player'})){
    if(dir==='player'?!/\.(html|css|webmanifest)$|^fq(192|512)\.png$/.test(path):
      dir==='node_modules/@coderline/alphatab/dist'?!/^(font\/Bravura\.(woff2?|otf)|soundfont\/default\.sf3)$/.test(path):
      !/\.(js|mjs|wasm|webp|woff2)$/.test(path)||path==='offline-list.js')continue;
    files.push(dir+'/'+path);
  }
}
const digest=createHash('sha256');
for(const file of [...files.sort(),'player/sw.js'])digest.update(file).update(await readFile(file));
const manifest={version:digest.digest('hex').slice(0,20),files:files.map(f=>f.startsWith('player/')?'./'+f.slice(7):'../'+f)};
await writeFile('player/dist/offline-list.js','self.manifest='+JSON.stringify(manifest)+';\n');
