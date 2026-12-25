(function(){
var $=function(s){return document.querySelector(s)},esc=function(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
function ls(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}}
function sv(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}

/* Theme */
var th=ls('wh-theme',null);if(th)document.documentElement.setAttribute('data-theme',th);
$('#tb').onclick=function(){var d=document.documentElement.getAttribute('data-theme');if(!d)d=matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';d=d==='dark'?'light':'dark';document.documentElement.setAttribute('data-theme',d);sv('wh-theme',d)};
$('#menu').onclick=function(){var o=$('#mm').classList.toggle('open');this.setAttribute('aria-expanded',o)};
$('#mm').onclick=function(e){if(e.target.tagName==='A')$('#mm').classList.remove('open')};
$('#yr').textContent=new Date().getFullYear();
document.querySelectorAll('[data-n]').forEach(function(el){var n=+el.dataset.n,i=0,t=setInterval(function(){el.textContent=++i;if(i>=n)clearInterval(t)},120)});

/* Dialogs */
function openD(id){$(id).classList.add('open');var f=$(id).querySelector('input');if(f)setTimeout(function(){f.focus()},50)}
function closeD(){document.querySelectorAll('.dlg').forEach(function(d){d.classList.remove('open')})}
document.querySelectorAll('[data-close]').forEach(function(b){b.onclick=closeD});
document.querySelectorAll('.dlg').forEach(function(d){d.onclick=function(e){if(e.target===d)closeD()}});
document.addEventListener('keydown',function(e){if(e.key==='Escape')closeD();if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openD('#sd')}});
$('#sb').onclick=function(){openD('#sd')};

/* Auth (demo, browser only) */
var reg=false;
function setMode(r){reg=r;$('#at').textContent=r?'Create account':'Sign in';$('#as').textContent=r?'Create account':'Sign in';$('#nl').hidden=!r;$('#sw').textContent=r?'Already registered?':'New here?';$('#at2').textContent=r?'Sign in':'Create an account';$('#am').textContent=''}
$('#at2').onclick=function(e){e.preventDefault();setMode(!reg)};
$('#si').onclick=function(){setMode(false);openD('#ad')};
function showUser(){var u=ls('wh-session',null);$('#chip').classList.toggle('on',!!u);$('#si').style.display=u?'none':'';if(u){$('#em').textContent=u.name;$('#av').textContent=u.name.charAt(0).toUpperCase()}}
$('#af').onsubmit=function(e){e.preventDefault();var em=$('#ae').value.trim().toLowerCase(),pw=$('#ap').value,nm=$('#an').value.trim(),users=ls('wh-users',[]),m=$('#am');
 if(!/^\S+@\S+\.\S+$/.test(em)){m.textContent='Enter a valid email address.';return}
 if(pw.length<6){m.textContent='Password must be at least 6 characters.';return}
 var f=users.filter(function(u){return u.e===em})[0];
 if(reg){if(!nm){m.textContent='Please enter your name.';return}if(f){m.textContent='That email is already registered.';return}users.push({e:em,p:pw,n:nm});sv('wh-users',users);f={n:nm,p:pw}}
 else if(!f||f.p!==pw){m.textContent='Incorrect email or password.';return}
 sv('wh-session',{name:f.n,email:em});showUser();closeD();$('#af').reset()};
$('#so').onclick=function(){try{localStorage.removeItem('wh-session')}catch(e){}showUser()};
showUser();

/* Data */
var bins=[{n:'5th Cross Junction',t:'Wet',f:72,r:1.6},{n:'Ward Park Gate',t:'Dry',f:41,r:1},{n:'Market Road',t:'Wet',f:90,r:2.2},{n:'12th Main Corner',t:'Plastic',f:58,r:1.2},{n:'Community Centre',t:'Dry',f:25,r:.8},{n:'Bus Stop, Kanakapura Rd',t:'Mixed',f:80,r:1.9},{n:'Ward Office Lane',t:'Hazardous',f:33,r:.5},{n:'Temple Street',t:'Wet',f:66,r:1.4}];
var trucks=[{n:'Wet waste truck',id:'KA-01-AB-1234',route:[2,0,7],i:0,p:35},{n:'Dry & plastic truck',id:'KA-01-CD-5678',route:[3,1,4],i:0,p:60},{n:'Mixed & hazardous van',id:'KA-01-EF-9012',route:[5,6],i:0,p:10}];
var week=[['Mon',[1.2,.8,.4]],['Tue',[1.4,.7,.5]],['Wed',[1.1,.9,.3]],['Thu',[1.5,.8,.6]],['Fri',[1.3,1,.5]],['Sat',[1.8,.6,.7]],['Sun',[.9,.4,.2]]];
var coll=4.2,paused=false,timer;
function st(f){return f<60?['ok','Normal']:f<85?['filling','Filling']:f<95?['full','Almost full']:['overflow','Overflow risk']}
function col(f){return{ok:'#1f9d55',filling:'#d99a00',full:'#e8590c',overflow:'#d62839'}[st(f)[0]]}

/* Reports */
var STEPS=['Submitted','Acknowledged','Crew dispatched','Resolved'],reports=ls('wh-reports',[]);
if(!reports.length)reports=[{id:'WM-1001',type:'Illegal dumping',loc:'Temple Street',desc:'Construction debris dumped near the corner.',at:Date.now()-36e5,votes:6,s:3,log:[{by:'Marshal Shreyank',a:'Issue cleared and resolved',t:Date.now()-18e5}]},{id:'WM-1002',type:'Overflowing bin',loc:'Market Road',desc:'Bin overflowing since morning.',at:Date.now()-4e4,votes:3,s:0,log:[]}];
function stg(r){return r.s!=null?r.s:Math.min(3,Math.floor((Date.now()-r.at)/45000))}
function ago(t){var m=Math.max(0,Math.round((Date.now()-t)/6e4));return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' h ago'}

function rKpi(){var a=Math.round(bins.reduce(function(s,b){return s+b.f},0)/bins.length),nd=bins.filter(function(b){return b.f>=85}).length,op=reports.filter(function(r){return stg(r)<3}).length;
 $('#kp').innerHTML='<div><strong>'+bins.length+'</strong><span>Smart bins online</span></div><div class="'+(nd?'al':'')+'"><strong>'+nd+'</strong><span>Need collection now</span></div><div><strong>'+a+'%</strong><span>Average fill level</span></div><div><strong>'+coll.toFixed(1)+' t</strong><span>Collected today</span></div><div><strong>'+op+'</strong><span>Open citizen reports</span></div>';$('#oc').textContent=op+' open'}
function rBins(){var q=$('#fq').value.trim().toLowerCase(),t=$('#ft').value,s=$('#fs').value;
 var l=bins.map(function(b,i){return{b:b,i:i}}).filter(function(o){return(!q||o.b.n.toLowerCase().indexOf(q)>-1)&&(!t||o.b.t===t)&&(!s||st(o.b.f)[0]===s)});
 $('#bins').innerHTML=l.length?l.map(function(o){var b=o.b,s=st(b.f),f=Math.round(b.f);return'<div class="bin"><header><strong>'+esc(b.n)+'</strong><span class="pl s-'+s[0]+'">'+s[1]+'</span></header><small>'+b.t+' waste · bin #'+(o.i+1)+'</small><div class="mt" role="progressbar" aria-valuenow="'+f+'" aria-valuemin="0" aria-valuemax="100"><b style="width:'+f+'%;background:'+col(b.f)+'"></b></div><div class="rw"><strong>'+f+'% full</strong><button class="lk" data-rep="'+o.i+'">Report issue</button></div></div>'}).join(''):'<p class="mu">No bins match these filters.</p>'}
function rTrk(){$('#trk').innerHTML=trucks.map(function(t){var b=bins[t.route[t.i]],eta=Math.max(1,Math.round((100-t.p)*.15));return'<div class="tr"><div class="rw"><strong>'+t.n+'</strong><small class="mu">'+t.id+'</small></div><small class="mu">Heading to '+esc(b.n)+' · ETA ~'+eta+' min</small><div class="mt"><b style="width:'+Math.round(t.p)+'%;background:#0d6efd"></b></div></div>'}).join('')}
function rCh(){var cs=['#1f9d55','#0d6efd','#d99a00'];$('#ch').innerHTML=week.map(function(d){var T=d[1].reduce(function(a,b){return a+b},0);return'<div title="'+d[0]+': '+T.toFixed(1)+' t"><span style="height:'+T/4.5*100+'%">'+d[1].map(function(v,i){return'<i style="height:'+v/T*100+'%;background:'+cs[i]+'"></i>'}).join('')+'</span>'+d[0]+'</div>'}).join('')}
function rRep(){$('#rp').innerHTML=reports.slice().sort(function(a,b){return b.at-a.at}).map(function(r){var s=stg(r);return'<li><div class="rw"><strong>'+esc(r.type)+' · '+esc(r.loc)+(r.ward?' · '+esc(r.ward):'')+'</strong><small class="mu">'+esc(r.id)+'</small></div><div class="mu">'+esc(r.desc)+'</div>'+media(r)+'<div class="sp">'+[0,1,2,3].map(function(i){return'<i class="'+(i<=s?'on':'')+'"></i>'}).join('')+'</div><div class="mu" style="font-size:.8rem">'+(r.log&&r.log.length?'Last action: '+esc(r.log[r.log.length-1].by)+' — '+esc(r.log[r.log.length-1].a):'Awaiting officer action')+'</div><div class="rw"><span><b>'+STEPS[s]+'</b> · '+ago(r.at)+'</span><button class="lk" data-vote="'+esc(r.id)+'">I see this too ('+(r.votes||0)+')</button></div></li>'}).join('')}
function refresh(){rKpi();rBins();rTrk();rRep();$('#up').textContent='Last updated '+new Date().toLocaleTimeString();updMap();badge()}
function tick(){bins.forEach(function(b){b.f=Math.min(100,b.f+b.r*(.5+Math.random()))});trucks.forEach(function(t){t.p+=4+Math.random()*5;if(t.p>=100){var b=bins[t.route[t.i]];if(b.f>20)coll+=.1+Math.random()*.2;b.f=3+Math.random()*5;t.i=(t.i+1)%t.route.length;t.p=0}});refresh()}

['#fq','#ft','#fs'].forEach(function(s){$(s).oninput=rBins});
$('#bins').onclick=function(e){var i=e.target.dataset.rep;if(i==null)return;$('#rl').value=bins[i].n;$('#rt').value='Overflowing bin';$('#rc').scrollIntoView({behavior:'smooth',block:'center'});$('#rd').focus()};
$('#rp').onclick=function(e){var id=e.target.dataset.vote;if(!id)return;reports.forEach(function(r){if(r.id===id)r.votes=(r.votes||0)+1});sv('wh-reports',reports);rRep()};
$('#pz').onclick=function(){paused=!paused;this.textContent=paused?'Resume updates':'Pause updates';$('#lv').classList.toggle('off',paused);$('#lt').textContent=paused?'Paused':'Live';clearInterval(timer);if(!paused)timer=setInterval(tick,5000)};
$('#csv').onclick=function(){var rows=[['Bin','Type','Fill %','Status']].concat(bins.map(function(b){return[b.n,b.t,Math.round(b.f),st(b.f)[1]]}));var c=rows.map(function(r){return r.map(function(x){return'"'+String(x).replace(/"/g,'""')+'"'}).join(',')}).join('\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:'text/csv'}));a.download='ward41-bin-levels.csv';document.body.appendChild(a);a.click();a.remove()};
$('#bl').innerHTML=bins.map(function(b){return'<option value="'+esc(b.n)+'">'}).join('');
$('#rf').onsubmit=function(e){e.preventDefault();var d=$('#rd').value.trim(),m=$('#rm');if(d.length<5){m.className='msg er';m.textContent='Please describe the problem (at least 5 characters).';return}
 if(!$('#rl').value.trim()&&!geo){m.className='msg er';m.textContent='Add a location or tap “Use live location”.';return}
 var r={id:'WM-'+(1000+Math.floor(Math.random()*9000)),type:$('#rt').value,ward:$('#rw').value.trim()||'Ward 41 — V.V Puram',loc:$('#rl').value.trim()||'Live location',toPhone:wardPhone($('#rw').value)||'9611924575',photo:photo,geo:geo,desc:d,at:Date.now(),votes:0,s:0,log:[],to:['Marshal Shreyank','Chief Marshal Officer Shashank R']};reports.push(r);var okS=saveR();if(!okS){r.photo=null;saveR()}m.className='msg ok';m.textContent='Thank you! Report '+r.id+' submitted and assigned to the marshals. Send the alert below so they can act.'+(okS?'':' (The photo was too large to store, so it was saved without it.)');$('#rd').value='';photo=null;geo=null;stopGeo();rPv();deliver(r);refresh()};

/* Drop points */
var dps=[{n:'Ward Park Dry Waste Centre',a:'Ward Park, 4th Main',k:['Dry','Plastic'],o:[7,19]},{n:'E-Waste Collection Hub',a:'Community Centre, 12th Main',k:['E-waste','Hazardous'],o:[10,17]},{n:'Wet Waste Composting Unit',a:'Behind Market Road',k:['Wet'],o:[6,14]},{n:'Battery & Bulb Drop Box',a:'Ward Office Lane',k:['Hazardous'],o:[9,18]},{n:'Plastic Recycling Point',a:'Bus Stop, Kanakapura Rd',k:['Plastic','Dry'],o:[8,20]},{n:'Textile & Reuse Corner',a:'Temple Street',k:['Textile','Dry'],o:[9,17]}];
var df='All';
function rDp(){var ks=['All'],h=new Date().getHours();dps.forEach(function(d){d.k.forEach(function(k){if(ks.indexOf(k)<0)ks.push(k)})});
 $('#dpf').innerHTML=ks.map(function(k){return'<button class="'+(k===df?'on':'')+'" data-k="'+k+'">'+k+'</button>'}).join('');
 $('#dpl').innerHTML=dps.filter(function(d){return df==='All'||d.k.indexOf(df)>-1}).map(function(d){var op=h>=d.o[0]&&h<d.o[1];return'<div class="card"><div class="rw"><h3>'+d.n+'</h3><span class="pl '+(op?'s-ok':'s-overflow')+'">'+(op?'Open':'Closed')+'</span></div><p class="mu" style="margin:4px 0">'+d.a+' · V.V Puram</p><p class="mu" style="margin:0;font-size:.82rem">Hours: '+d.o[0]+':00 – '+d.o[1]+':00</p>'+d.k.map(function(k){return'<span class="chip">'+k+'</span>'}).join('')+'<p style="margin:14px 0 0"><a class="btn" href="https://www.google.com/maps/search/'+encodeURIComponent(d.n+' V.V Puram Bengaluru')+'" target="_blank" rel="noopener">Get directions</a></p></div>'}).join('')}
$('#dpf').onclick=function(e){if(e.target.dataset.k){df=e.target.dataset.k;rDp()}};

/* Quiz */
var qs=[['🍌','Banana peel','Wet','Food scraps are wet waste and can be composted.'],['📰','Old newspaper','Dry','Clean paper is dry, recyclable waste.'],['🔋','Used battery','Hazardous','Batteries must go to a hazardous or e-waste drop box.'],['🧴','Plastic bottle','Dry','Empty, rinsed plastic goes in the dry recyclable bin.'],['💡','Tube light','Hazardous','Tube lights contain mercury, so use a hazardous drop point.'],['🥬','Vegetable scraps','Wet','Kitchen scraps are wet waste for composting.']],qd={};
function rQ(){var n=0;Object.keys(qd).forEach(function(i){if(qd[i]===qs[i][2])n++});$('#sc').textContent='Score: '+n+' / 6'+(Object.keys(qd).length===6?(n===6?' — perfect! 🎉':' — done!'):'');
 $('#qg').innerHTML=qs.map(function(q,i){var a=qd[i],h=a!=null;return'<div class="card q"><div class="em">'+q[0]+'</div><h3>'+q[1]+'</h3><div class="ch2">'+['Wet','Dry','Hazardous'].map(function(b){var c=h?(b===q[2]?'y':(b===a?'n':'')):'';return'<button class="'+c+'" data-q="'+i+'" data-b="'+b+'"'+(h?' disabled':'')+'>'+b+'</button>'}).join('')+'</div><p>'+(h?(a===q[2]?'✅ Correct! ':'❌ Not quite. ')+q[3]:'')+'</p></div>'}).join('')}
$('#qg').onclick=function(e){var b=e.target;if(b.dataset.q==null||b.disabled)return;qd[b.dataset.q]=b.dataset.b;rQ()};
$('#qr').onclick=function(){qd={};rQ()};

/* Search */
var idx=[['Ward registry','Register a number for each ward','#registry'],['Chief Marshal Officer — Shashank R','Phone 9611924575','#report'],['Marshal Shreyank','Phone 8660257350','#report'],['WardMap','Interactive ward map','#wardmap'],['Waste Monitor','Live bin levels and trucks','#monitor'],['Drop Points','Where to drop waste','#dropoints'],['Quiz','Which bin does it go in?','#quiz'],['Report an issue','Submit a waste problem','#report']];
bins.forEach(function(b){idx.push([b.n,b.t+' bin','#monitor'])});dps.forEach(function(d){idx.push([d.n,d.a,'#dropoints'])});
$('#si2').oninput=function(){var q=this.value.trim().toLowerCase();$('#sr').innerHTML=q?(idx.filter(function(x){return(x[0]+' '+x[1]).toLowerCase().indexOf(q)>-1}).slice(0,8).map(function(x){return'<a href="'+x[2]+'">'+esc(x[0])+'<small>'+esc(x[1])+'</small></a>'}).join('')||'<p class="mu">No results found.</p>'):''};
$('#sr').onclick=function(e){if(e.target.closest('a'))closeD()};

/* WardMap */
var bpos=[[170,110],[250,195],[330,90],[400,160],[195,275],[470,235],[310,305],[125,200]],dpos=[[225,150],[375,245],[290,55],[440,95],[505,170],[155,310]],sel=null;
function bMap(){var rd=['M0,110 L600,150','M0,250 L600,230','M150,0 L200,380','M420,0 L380,380','M60,330 L560,60'];
 var h='<rect class="mbg" width="600" height="380"/>'+rd.map(function(d){return'<path class="rd0" d="'+d+'"/>'}).join('')+rd.map(function(d){return'<path class="rd1" d="'+d+'"/>'}).join('')+
 '<polygon class="wp" points="120,40 480,30 535,230 445,335 140,345 85,200"/><rect x="245" y="215" width="95" height="50" rx="10" fill="rgba(18,165,107,.25)"/><text x="292" y="244" text-anchor="middle" class="mt2">Ward Park</text><text x="300" y="368" text-anchor="middle" class="wl">WARD 41 · V.V PURAM</text>'+
 '<g id="gd">'+dpos.map(function(p,i){return'<rect id="md'+i+'" data-m="d'+i+'" x="'+(p[0]-9)+'" y="'+(p[1]-9)+'" width="18" height="18" rx="4" transform="rotate(45 '+p[0]+' '+p[1]+')" fill="#6f42c1" stroke="#fff" stroke-width="2.5" tabindex="0" role="button" aria-label="Drop point: '+esc(dps[i].n)+'"/>'}).join('')+'</g>'+
 '<g id="gb">'+bpos.map(function(p,i){return'<circle id="mb'+i+'" data-m="b'+i+'" cx="'+p[0]+'" cy="'+p[1]+'" r="11" fill="#1f9d55" stroke="#fff" stroke-width="2.5" tabindex="0" role="button" aria-label="Bin: '+esc(bins[i].n)+'"/>'}).join('')+'</g>';
 $('#mapsvg').innerHTML=h;info()}
function updMap(){if(!$('#mb0'))return;bins.forEach(function(b,i){var m=$('#mb'+i);m.setAttribute('fill',col(b.f));m.classList.toggle('pulse',b.f>=95)});if(sel&&sel[0]==='b')info()}
function info(){var m=$('#mi');document.querySelectorAll('#mapsvg .sel').forEach(function(e){e.classList.remove('sel')});
 if(!sel){m.innerHTML='<h3>Ward 41 overview</h3><p class="mu">Select a marker on the map to see details.</p><p class="mu" style="font-size:.85rem">'+bins.length+' smart bins · '+dps.length+' drop points</p>';return}
 var i=+sel.slice(1),el=$('#m'+sel);if(el)el.classList.add('sel');
 if(sel[0]==='b'){var b=bins[i],s=st(b.f);m.innerHTML='<div class="rw"><h3>'+esc(b.n)+'</h3><span class="pl s-'+s[0]+'">'+s[1]+'</span></div><p class="mu" style="margin:4px 0">'+b.t+' waste · bin #'+(i+1)+'</p><div class="mt"><b style="width:'+Math.round(b.f)+'%;background:'+col(b.f)+'"></b></div><p><strong>'+Math.round(b.f)+'% full</strong></p><button class="btn a" data-mrep="'+i+'">Report an issue here</button>'}
 else{var d=dps[i],h=new Date().getHours(),op=h>=d.o[0]&&h<d.o[1];m.innerHTML='<div class="rw"><h3>'+esc(d.n)+'</h3><span class="pl '+(op?'s-ok':'s-overflow')+'">'+(op?'Open':'Closed')+'</span></div><p class="mu" style="margin:4px 0">'+esc(d.a)+' · V.V Puram</p><p class="mu" style="font-size:.85rem;margin:0">Hours: '+d.o[0]+':00 – '+d.o[1]+':00</p>'+d.k.map(function(k){return'<span class="chip">'+k+'</span>'}).join('')+'<p style="margin:14px 0 0"><a class="btn" href="https://www.google.com/maps/search/'+encodeURIComponent(d.n+' V.V Puram Bengaluru')+'" target="_blank" rel="noopener">Get directions</a></p>'}}
function pick(t){var k=t.closest&&t.closest('[data-m]');if(!k)return;sel=k.dataset.m;info()}
$('#mapsvg').onclick=function(e){pick(e.target)};
$('#mapsvg').onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(e.target)}};
$('#lb').onchange=function(){$('#gb').style.display=this.checked?'':'none'};
$('#ld').onchange=function(){$('#gd').style.display=this.checked?'':'none'};
$('#mi').onclick=function(e){var i=e.target.dataset.mrep;if(i==null)return;$('#rl').value=bins[i].n;$('#rt').value='Overflowing bin';$('#rc').scrollIntoView({behavior:'smooth',block:'center'});$('#rd').focus()};
/* Officers */
var OFF=[{n:'Chief Marshal Officer Shashank R',p:'9611924575'},{n:'Marshal Shreyank',p:'8660257350'}],PIN='2026',oIn=ls('wh-off',null),ACTS=['Acknowledged the report','Crew dispatched to site','Issue cleared and resolved'],BTN=['Acknowledge','Dispatch crew','Mark resolved'];
function notify(r,pu){var txt='WardHub alert '+r.id+' ('+r.ward+'): '+r.type+' at '+r.loc+'. '+r.desc+(r.geo?' Location: https://www.google.com/maps?q='+r.geo.lat+','+r.geo.lng:'')+(pu?' Photo: '+pu:'')+' Please take action.',t=encodeURIComponent(txt);
 $('#nt').innerHTML='<p class="mu" style="font-size:.85rem;margin:0 0 8px"><strong>Send to the registered number for this ward:</strong></p>'+(r.toPhone?[{n:'Registered number for '+r.ward+' (+91 '+r.toPhone+')',p:r.toPhone}]:OFF).map(function(o){return'<p style="margin:0 0 10px"><strong style="font-size:.85rem">'+esc(o.n)+'</strong><br><a class="btn a" style="padding:6px 12px" target="_blank" rel="noopener" href="https://wa.me/91'+o.p+'?text='+t+'">WhatsApp</a> <a class="btn" style="padding:6px 12px" href="sms:+91'+o.p+'?body='+t+'">SMS</a> <a class="btn" style="padding:6px 12px" href="tel:+91'+o.p+'">Call</a></p>'}).join('')+(r.photo?'<p><button type="button" class="btn p" id="shp">📤 Share with photo</button></p>':'');var sb=$('#shp');if(sb)sb.onclick=function(){var f=d2b(r.photo);if(navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f],text:txt}).catch(function(){});else fm('Photo sharing isn’t supported on this device. Use the WhatsApp button; officers can see the photo in the console.','er')}}
