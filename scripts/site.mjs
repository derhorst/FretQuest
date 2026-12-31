import {extname} from 'node:path';

const types={
  '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.wasm':'application/wasm','.webmanifest':'application/manifest+json',
  '.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png',
  '.woff':'font/woff','.woff2':'font/woff2','.otf':'font/otf','.eot':'application/vnd.ms-fontobject',
  '.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'
};

// Both servers expose build artifacts only. Never resolve requests against the repository.
export function siteHandler(lookup){
  return async (request,response)=>{
    try{
      const path=decodeURIComponent(request.url.split('?')[0]);
      const name=path==='/'?'index.html':path.slice(1);
      if(name.startsWith('/')||!/^[\w./-]+$/.test(name)||name.split('/').includes('..')){
        response.writeHead(400).end();
        return;
      }
      const bytes=await lookup(name);
      if(!bytes){response.writeHead(404).end();return;}
      response.writeHead(200,{
        'Content-Type':types[extname(name)]??'application/octet-stream',
        'Cache-Control':'no-store'
      }).end(bytes);
    }catch(error){
      response.writeHead(error instanceof URIError?400:error.code==='ENOENT'||error.code==='EISDIR'?404:500).end();
    }
  };
}
