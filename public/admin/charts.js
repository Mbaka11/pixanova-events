// Graphiques SVG/HTML sans dépendance (CSP stricte : pas d'attribut style, seulement le CSSOM).
const NS='http://www.w3.org/2000/svg';
const el=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined&&text!==null)e.textContent=text;if(className)e.className=className;return e};
const svgEl=(tag,attrs={})=>{const e=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,String(v));return e};
const valid=value=>Number.isFinite(value)&&value>=0;
const fmt=value=>value.toLocaleString('fr-CA');
const pct=(part,total)=>total?Math.round(part/total*100):0;

export function blank(target,title,help=''){
 const box=el('div',undefined,'empty');box.append(el('strong',title));if(help)box.append(el('span',help));target.replaceChildren(box);
}
export function skeleton(target,tall=false){target.replaceChildren(el('div',undefined,'skeleton'+(tall?' tall':'')),el('div',undefined,'skeleton'))}

const tip=()=>document.getElementById('tooltip');
export function showTip(x,y,parts){const t=tip();if(!t)return;t.replaceChildren(...parts.map(p=>typeof p==='string'?document.createTextNode(p):p));t.style.left=x+'px';t.style.top=y+'px';t.hidden=false}
export function hideTip(){const t=tip();if(t)t.hidden=true}

/** Barres horizontales triées, avec valeur et part du total. */
export function bars(target,items,{empty='Aucune donnée pour le moment.',help='',sort=true,max=8,showShare=true}={}){
 let rows=items.filter(row=>valid(row.value));
 const total=rows.reduce((sum,row)=>sum+row.value,0);
 if(!total){blank(target,empty,help);return}
 if(sort)rows=[...rows].sort((a,b)=>b.value-a.value);
 if(rows.length>max){const rest=rows.slice(max-1).reduce((s,r)=>s+r.value,0);rows=[...rows.slice(0,max-1),{label:'Autres',value:rest}]}
 const top=Math.max(...rows.map(r=>r.value));
 const wrap=el('div',undefined,'hbars');
 for(const row of rows){
  const line=el('div',undefined,'hbar'),label=el('span',row.label,'hbar-label');label.title=row.label;
  const track=el('div',undefined,'hbar-track'),fill=el('div',undefined,'hbar-fill');fill.style.width=(row.value/top*100)+'%';track.append(fill);
  const value=el('span',fmt(row.value),'hbar-value');if(showShare)value.append(el('small',pct(row.value,total)+' %'));
  line.append(label,track,value);line.setAttribute('aria-label',`${row.label} : ${fmt(row.value)}`);wrap.append(line);
 }
 target.replaceChildren(wrap);
}

/** Entonnoir : barres proportionnelles à la 1re étape, passage et abandons entre étapes. */
export function funnel(target,items,{empty='Aucun parcours mesuré pour le moment.',help='',totalLabel='Conversion globale'}={}){
 const first=items[0]?.value;if(!valid(first)||!first){blank(target,empty,help);return}
 const wrap=el('div',undefined,'funnel');
 items.forEach((row,i)=>{
  if(i>0){const prev=items[i-1].value,drop=el('div',undefined,'funnel-drop');const lost=Math.max(0,prev-row.value);
   drop.append('↓ ',el('b',pct(row.value,prev)+' %'),` continuent${lost?` · ${fmt(lost)} abandon${lost>1?'s':''}`:''}`);wrap.append(drop)}
  const step=el('div',undefined,'funnel-step'),bar=el('div',undefined,'funnel-bar'),fill=el('span');fill.style.width=(row.value/first*100)+'%';bar.append(fill);
  step.append(el('span',row.label,'funnel-label'),el('span',fmt(row.value),'funnel-count'),bar);wrap.append(step);
 });
 const total=el('p',undefined,'funnel-total');total.append(totalLabel+' : ',el('b',pct(items.at(-1).value,first)+' %'));wrap.append(total);
 target.replaceChildren(wrap);
}

/** Barre empilée à 100 % + légende (statuts, stock). */
export function stacked(target,items,{empty='Aucune donnée pour le moment.',help='',total}={}){
 const rows=items.filter(row=>valid(row.value));const sum=total??rows.reduce((s,r)=>s+r.value,0);
 if(!sum){blank(target,empty,help);return}
 const bar=el('div',undefined,'stack');bar.setAttribute('role','img');bar.setAttribute('aria-label',rows.map(r=>`${r.label} : ${r.value}`).join(', '));
 const legend=el('div',undefined,'legend');
 for(const row of rows){
  if(row.value>0){const part=el('span',undefined,row.tone);part.style.flex=String(row.value);part.title=`${row.label} : ${fmt(row.value)}`;bar.append(part)}
  const key=el('span'),dot=el('i',undefined,'stack-dot');dot.className=row.tone;key.append(dot,row.label+' ',el('b',fmt(row.value)));legend.append(key);
 }
 target.replaceChildren(bar,legend);
}