function badge(){var n=reports.filter(function(r){return stg(r)===0}).length;$('#obn').textContent=n||''}
function rOff(){var b=$('#ocb');
 if(!oIn){b.innerHTML='<form id="pf"><p class="mu" style="margin-top:0">Authorised officers only. Sign in to see new reports and record the action taken.</p><label>Officer<select id="po">'+OFF.map(function(o,i){return'<option value="'+i+'">'+esc(o.n)+'</option>'}).join('')+'</select></label><label>PIN<input type="password" id="pp" inputmode="numeric" autocomplete="off" placeholder="Enter PIN"></label><button class="btn p" type="submit" style="width:100%">Sign in</button><p class="msg er" id="pm" role="alert"></p></form>';return}
 var l=reports.slice().sort(function(a,c){return stg(a)-stg(c)||c.at-a.at});
 b.innerHTML='<div class="rw"><span>Signed in as <strong>'+esc(oIn.n)+'</strong></span><button class="lk" id="pout">Sign out</button></div>'+(l.map(function(r){var s=stg(r);return'<div class="oi"><div class="rw"><strong>'+esc(r.type)+' · '+esc(r.loc)+(r.ward?' · '+esc(r.ward):'')+'</strong><span class="pl s-'+['overflow','full','filling','ok'][s]+'">'+STEPS[s]+'</span></div><div class="mu">'+esc(r.desc)+'</div>'+media(r)+'<small class="mu">'+esc(r.id)+' · '+ago(r.at)+'</small>'+(r.log||[]).map(function(x){return'<p class="lgx">• '+esc(x.by)+': '+esc(x.a)+' ('+ago(x.t)+')</p>'}).join('')+(s<3?'<input data-note="'+esc(r.id)+'" placeholder="Optional note (e.g. crew ETA)" maxlength="120" aria-label="Note"><button class="btn a" data-act="'+esc(r.id)+'">'+BTN[s]+'</button>':'')+'</div>'}).join('')||'<p class="mu">No reports yet.</p>')}
