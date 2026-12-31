import {createServer} from 'node:https';
import {watchBuild} from './lan-build.mjs';
import {readFileSync} from 'node:fs';
import {extname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {isIPv4} from 'node:net';

const host = process.argv[2];
if (!isIPv4(host) || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) throw Error('Enter a private LAN IP address');
const port = Number(process.env.PORT ?? 4173);
const files = [
  /^player\/(?:(?:index|practice|chords|learn|frets|ear|scales|songs|progress)\.html|(?:theme|practice|chords|learn|frets)\.css|fq(192|512)\.png|sw\.js|manifest\.webmanifest|beispiel-kapo\.gp)$/,
  /^(?:player\/)?dist\/[\w./-]+\.(?:js|mjs|wasm|webp|woff2|txt)$/,
  /^node_modules\/@coderline\/alphatab\/dist\/[\w./-]+\.(?:js|mjs|woff2?|otf|ttf|sf[23])$/
];
const lookup=await watchBuild(files);
const mime = {'.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain','.png':'image/png','.webmanifest':'application/manifest+json','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm'};
import {mkdtempSync,unlinkSync,rmdirSync} from "node:fs";
const dir = mkdtempSync("/tmp/guitar-tls-");
const key = dir+"/key.pem", cert = dir+"/cert.pem";
execFileSync("mkcert",["-key-file",key,"-cert-file",cert,host]);
const tls = {key:readFileSync(key),cert:readFileSync(cert)};
unlinkSync(key); unlinkSync(cert); rmdirSync(dir);
createServer(tls,(req,res)=>{
  const path = req.url.split('?')[0].slice(1);
  if (!path || path==='player') return res.writeHead(302,{Location:'/player/'}).end();
  const name = path==='player/' ? path+'index.html' : path;
  const file = lookup(name);
  if (!file) return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[extname(name)]??'application/octet-stream','Cache-Control':'no-store'});
  res.end(file);
}).listen(port,host,()=>console.log('https://'+host+':'+port+'/player/'));
