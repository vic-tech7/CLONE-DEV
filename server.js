const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,rooms=new Map(),FILES={'/':'index.html','/index.html':'index.html','/apex-dusk.html':'apex-dusk.html'};
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon','.json':'application/json'};
const serve=(req,res)=>{let f=FILES[req.url.split('?')[0]]||decodeURIComponent(req.url.split('?')[0]).slice(1);const full=path.join(__dirname,'public',f||'');
if(!f||f.includes('..')||f.includes('\0')||!fs.existsSync(full)||!fs.statSync(full).isFile()){res.writeHead(404);return res.end('Not found')}
res.writeHead(200,{'content-type':MIME[path.extname(full).toLowerCase()]||'application/octet-stream'});fs.createReadStream(full).on('error',()=>res.end()).pipe(res)};
const server=http.createServer(serve);
const frame=(data,op=1)=>{const b=Buffer.from(data),n=b.length,h=n<126?Buffer.from([128|op,n]):n<65536?Buffer.from([128|op,126,n>>8,n&255]):null;return h&&Buffer.concat([h,b])};
const send=(p,o)=>{if(!p.sock.destroyed&&p.sock.writableLength<1e6)p.sock.write(frame(JSON.stringify(o)))};
const str=(v,n)=>String(v??'').slice(0,n),num=v=>Math.max(-1e9,Math.min(1e9,+v||0));
const spot=()=>({x:30+Math.random()*300,y:50+Math.random()*340});
function message(p,d){if(!d||typeof d!=='object')return;
if(d.t==='join'&&!p.room){const code=str(d.room,12).toLowerCase().replace(/[^a-z0-9]/g,'');if(!code)return;let r=rooms.get(code);if(!r){if(rooms.size>=200)return p.sock.destroy();rooms.set(code,r={peers:new Map(),orb:spot()})}
if(r.peers.size>=8){send(p,{t:'full'});return p.sock.end()}p.room=code;p.data={n:str(d.n,16)||'Player',x:180,y:240,g:'Browsing',s:0,a:0};r.peers.set(p.id,p);return send(p,{t:'hi',id:p.id})}
const r=rooms.get(p.room);if(!r)return;
if(d.t==='me')Object.assign(p.data,{n:str(d.n,16)||'Player',x:num(d.x),y:num(d.y),g:str(d.g,24),s:num(d.s)});
if(d.t==='c'&&Date.now()-p.said>500){const m=str(d.m,200).trim();if(!m)return;p.said=Date.now();for(const q of r.peers.values())send(q,{t:'c',n:p.data.n,m})}}
server.on('upgrade',(req,sock)=>{const key=req.headers['sec-websocket-key'],origin=req.headers.origin;let same=true;try{if(origin)same=new URL(origin).host===req.headers.host}catch{same=false}
if(req.url!=='/ws'||!key||!same)return sock.destroy();
sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');
const p={id:crypto.randomBytes(6).toString('hex'),sock,said:0,seen:Date.now(),count:0};let buf=Buffer.alloc(0);
const ping=setInterval(()=>{p.count=0;if(Date.now()-p.seen>45000)return sock.destroy();sock.write(frame('',9))},15000);
sock.on('data',chunk=>{buf=Buffer.concat([buf,chunk]);while(buf.length>=6){const fin=buf[0]&128,op=buf[0]&15,masked=buf[1]&128;let n=buf[1]&127,o=2;if(n===126){if(buf.length<4)return;n=buf.readUInt16BE(2);o=4}
if(!fin||!masked||n===127||n>2048||++p.count>600)return sock.destroy();if(buf.length<o+4+n)return;const mask=buf.subarray(o,o+4),body=Buffer.from(buf.subarray(o+4,o+4+n));for(let i=0;i<n;i++)body[i]^=mask[i%4];buf=buf.subarray(o+4+n);p.seen=Date.now();
if(op===8)return sock.end(frame('',8));if(op===9)sock.write(frame(body,10));if(op===1){try{message(p,JSON.parse(body))}catch{}}}});
sock.on('error',()=>{});sock.on('end',()=>sock.end());sock.on('close',()=>{clearInterval(ping);const r=rooms.get(p.room);if(r){r.peers.delete(p.id);if(!r.peers.size)rooms.delete(p.room)}})});
setInterval(()=>{for(const r of rooms.values()){for(const p of r.peers.values())if(p.data.g==='Orb Arena'&&Math.hypot(p.data.x-r.orb.x,p.data.y-r.orb.y)<22){p.data.a++;r.orb=spot();break}
const pl={};for(const p of r.peers.values())pl[p.id]=p.data;for(const p of r.peers.values())send(p,{t:'st',pl,orb:r.orb})}},100);
server.listen(PORT,'0.0.0.0',()=>console.log('Alya.dev running on port '+PORT));
