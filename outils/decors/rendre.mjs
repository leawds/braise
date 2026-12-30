// node rendre.mjs <msedge> <sortie> <largeur> [SCENES,...]
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
const [,,edge,out,w,list]=process.argv;fs.mkdirSync(out,{recursive:true});const here=import.meta.dirname;
const S=(list||'CAMA,ISAT,PFEL,IMED,BIO_INF,CMM,AMRV,MP,PFE').split(',');let next;
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');if(q.method==='POST'){const b=[];q.on('data',d=>b.push(d)).on('end',()=>{const n=path.basename(u.searchParams.get('n')),d=Buffer.concat(b);if(n==='done0')console.log('gpu',String(d));else if(n==='done'){console.log(String(d));if(String(d).startsWith('ERR'))next?.();}else if(n==='fini'){next?.();}else fs.writeFileSync(path.join(out,n),d);r.end();});return;}
 r.setHeader('content-type','text/html');r.end(fs.readFileSync(path.join(here,'rendu.html')));}).listen(0,'127.0.0.1',async()=>{const p=srv.address().port;
 const t=Date.now();const c=spawn(edge,['--headless=new','--no-first-run','--enable-gpu','--ignore-gpu-blocklist','--use-angle='+(process.env.ANGLE||'vulkan'),'--user-data-dir='+path.resolve(out,'../prof'+Date.now()),`http://127.0.0.1:${p}/?s=${S}&w=${w}`],{stdio:'ignore'});
 await Promise.race([new Promise(r=>next=r),new Promise(r=>setTimeout(()=>{console.log('TIMEOUT');r();},+process.env.TMAX||50000))]);c.kill();console.log(((Date.now()-t)/1000).toFixed(1)+'s');
 process.exit();});