$('#ob').onclick=function(){rOff();openD('#od')};
$('#ocb').onsubmit=function(e){e.preventDefault();if($('#pp').value===PIN){oIn=OFF[+$('#po').value];sv('wh-off',oIn);rOff()}else $('#pm').textContent='Incorrect PIN.'};
$('#ocb').onclick=function(e){var t=e.target;if(t.id==='pout'){oIn=null;try{localStorage.removeItem('wh-off')}catch(x){}rOff();return}
 var id=t.dataset.act;if(!id)return;var r=reports.filter(function(x){return x.id===id})[0],n=document.querySelector('[data-note="'+id+'"]'),s=stg(r),a=ACTS[s]+(n&&n.value.trim()?' — '+n.value.trim():'');
 r.log=(r.log||[]).concat([{by:oIn.n,a:a,t:Date.now()}]);r.s=s+1;sv('wh-reports',reports);rOff();refresh()};
/* Photo + live location */
var RELAY_URL='',NTFY_TOPIC='wardhub41-ezaulry6hvoi',NOTIFY_URL='',photo=null,geo=null,wid=null;
function fm(t,c){var m=$('#rm');m.className='msg '+c;m.textContent=t}
function saveR(){try{localStorage.setItem('wh-reports',JSON.stringify(reports));return true}catch(e){return false}}
function d2b(u){var a=u.split(','),b=atob(a[1]),n=b.length,x=new Uint8Array(n);while(n--)x[n]=b.charCodeAt(n);return new File([x],'report.jpg',{type:'image/jpeg'})}
function media(r){return(r.photo||r.geo)?'<div style="margin:6px 0">'+(r.photo?'<img class="th" src="'+r.photo+'" data-ph="'+esc(r.id)+'" alt="Photo for report '+esc(r.id)+'"> ':'')+(r.geo?'<a class="lk" target="_blank" rel="noopener" href="https://www.google.com/maps?q='+r.geo.lat+','+r.geo.lng+'">📍 View live location</a>':'')+'</div>':''}
function shrink(f,cb){var fr=new FileReader();fr.onload=function(){var im=new Image();im.onload=function(){var k=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/jpeg',.7))};im.onerror=function(){cb(null)};im.src=fr.result};fr.onerror=function(){cb(null)};fr.readAsDataURL(f)}
function rPv(){$('#pv').innerHTML=(photo?'<img class="th" style="width:96px;height:96px" src="'+photo+'" alt="Selected photo"> <button type="button" class="lk" id="pr">Remove photo</button><br>':'')+(geo?'<small class="mu">📍 '+geo.lat.toFixed(5)+', '+geo.lng.toFixed(5)+' (±'+Math.round(geo.acc)+' m) · <a class="lk" target="_blank" rel="noopener" href="https://www.google.com/maps?q='+geo.lat+','+geo.lng+'">open map</a> · <button type="button" class="lk" id="gr">remove</button></small>':'')}
function onF(e){var f=e.target.files[0];e.target.value='';if(!f)return;if(f.type.indexOf('image/')!==0){fm('Please choose an image file.','er');return}shrink(f,function(u){if(!u){fm('Couldn’t read that image.','er');return}photo=u;fm('','');rPv()})}
$('#pc').onclick=function(){$('#fc').click()};$('#pu').onclick=function(){$('#fu').click()};$('#fc').onchange=onF;$('#fu').onchange=onF;
$('#pg').onclick=function(){if(!navigator.geolocation){fm('Location isn’t supported on this device. Type the place instead.','er');return}fm('Getting your location…','ok');navigator.geolocation.getCurrentPosition(function(p){geo={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy};fm('Location captured.','ok');rPv()},function(){fm('Couldn’t get your location. Allow location access, or type the place instead.','er')},{enableHighAccuracy:true,timeout:12000})};
$('#pv').onclick=function(e){if(e.target.id==='pr'){photo=null;rPv()}if(e.target.id==='gr'){geo=null;stopGeo();rPv()}};
document.addEventListener('click',function(e){var id=e.target.dataset&&e.target.dataset.ph;if(!id)return;var r=reports.filter(function(x){return x.id===id})[0];if(r&&r.photo){$('#pbig').src=r.photo;openD('#pd')}});
/* Automatic alerts + live location */
function enc(v){return /^[\x20-\x7E]*$/.test(v)?v:'=?UTF-8?B?'+btoa(unescape(encodeURIComponent(v)))+'?='}
function ntfy(r){var m=r.type+' - '+r.ward+'. Location: '+r.loc+'. '+r.desc+' Please take action.',h={'X-Title':enc('WardHub '+r.id),'X-Priority':'4','X-Tags':'warning'},u='https://ntfy.sh/'+NTFY_TOPIC;if(r.geo)h['X-Click']='https://www.google.com/maps?q='+r.geo.lat+','+r.geo.lng;
 h['X-Message']=enc(m);if(r.photo){h['X-Filename']='report.jpg';return fetch(u,{method:'PUT',headers:h,body:d2b(r.photo)})}return fetch(u,{method:'PUT',headers:h,body:m})}
function deliver(r){if(NTFY_TOPIC){fm('Sending alerts to the officers…','ok');ntfy(r).then(function(x){if(!x.ok)throw 0;return x.json()}).then(function(d){var pu=d&&d.attachment?d.attachment.url:'';if(!RELAY_URL){fm('✅ Report '+r.id+' sent to the officers’ phones. Now tap SMS or WhatsApp below to send it, with the photo link, to the ward’s registered number.','ok');notify(r,pu);return}return fetch(RELAY_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.id,type:r.type,ward:r.ward,loc:r.loc,desc:r.desc,geo:r.geo,photoUrl:pu})}).then(function(x){if(!x.ok)throw 0;fm('✅ Report '+r.id+' received. SMS and WhatsApp with the photo, report and location will reach the ward’s registered number within about a minute.','ok');$('#nt').innerHTML=''})}).catch(function(){fm('Couldn’t send automatically. Please tap a button below to alert the officers.','er');notify(r)});return}if(!NOTIFY_URL){notify(r);$('#nt').insertAdjacentHTML('afterbegin','<p class="msg er" style="margin:0 0 8px">Automatic alerts aren’t connected on this site yet, so tap a button to send the alert.</p>');return}
 fm('Sending alerts to the officers…','ok');
 fetch(NOTIFY_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.id,type:r.type,ward:r.ward,loc:r.loc,desc:r.desc,geo:r.geo,photo:r.photo})}).then(function(x){return x.json()}).then(function(d){if(!d.ok)throw 0;fm('✅ Report '+r.id+' sent on Telegram, with photo and location, to Chief Marshal Officer Shashank R and Marshal Shreyank.','ok');$('#nt').innerHTML=''}).catch(function(){fm('Couldn’t send automatically. Please tap a button below to alert the officers.','er');notify(r)})}
