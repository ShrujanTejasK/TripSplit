import {readFileSync,writeFileSync} from 'node:fs';
const read=path=>readFileSync(path,'utf8');
const api=read('worker/api.js');
const allocation=api.slice(api.indexOf('function check('),api.indexOf('function special('));
const room=read('room.html').replace('/* ROOM_FEATURES */',()=>allocation+'\n'+read('payment-qr.js')+'\n'+read('features.js'));
writeFileSync('worker/index.js','const home='+JSON.stringify(read('home.html'))+';\nconst roomPage='+JSON.stringify(room)+';\n'+api);
