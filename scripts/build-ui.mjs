import {copyFile,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import wabt from 'wabt';
import {build} from 'esbuild';
import {compile} from 'svelte/compiler';

// Local, LAN and Pages all serve the same allow-listed site.
const site='pages-dist';
const outdir=site+'/dist';
await rm(site,{recursive:true,force:true});
await mkdir(outdir,{recursive:true});
await writeFile(site+'/.nojekyll','');

async function copy(source,target){
  const destination=join(site,target);
  await mkdir(dirname(destination),{recursive:true});
  await copyFile(source,destination);
}

for(const file of await readdir('public')){
  if(/\.(html|css|webmanifest)$|^(sw\.js|fq(192|512)\.png)$/.test(file))await copy('public/'+file,file);
}
for(const name of ['studio.webp','mark.svg']){
  await copy('public/assets/'+name,'assets/'+name);
}
await copy('node_modules/svelte/LICENSE.md','svelte-license.md');

// Keep the layout expected by alphaTab's module workers and include font and sample licenses.
const alpha='node_modules/@coderline/alphatab/';
await copy(alpha+'LICENSE','alphatab-license.txt');
for(const module of ['alphaTab','alphaTab.worker','alphaTab.worklet']){
  await copy(alpha+'dist/'+module+'.mjs','dist/notation/'+module+'.mjs');
}
// Share the chord layout between the worker and the synchronous renderer.
// Keep the upstream module intact next to the adapter.
await copy(alpha+'dist/alphaTab.core.mjs','dist/notation/alphaTab.engine.mjs');
await build({
  entryPoints:['src/notation/chord-layout.ts'],outfile:outdir+'/notation/alphaTab.core.mjs',
  bundle:true,format:'esm',target:'es2022',
  alias:{'@coderline/alphatab':'./alphaTab.engine.mjs'},external:['./alphaTab.engine.mjs']
});
for(const dir of ['font','soundfont']){
  for(const name of await readdir(alpha+'dist/'+dir)){
    if(dir==='soundfont'&&!name.startsWith('default'))continue;
    await copy(alpha+'dist/'+dir+'/'+name,'dist/notation/'+dir+'/'+name);
  }
}

const wasm=await wabt();
const spectrum=wasm.parseWat('spectrum.wat',await readFile('src/sync/spectrum.wat','utf8'));
spectrum.validate();
await writeFile(outdir+'/spectrum.wasm',spectrum.toBinary({}).buffer);
spectrum.destroy();

const origin=process.env.FRETTED_COMMUNITY_ORIGIN??'';
if(origin&&(new URL(origin).origin!==origin||!origin.startsWith('https://')))
  throw Error('FRETTED_COMMUNITY_ORIGIN must be an HTTPS origin without a path.');
const browser={outdir,bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true};
await build({...browser,entryPoints:{'sync-worker':'src/sync/analysis-worker.ts'}});
await build({
  ...browser,
  define:{COMMUNITY_ORIGIN:JSON.stringify(origin)},
  entryPoints:(await readdir('src/entries')).filter(file=>file.endsWith('.ts')).map(file=>'src/entries/'+file),
  splitting:true,chunkNames:'chunks/[hash]',external:['@coderline/alphatab'],
  plugins:[{
    name:'svelte',
    setup(builder){
      builder.onLoad({filter:/\.svelte$/},async ({path})=>{
        const {js,warnings}=compile(await readFile(path,'utf8'),{
          filename:path,generate:'client',css:'injected'
        });
        for(const warning of warnings)console.warn(warning.message);
        return {contents:js.code,loader:'js'};
      });
    }
  }]
});

// Never cache user data. All URLs are relative to the deployed service worker.
const files=(await readdir(site,{recursive:true})).map(file=>file.replaceAll('\\','/'))
  .filter(file=>file!=='sw.js' && /\.(html|css|webmanifest|png|js|mjs|wasm|webp|svg|woff2?|otf|sf3)$/.test(file))
  .sort();
const digest=createHash('sha256');
for(const file of [...files,'sw.js'])digest.update(file).update(await readFile(join(site,file)));
const manifest={version:digest.digest('hex').slice(0,20),files:files.map(file=>'./'+file)};
await writeFile(outdir+'/offline-list.js','self.manifest='+JSON.stringify(manifest)+';\n');