function startGeo(auto){if(!navigator.geolocation){if(!auto)fm('Location isn’t supported on this device. Type the place instead.','er');return}if(wid!==null)return;fm('Please allow location access to share your live location…','ok');
 wid=navigator.geolocation.watchPosition(function(p){geo={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy};fm('Live location is on and updates until you submit.','ok');rPv()},function(){wid=null;fm('Location is blocked. Allow it in your browser settings, or type the place instead.','er')},{enableHighAccuracy:true,maximumAge:5000,timeout:20000})}
function stopGeo(){if(wid!==null){navigator.geolocation.clearWatch(wid);wid=null}}
$('#pg').onclick=function(){startGeo(false)};
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(en){if(en[0].isIntersecting){io.disconnect();startGeo(true)}},{threshold:.3});io.observe($('#report'))}
/* Ward registry */
var wards=ls('wh-wards',null)||[{w:'Ward 41 — V.V Puram',p:'8660257350'}];
function wardPhone(v){var n=String(v||'').trim().toLowerCase();if(n.length<2)return null;var f=wards.filter(function(x){return x.w.toLowerCase()===n})[0]||wards.filter(function(x){return x.w.toLowerCase().indexOf(n)>-1})[0];return f?f.p:null}
function updNote(){var p=wardPhone($('#rw').value);$('#wn').textContent=p?'📲 Alert will go to the registered number +91 '+p:'No number registered for this ward yet. The alert will go to Chief Marshal Officer Shashank R (+91 9611924575).'}
function rWards(){$('#wl').innerHTML=wards.map(function(w){return'<option value="'+esc(w.w)+'">'}).join('');$('#wl2').innerHTML=wards.length?wards.map(function(w,i){return'<li><div class="rw"><strong>'+esc(w.w)+'</strong><button class="lk" data-rm="'+i+'">Remove</button></div><span class="mu">📞 +91 '+esc(w.p)+'</span></li>'}).join(''):'<li class="mu">No wards registered yet.</li>';updNote()}
$('#rw').oninput=updNote;
$('#wf').onsubmit=function(e){e.preventDefault();var n=$('#wn1').value.trim(),p=$('#wp').value.replace(/\D/g,''),m=$('#wm');if(n.length<2){m.className='msg er';m.textContent='Enter the ward name or number.';return}if(!/^[6-9]\d{9}$/.test(p)){m.className='msg er';m.textContent='Enter a valid 10-digit mobile number.';return}wards=wards.filter(function(x){return x.w.toLowerCase()!==n.toLowerCase()});wards.push({w:n,p:p});sv('wh-wards',wards);m.className='msg ok';m.textContent='Saved. Reports from '+n+' now go to +91 '+p+'.';$('#wn1').value='';$('#wp').value='';rWards()};
$('#wl2').onclick=function(e){var i=e.target.dataset.rm;if(i==null)return;wards.splice(+i,1);sv('wh-wards',wards);rWards()};
rWards();
rCh();rDp();rQ();bMap();refresh();timer=setInterval(tick,5000);
})();
