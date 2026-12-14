function button(label,action){const b=node('button',label);b.type='button';b.onclick=action;return b}
function amountPrompt(label,max){const v=prompt(label,max===undefined?'':(max/100).toFixed(2));return v?Math.round(Number(v)*100):0}
function lineShare(b,i){const k=b.ids.indexOf(i);return k<0?0:b.parts?.[k]??(Math.floor(b.amount/b.ids.length)+Number(k<b.amount%b.ids.length))}
function personalSpend(history,me){
 return history.filter(e=>e.kind==='bill').reduce((sum,e)=>sum+lineShare(e,me),0)
}
function drawBudget(){
 const spend=personalSpend(state.history,state.me),limit=state.budget,hasLimit=Number.isSafeInteger(limit);
 const meter=el('budgetMeter');meter.hidden=!hasLimit;el('clearBudget').hidden=!hasLimit;
 el('budgetText').textContent='Your share so far: '+money(spend)+(hasLimit?' · '+money(Math.abs(limit-spend))+(limit>=spend?' left':' over budget'):'');
 if(hasLimit){meter.max=limit;meter.value=Math.min(spend,limit)}
 el('budgetForm').elements.limit.value=hasLimit?limit/100:'';
}
el('budgetForm').onsubmit=e=>{e.preventDefault();save({kind:'budget',limit:Math.round(Number(e.target.elements.limit.value)*100)})};
el('clearBudget').onclick=()=>save({kind:'budget',limit:null});
function features(){
 drawBudget();
 const name=i=>state.members[i].name,me=state.me;
 const checkout=el('checkout');checkout.replaceChildren(node('p',state.ready.filter(Boolean).length+' of '+state.members.length+' ready · '+(state.ready.every(Boolean)?'Trip checkout complete':'Collecting final bills')),button(state.ready[me]?'Reopen my checkout':'All my bills are in',()=>save({kind:'ready',on:!state.ready[me]})));
 checkout.append(button('Download my statement',downloadStatement));
 for(const e of state.since)checkout.append(node('small','Since your last checkout · '+e.title+' · '+(e.kind==='bill'?'your share '+money(lineShare(e,me)):'amount '+money(e.amount))+' · '+new Date(e.when.replace(' ','T')+'Z').toLocaleString()));
 for(const m of state.members){if(m.id===me)continue;const due=state.balances[m.id];const card=node('details','');card.append(node('summary',m.name+' · '+(due>0?'owes you ':due<0?'you owe ':'settled ')+money(Math.abs(due))));
 for(const b of state.history){if(b.actor!==me&&b.actor!==m.id)continue;const other=b.actor===me?m.id:me;if(!b.ids.includes(other))continue;const delta=lineShare(b,other)*(b.actor===me?1:-1)*(b.kind==='bill'?1:-1);card.append(node('small',b.title+' · '+(delta>=0?'+':'−')+money(Math.abs(delta))))}
 if(due<0&&m.upi&&!state.pending.some(t=>t.from===me&&t.to===m.id)){card.append(paymentOptions(m,-due))}
 const to=due>0?state.members[me]:m,from=due>0?m.id:me;
 if(due&&to.upi&&!state.pending.some(t=>t.from===from&&t.to===to.id))card.append(button('Show payment QR',()=>showPaymentQR(to,Math.abs(due))));
 checkout.append(card)}
 const payments=el('transfers');payments.replaceChildren();
 for(const t of state.pending){const r=node('article',name(t.from)+' → '+name(t.to)+' · '+money(t.amount)+' · awaiting confirmation');if(t.to===me)r.append(button('Received',()=>save({kind:'resolve',transfer:t.id,confirmed:true})));r.append(button('Clear pending',()=>save({kind:'resolve',transfer:t.id,confirmed:false})));payments.append(r)}
 for(const m of state.members){if(state.balances[m.id]>=0||state.pending.some(t=>t.from===me&&t.to===m.id))continue;payments.append(button('Mark sent to '+m.name,()=>{const amount=amountPrompt('How much did you send?',-state.balances[m.id]);if(amount)save({kind:'sent',to:m.id,amount})}))}
 if(!payments.childElementCount)payments.append(node('small','No outgoing or pending payments.'));
 const pool=el('pool');pool.replaceChildren(node('p','Pool remaining '+money(state.kitty)+' · My contribution less my funded shares '+money(state.credit)));
 if(me===0){const select=node('select','');select.setAttribute('aria-label','Contributor');state.members.forEach(m=>{const opt=node('option',m.name);opt.value=m.id;select.append(opt)});pool.append(select,button('Record contribution',()=>{const amount=amountPrompt('Amount actually contributed to the kitty (₹)');if(amount)save({kind:'advance',from:+select.value,amount})}));for(const b of state.history.filter(b=>b.actor===0&&b.kind==='bill'&&!b.funded&&b.amount<=state.kitty))pool.append(button('Use kitty for '+b.title+' · '+money(b.amount),()=>save({kind:'fund',bill:b.id})))}
 const diners=el('diners');if(!diners.children.length)for(const m of state.members){const l=node('label',''),c=node('input','');c.type='checkbox';c.checked=true;c.value=m.id;l.append(c,m.name);diners.append(l)}
 const plates=el('plates');plates.replaceChildren();
 for(const p of state.plates){const card=node('article','');card.style.display='block';card.append(node('b',p.title));const sum=p.lines.reduce((s,l)=>s+l.price,0),unclaimed=p.lines.filter(l=>!l.ids.length).reduce((s,l)=>s+l.price,0);
 card.append(node('p','Items '+money(sum)+' · Paid '+money(p.amount)+' · '+(sum>=p.amount?'Discount ':'Extra charges ')+money(Math.abs(sum-p.amount))+' · Unclaimed items '+money(unclaimed)));
 p.lines.forEach((l,i)=>{const row=node('p',l.name+' · '+money(l.price)+' · '+(l.ids.map(name).join(', ')||'Unclaimed')+' ');if(p.guests.includes(me))row.append(button(l.ids.includes(me)?'Unclaim':'Claim my share',()=>save({kind:'claim',plate:p.id,line:i,on:!l.ids.includes(me)})));card.append(row)});
 if(!unclaimed){const alloc=allocate(p);card.append(node('p',alloc.ids.map((id,i)=>name(id)+' '+money(alloc.parts[i])).join(' · ')))}
 if(p.owner===me){const post=button('Post checked split',()=>save({kind:'postPlate',plate:p.id}));post.disabled=!!unclaimed;card.append(post,button('Discard draft',()=>{if(confirm('Discard this unposted receipt?'))save({kind:'cancelPlate',plate:p.id})}))}plates.append(card)}
}
el('plateForm').onsubmit=e=>{e.preventDefault();const f=e.target.elements;const lines=f.items.value.trim().split(/\n/).map(row=>{const m=row.trim().match(/^(.+?)\s+(?:₹\s*)?(\d+(?:\.\d{1,2})?)$/);return m?{name:m[1],price:Math.round(+m[2]*100)}:null});if(lines.includes(null)){el('plateNote').textContent='Use one item per line, for example: Masala dosa 80';return}save({kind:'plate',place:f.place.value,title:f.description.value,amount:Math.round(f.actual.value*100),lines,guests:[...el('diners').querySelectorAll(':checked')].map(c=>+c.value)})};
el('photo').onchange=async e=>{const file=e.target.files[0];if(!file)return;const img=el('receiptImage');if(img.src)URL.revokeObjectURL(img.src);img.src=URL.createObjectURL(file);img.hidden=false;try{await img.decode();const detector=new TextDetector();const boxes=await detector.detect(img);const rows=boxes.map(x=>x.rawValue.trim()).filter(x=>/\s\d+(?:\.\d{1,2})?$/.test(x));if(!rows.length)throw Error();el('plateForm').elements.items.value=rows.join('\n');el('plateNote').textContent='Check the extracted dishes and remove totals before sharing.'}catch{el('plateNote').textContent='Read the photo above and enter the dishes and prices below. Automatic text reading is unavailable for this photo or browser.'}};

