import {readFile,rm} from 'node:fs/promises';
import {build} from 'esbuild';
import {compile} from 'svelte/compiler';

// Keep the same static entry URLs as the TypeScript pages during migration.
await rm('player/dist/ui-chunks',{recursive:true,force:true});
await build({
  splitting:true, chunkNames:'ui-chunks/[hash]',
  entryPoints: ['home','scales','songs','language','learn','frets','chords','player','practice'].map(page => 'player/ui/'+page+'.ts'),
  outdir:'player/dist', bundle:true, format:'esm', platform:'browser',
  target:'es2022', minify:true, conditions:['browser'], external:['fretquest','@coderline/alphatab','music-metadata','midi-file','@noble/hashes/sha2.js'],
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
