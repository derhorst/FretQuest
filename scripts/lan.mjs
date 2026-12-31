import {createServer} from 'node:https';
import {watchBuild} from './lan-build.mjs';
import {mkdtempSync,readFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {siteHandler} from './site.mjs';
import {execFileSync} from 'node:child_process';
import {isIPv4} from 'node:net';

const host = process.argv[2];
if (!isIPv4(host) || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) throw Error('Enter a private LAN IP address');
const port = Number(process.env.PORT ?? 4173);
const lookup=await watchBuild();
const dir = mkdtempSync("/tmp/guitar-tls-");
const key = dir+"/key.pem", cert = dir+"/cert.pem";
execFileSync("mkcert",["-key-file",key,"-cert-file",cert,host]);
const tls = {key:readFileSync(key),cert:readFileSync(cert)};
unlinkSync(key); unlinkSync(cert); rmdirSync(dir);
createServer(tls,siteHandler(lookup)).listen(port,host,()=>console.log('https://'+host+':'+port+'/'));