/** Courbe/aire quotidienne avec axes, jours sans visite à zéro et info-bulle. */
export function timeline(target,items,{since,until,label='pages vues'}={}){
 const byDay=new Map(items.filter(r=>valid(r.value)).map(r=>[r.label,r.value]));
 if(!byDay.size){blank(target,'Pas encore de visites mesurées','Seuls les visiteurs ayant accepté les statistiques sont comptés.');return}
 const day=d=>d.toISOString().slice(0,10);
 const start=since?new Date(new Date(since).toLocaleString('en-US',{timeZone:'America/Toronto'})):new Date([...byDay.keys()].sort()[0]+'T12:00:00Z');
 const end=until?new Date(new Date(until).toLocaleString('en-US',{timeZone:'America/Toronto'})):new Date([...byDay.keys()].sort().at(-1)+'T12:00:00Z');
 const days=[];for(let d=new Date(Date.UTC(start.getFullYear(),start.getMonth(),start.getDate(),12));d<=new Date(Date.UTC(end.getFullYear(),end.getMonth(),end.getDate(),12));d=new Date(d.getTime()+86400000))days.push(day(d));
 for(const key of byDay.keys())if(!days.includes(key))days.push(key);days.sort();
 const rows=days.map(d=>({day:d,value:byDay.get(d)||0}));
 const peak=Math.max(...rows.map(r=>r.value)),total=rows.reduce((s,r)=>s+r.value,0);
 const step=peak<=4?1:peak<=10?2:peak<=25?5:peak<=50?10:Math.pow(10,Math.floor(Math.log10(peak)))*(peak/Math.pow(10,Math.floor(Math.log10(peak)))>5?2:1);
 const top=Math.max(step,Math.ceil(peak/step)*step);
 const W=720,H=220,L=36,R=10,T=10,B=26,iw=W-L-R,ih=H-T-B;
 const x=i=>L+(rows.length===1?iw/2:i/(rows.length-1)*iw),y=v=>T+ih-v/top*ih;
 const svg=svgEl('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':`${fmt(total)} ${label} sur la période`});
 const defs=svgEl('defs'),grad=svgEl('linearGradient',{id:'areaFill',x1:0,y1:0,x2:0,y2:1});
 grad.append(svgEl('stop',{offset:'0%','stop-color':'#2563eb','stop-opacity':.18}),svgEl('stop',{offset:'100%','stop-color':'#2563eb','stop-opacity':0}));defs.append(grad);svg.append(defs);
 for(let v=0;v<=top;v+=step){svg.append(svgEl('line',{x1:L,x2:W-R,y1:y(v),y2:y(v),stroke:v?'#eef0f3':'#d0d5dd','stroke-width':1}));const t=svgEl('text',{x:L-8,y:y(v)+4,'text-anchor':'end',class:'axis-label'});t.textContent=fmt(v);svg.append(t)}
 const dateFmt=new Intl.DateTimeFormat('fr-CA',{day:'numeric',month:'short',timeZone:'UTC'}),longFmt=new Intl.DateTimeFormat('fr-CA',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
 const ticks=Math.min(rows.length,6);for(let k=0;k<ticks;k++){const i=ticks===1?0:Math.round(k*(rows.length-1)/(ticks-1));const t=svgEl('text',{x:x(i),y:H-6,'text-anchor':ticks===1?'middle':k===0?'start':k===ticks-1?'end':'middle',class:'axis-label'});t.textContent=dateFmt.format(new Date(rows[i].day+'T12:00:00Z'));svg.append(t)}
 const sparse=rows.length===1||rows.filter(r=>r.value).length/rows.length<.6;
 if(sparse){const bw=Math.max(4,Math.min(40,iw/rows.length*.6));rows.forEach((r,i)=>{if(r.value)svg.append(svgEl('rect',{x:x(i)-bw/2,y:y(r.value),width:bw,height:Math.max(1,y(0)-y(r.value)),rx:Math.min(4,bw/2),fill:'#2563eb'}))})}
 else{
  const pts=rows.map((r,i)=>`${x(i).toFixed(1)},${y(r.value).toFixed(1)}`);
  svg.append(svgEl('path',{d:`M${pts[0]} L${pts.join(' L')} L${x(rows.length-1)},${y(0)} L${x(0)},${y(0)} Z`,fill:'url(#areaFill)'}));
  svg.append(svgEl('path',{d:`M${pts.join(' L')}`,fill:'none',stroke:'#2563eb','stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round'}));
 }
 const guide=svgEl('line',{y1:T,y2:T+ih,stroke:'#98a2b3','stroke-dasharray':'3 3',visibility:'hidden'}),dot=svgEl('circle',{r:4.5,fill:'#2563eb',stroke:'#fff','stroke-width':2,visibility:'hidden'});svg.append(guide,dot);
 const slot=rows.length>1?iw/(rows.length-1):iw;
 rows.forEach((r,i)=>{const hit=svgEl('rect',{x:x(i)-slot/2,y:T,width:slot,height:ih,fill:'transparent'});
  const on=()=>{guide.setAttribute('x1',x(i));guide.setAttribute('x2',x(i));guide.setAttribute('visibility','visible');dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(r.value));dot.setAttribute('visibility','visible');
   const box=svg.getBoundingClientRect(),scale=box.width/W;showTip(box.left+x(i)*scale,box.top+y(r.value)*scale,[longFmt.format(new Date(r.day+'T12:00:00Z'))+' · ',el('b',fmt(r.value)),' '+label])};
  hit.addEventListener('mouseenter',on);hit.addEventListener('mouseleave',()=>{hideTip();guide.setAttribute('visibility','hidden');dot.setAttribute('visibility','hidden')});svg.append(hit)});
 const meta=el('div',undefined,'chart-meta');const m=(t,v)=>{const d=el('div');d.append(el('span',t),el('strong',v));return d};
 const active=rows.filter(r=>r.value).length;
 meta.append(m('Total',fmt(total)),m('Meilleur jour',fmt(peak)),m('Jours avec visites',`${active} / ${rows.length}`));
 const wrap=el('div',undefined,'area-chart');wrap.append(meta,svg);target.replaceChildren(wrap);
}