function personalStatement(s){
 const name=i=>s.members[i].name;
 const lines=[s.title+' — '+name(s.me),'Personal trip statement','Downloaded '+new Date().toLocaleString(),'','BALANCES'];
 for(const m of s.members){
  if(m.id===s.me)continue;
  const due=s.balances[m.id];
  lines.push(m.name+' · '+(due>0?'owes you '+money(due):due<0?'you owe '+money(-due):'settled'));
 }
 lines.push('','ACTIVITY');
 for(const e of [...s.history].reverse()){
  const time=new Date(e.when.replace(' ','T')+'Z').toLocaleString();
  const description=e.kind==='bill'?name(e.actor)+' paid '+money(e.amount)+' · your share '+money(lineShare(e,s.me)):name(e.ids[0])+' → '+name(e.actor)+' · '+money(e.amount);
  lines.push(time+' · '+e.title+(e.place?' · '+e.place:'')+' · '+description);
 }
 if(s.pending.length){
  lines.push('','AWAITING CONFIRMATION');
  for(const t of s.pending)lines.push(name(t.from)+' → '+name(t.to)+' · '+money(t.amount));
 }
 return lines.join('\n');
}
async function downloadStatement(){
 try{
  await call();
  const url=URL.createObjectURL(new Blob([personalStatement(state)],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='TripSplit-statement.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 }catch{el('status').textContent='Could not refresh the statement. Check your connection and retry.'}
}

function showPaymentQR(recipient,paise){
 const dialog=document.createElement('dialog'),canvas=document.createElement('canvas');

 const qr=new PaymentQR(-1,0);
 qr.addData(paymentURI(recipient,paise));qr.make();
 const cells=qr.getModuleCount(),scale=8;
 canvas.width=canvas.height=(cells+8)*scale;
 canvas.style.cssText='display:block;width:min(68vw,310px);height:auto;margin:12px auto;image-rendering:pixelated';
 canvas.setAttribute('aria-label','UPI payment QR for '+recipient.name);
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='black';for(let r=0;r<cells;r++)for(let c=0;c<cells;c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*scale,(r+4)*scale,scale,scale);
 dialog.append(node('h2','Pay '+money(paise)),node('p',recipient.name+' · '+recipient.upi),canvas,button('Close',()=>dialog.close()));
 dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal()
}

function paymentURI(recipient,paise){
 return 'upi://pay?'+new URLSearchParams({pa:recipient.upi.trim(),pn:recipient.name.trim(),am:(paise/100).toFixed(2),cu:'INR'}).toString().replaceAll('+','%20')
}
function paymentOptions(recipient,paise){
 const box=node('div',''),open=node('a','Open UPI app · '+money(paise));
 open.href=paymentURI(recipient,paise);
 const id=recipient.upi.trim(),copy=button('Copy UPI ID',async()=>{
   try{await navigator.clipboard.writeText(id);copy.textContent='UPI ID copied'}catch{prompt('Copy the receiving UPI ID',id)}
 });
 box.append(open,node('small',id),copy);
 return box
}

function editDetails(bill){
 const title=prompt('Expense description',bill.title);
 if(title===null)return;
 if(!title.trim()||title.trim().length>100){alert('Use a description of 1–100 characters.');return}
 const place=prompt('Place (optional)',bill.place||'');
 if(place===null)return;
 if(place.trim().length>100){alert('Use a place of up to 100 characters.');return}
 if(title.trim()===bill.title&&place.trim()===(bill.place||''))return;
 save({kind:'editDetails',bill:bill.id,title:title.trim(),place:place.trim(),previousTitle:bill.title,previousPlace:bill.place||''})
}
