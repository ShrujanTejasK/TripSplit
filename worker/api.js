const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>Response.json(data,{status,headers});
function view(room,me){
 const balances=room.members.map(()=>0),history=[];
 for(const entry of room.entries){
  const {actor,ids,kind,amount}=entry;
  if(actor!==me&&!ids.includes(me))continue;
  history.unshift(entry);
  ids.forEach((person,index)=>{
   const part=(entry.parts?.[index]??(Math.floor(amount/ids.length)+Number(index<amount%ids.length)))*(kind==='received'||kind==='advance'?-1:1);
   if(actor===me&&person!==me)balances[person]+=part;
   if(person===me&&actor!==me)balances[actor]-=part
  })
 }
 const pool=kitty(room),marker=room.ready?.[me];
 return {title:room.title,me,balances,history,budget:room.members[me].budget??null,kitty:pool.total,credit:pool.credits[me],ready:room.members.map((_,i)=>room.ready?.[i]?.current||false),since:marker?room.entries.slice(marker.index).filter(e=>e.actor===me||e.ids.includes(me)):[],pending:(room.transfers||[]).filter(t=>t.from===me||t.to===me),plates:(room.plates||[]).filter(p=>p.guests.includes(me)||p.owner===me),members:room.members.map(({name,upi},id)=>({id,name,upi}))}
}
function kitty(room){
 const credits=room.members.map(()=>0);
 for(const e of room.entries){
  if(e.kind==='advance')credits[e.ids[0]]+=e.amount;
  if(e.funded)e.ids.forEach((i,k)=>credits[i]-=e.parts?.[k]??(Math.floor(e.amount/e.ids.length)+Number(k<e.amount%e.ids.length)));
 }
 return {credits,total:credits.reduce((a,b)=>a+b,0)}
}
function check(ok,message){if(!ok)throw Error(message)}
function allocate(plate){
 const weights=new Map();
 for(const line of plate.lines){
  check(line.ids.length,'Some dishes are still unclaimed.');
  [...line.ids].sort((a,b)=>a-b).forEach((id,k)=>weights.set(id,(weights.get(id)||0)+Math.floor(line.price/line.ids.length)+Number(k<line.price%line.ids.length)));
 }
 const ids=[...weights.keys()].sort((a,b)=>a-b),total=plate.lines.reduce((s,l)=>s+l.price,0);
 const products=ids.map(i=>BigInt(weights.get(i))*BigInt(plate.amount)),parts=products.map(x=>Number(x/BigInt(total)));
 const order=products.map((x,i)=>[Number(x%BigInt(total)),i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]);
 const left=plate.amount-parts.reduce((a,b)=>a+b,0);
 order.slice(0,left).forEach(([,i])=>parts[i]++);return {ids,parts}
}
function special(g,me,d){
 const person=i=>Number.isInteger(i)&&i>=0&&i<g.members.length,amt=n=>Number.isSafeInteger(n)&&n>0&&n<=999999900;
 const add=(entry)=>g.entries.push({...entry,when:now(),id:d.id,actor:me});
 g.ready??={};g.transfers??=[];g.plates??=[];
 if(d.kind==='ready'){check(!d.on||!g.plates.some(p=>p.owner===me||p.guests.includes(me)),'Finish or cancel your open receipt first.');g.ready[me]={current:!!d.on,index:g.entries.length};return}
 if(d.kind==='advance'){check(me===0&&person(d.from)&&amt(d.amount),'Organizer must record the actual contribution.');add({kind:'advance',title:'Kitty contribution',ids:[d.from],amount:d.amount});return}
 if(d.kind==='fund'){const e=g.entries.find(x=>x.id===d.bill&&x.actor===0&&x.kind==='bill');check(me===0&&e&&!e.funded&&kitty(g).total>=e.amount,'Select an organizer bill covered by the kitty.');e.funded=true;return}
 if(d.kind==='sent'){const amount=-view(g,me).balances[d.to];check(person(d.to)&&amt(d.amount)&&amount>=d.amount&&!g.transfers.some(t=>t.from===me&&t.to===d.to),'Check the balance or resolve the pending transfer.');g.transfers.push({id:d.id,from:me,to:d.to,amount:d.amount});return}
 if(d.kind==='resolve'){const t=g.transfers.find(x=>x.id===d.transfer);check(t&&(t.to===me||(!d.confirmed&&t.from===me)),'Only the recipient can confirm.');if(d.confirmed)add({kind:'received',title:'Confirmed repayment',ids:[t.from],amount:t.amount});g.transfers=g.transfers.filter(x=>x!==t);return}
 if(d.kind==='plate'){check(validText(d.title,100)&&amt(d.amount)&&Array.isArray(d.lines)&&d.lines.length>0&&d.lines.length<=100&&d.lines.every(l=>validText(l.name,80)&&amt(l.price)),'Enter each dish and a positive price.');check(Array.isArray(d.guests)&&d.guests.length&&d.guests.every(person),'Choose the diners.');g.plates.push({place:d.place?.trim(),id:d.id,title:d.title,owner:me,guests:[...new Set(d.guests)],amount:d.amount,lines:d.lines.map(l=>({name:l.name,price:l.price,ids:[]}))});return}
 const p=g.plates.find(x=>x.id===d.plate);
 if(d.kind==='claim'){check(p&&p.guests.includes(me)&&Number.isInteger(d.line)&&p.lines[d.line],'Choose an available dish.');const l=p.lines[d.line];l.ids=l.ids.filter(i=>i!==me);if(d.on)l.ids.push(me);return}
 check(p&&p.owner===me,'Only the receipt owner can finish this.');if(d.kind==='postPlate'){const split=allocate(p);add({kind:'bill',place:p.place,title:p.title,amount:p.amount,...split,lines:p.lines})}else check(d.kind==='cancelPlate','Unknown action.');
 g.plates=g.plates.filter(x=>x!==p)
}
const validText=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max;
const now=()=>new Date().toISOString().slice(0,19).replace('T',' ');
export default {async fetch(req,env){
 const {pathname,origin}=new URL(req.url);
 if(req.method==='GET'&&(pathname==='/'||/^\/r\/[a-f0-9-]{36}$/.test(pathname)))return new Response(pathname==='/'?home:roomPage,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
 let d;
 if(req.method==='POST'){
  if(req.headers.get('Origin')!==origin||!req.headers.get('Content-Type')?.includes('application/json'))return reply({error:'Invalid request'},403);
  const raw=await req.text();if(raw.length>16000)return reply({error:'Request too large'},413);
  try{d=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
  if(!d||typeof d!=='object')return reply({error:'Invalid request'},400);
 }else if(req.method!=='GET')return reply({},405);
 if(pathname==='/manage'&&d){
  if(!validText(d.title,80)||!Array.isArray(d.names)||d.names.length<2||d.names.length>50||!d.names.every(n=>validText(n,40))||(d.seed&&d.names.length!==4))return reply({error:'Check the group and member names'},400);
  const id=crypto.randomUUID(),members=d.names.map(name=>({name:name.trim(),upi:'',key:crypto.randomUUID()+crypto.randomUUID()}));
  const entries=d.seed?[['Team registration',50000],['Train tickets',36000]].map(([title,amount])=>({id:crypto.randomUUID(),title,amount,ids:[0,1,2,3],kind:'bill',actor:0,when:now()})):[];
  await env.BUCKET.put('groups/'+id,JSON.stringify({title:d.title,members,entries}));
  return reply({title:d.title,members:members.map(m=>({name:m.name,url:origin+'/r/'+id+'#'+m.key}))})
 }
 const match=pathname.match(/^\/api\/([a-f0-9-]{36})$/);if(!match)return reply({},404);
 const key='groups/'+match[1],object=await env.BUCKET.get(key);if(!object)return reply({error:'Unknown group'},404);
 const group=await object.json(),me=group.members.findIndex(m=>req.headers.get('Authorization')==='Bearer '+m.key);
 if(me<0)return reply({error:'Use your personal invite link'},403);
 if(!d)return reply(view(group,me));
 if(!validText(d.id,64))return reply({error:'Missing action ID'},400);
 const action=me+':'+d.id;
 if(group.actions?.includes(action))return reply(view(group,me));
 const previous=group.entries.length;
 if(['bill','plate'].includes(d.kind)&&d.place!==undefined&&(typeof d.place!=='string'||d.place.length>100))return reply({error:'Use a place of up to 100 characters.'},400);
 if(d.kind==='editDetails'){
  const entry=group.entries.find(e=>e.id===d.bill&&e.actor===me&&e.kind==='bill');
  if(!entry||!validText(d.title,100)||typeof d.place!=='string'||d.place.length>100)return reply({error:'Check the expense and its details.'},400);
  if(entry.title!==d.previousTitle||(entry.place||'')!==d.previousPlace)return reply({error:'This bill was updated. Refresh before editing.'},409);
  entry.title=d.title.trim();entry.place=d.place.trim();
 }else if(d.kind==='budget'){
  if(d.limit!==null&&(!Number.isSafeInteger(d.limit)||d.limit<=0||d.limit>999999900))return reply({error:'Enter a positive budget.'},400);
  group.members[me].budget=d.limit;
 }else if(!['profile','bill','received'].includes(d.kind)){
  try{special(group,me,d)}catch(e){return reply({error:e.message},400)}
 }else if(d.kind==='profile'){
  if(!validText(d.name,40)||typeof d.upi!=='string'||d.upi.length>120)return reply({error:'Check your profile'},400);
  Object.assign(group.members[me],{name:d.name.trim(),upi:d.upi.trim()})
 }else{
  if(!['bill','received'].includes(d.kind)||!validText(d.title,100)||!validText(d.id,64)||!Number.isSafeInteger(d.amount)||d.amount<=0||d.amount>999999900||!Array.isArray(d.ids)||!d.ids.length||new Set(d.ids).size!==d.ids.length||d.ids.some(i=>!Number.isInteger(i)||!group.members[i]))return reply({error:'Check your bill details'},400);
  if(group.entries.some(e=>e.id===d.id&&e.actor===me))return reply(view(group,me));
  if(d.kind==='received'&&(d.ids.length!==1||view(group,me).balances[d.ids[0]]<d.amount))return reply({error:'Repayment exceeds balance'},400);
  if(d.kind==='received'&&group.transfers?.some(t=>t.to===me&&t.from===d.ids[0]))return reply({error:'Confirm the pending transfer instead.'},400);
  group.entries.push({place:d.kind==='bill'?d.place?.trim():undefined,kind:d.kind,title:d.title,amount:d.amount,ids:d.ids,id:d.id,actor:me,when:now()})
 }
 if(d.kind==='plate'||(group.entries.length>previous&&['advance','bill'].includes(group.entries.at(-1).kind))){
  const affected=d.kind==='plate'?[me,...d.guests]:[me,...group.entries.at(-1).ids];
  for(const i of affected)if(group.ready?.[i])group.ready[i].current=false;
 }
 (group.actions??=[]).push(action);
 const saved=await env.BUCKET.put(key,JSON.stringify(group),{onlyIf:{etagMatches:object.etag}});
 return saved?reply(view(group,me)):reply({error:'Another member just saved. Refresh and retry.'},409)
}}
