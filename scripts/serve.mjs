import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {siteHandler} from './site.mjs';

const port=Number(process.argv[2]??process.env.PORT??4173);
const lookup=name=>readFile(new URL('../pages-dist/'+name,import.meta.url));
createServer(siteHandler(lookup)).listen(port,'127.0.0.1',()=>{
  console.log('Fretted: http://localhost:'+port+'/');
});
