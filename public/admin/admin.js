import {renderDashboard} from './dashboard-view.js';
import {skeleton} from './charts.js';
const $=id=>document.getElementById(id);
let signedIn=false,busy=false,days='30';
const money=value=>Number.isSafeInteger(value)?new Intl.NumberFormat('fr-CA',{style:'currency',currency:'CAD'}).format(value/100):'—';
const number=value=>Number.isFinite(value)?value.toLocaleString('fr-CA'):'—';
const date=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('fr-CA',{timeZone:'America/Toronto',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(d):'—'};
const names={page_view:'Page vue',section_view:'Section consultée',cta_click:'Clic sur un bouton',screens_change:'Choix du nombre d’écrans',design_change:'Choix de création',dates_change:'Durée modifiée',cart_open:'Panier ouvert',cart_update:'Panier actualisé',cart_close:'Panier fermé (pas une annulation)',quote_open:'Formulaire de devis ouvert',quote_close:'Formulaire de devis fermé',quote_prepared:'Courriel de devis préparé (pas envoyé)',email_open:'Ouverture de l’application courriel',summary_copy:'Récapitulatif copié',checkout_attempt:'Clic sur Payer',begin_checkout:'Envoyé vers Stripe',checkout_error:'Erreur avant Stripe',video_play:'Vidéo démarrée',video_unmute:'Son activé',video_progress:'Progression vidéo'};
const montage=value=>({none:'Sans création',simple:'Création graphique',animated:'Motion design'}[value]||'—');
function node(tag,text,className){const e=document.createElement(tag);if(text!==undefined&&text!==null)e.textContent=text;if(className)e.className=className;return e}
/** headers : [[libellé, 'num'?], …]. Sur mobile, cards:true transforme les lignes en cartes. */
function table(target,headers,rows,{cards=false,empty='Aucune donnée sur la période.'}={}){
 if(!rows.length){const box=node('div',undefined,'empty');box.append(node('strong',empty));$(target).replaceChildren(box);return}
 const wrap=node('div',undefined,'table-wrap'+(cards?' cards':'')),t=node('table'),head=node('thead'),tr=node('tr');
 for(const [h,kind] of headers)tr.append(node('th',h,kind||undefined));head.append(tr);t.append(head);
 const body=node('tbody');for(const row of rows){const tr=node('tr');row.forEach((value,i)=>{const td=node('td',undefined,headers[i][1]||undefined);td.dataset.label=headers[i][0];if(value instanceof Node)td.append(value);else td.textContent=value??'—';tr.append(td)});body.append(tr)}
 t.append(body);wrap.append(t);$(target).replaceChildren(wrap);
}
function link(text,url){const a=node('a',text);try{const parsed=new URL(url);if(parsed.protocol!=='https:'||!['app.netlify.com','clarity.microsoft.com','analytics.google.com','dashboard.stripe.com'].includes(parsed.hostname))return node('span',text);a.href=parsed.href;a.target='_blank';a.rel='noopener noreferrer'}catch{return node('span',text)}return a}
function errorMessage(code){return ({invalid_credentials:'Courriel ou mot de passe incorrect.',authentication_required:'Reconnectez-vous pour accéder au tableau.',access_denied:'Ce compte n’est pas autorisé.',rate_limited:'Trop de tentatives. Attendez avant de réessayer.',admin_not_configured:'L’administration n’est pas encore configurée.',admin_unavailable:'Administration indisponible. Vérifiez la configuration et la migration Supabase.',auth_unavailable:'Connexion temporairement indisponible.',password_too_weak:'Choisissez un nouveau mot de passe différent, de 14 caractères minimum.'})[code]||'Impossible de terminer la demande pour le moment.'}
async function request(path,{method='GET',body}={}){
 const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 let data;try{data=await response.json()}catch{data={error:'admin_unavailable'}}
 if(!response.ok){const error=new Error(errorMessage(data.error));error.status=response.status;throw error}return data;
}
function showLogin(message=''){
 signedIn=false;$('dashboard').hidden=true;$('logout').hidden=true;$('loginScreen').hidden=false;$('loginStatus').textContent=message;$('password').value='';$('passwordForm').reset();
}
function showDashboard(user){signedIn=true;$('loginScreen').hidden=true;$('dashboard').hidden=false;$('logout').hidden=false;$('account').textContent=user.email;$('loginForm').reset()}
const render=data=>renderDashboard(data,{$,money,number,date,node,table,link,names,montage});
let firstLoad=true;
async function refresh(){
 if(!signedIn||busy)return;busy=true;$('refresh').disabled=true;
 if(firstLoad){for(const id of ['stock','recent','miniFunnel','orders'])skeleton($(id));skeleton($('trend'),true)}
 try{const q=new URLSearchParams({days});if($('event').value)q.set('event',$('event').value);render(await request('/api/admin/overview?'+q));firstLoad=false}
 catch(error){if([401,403].includes(error.status))showLogin(error.message);else{$('reportStatus').hidden=false;$('reportStatus').textContent=error.message;$('reportStatus').className='alert error'}}
 finally{busy=false;$('refresh').disabled=false}
}
$('loginForm').onsubmit=async e=>{
 e.preventDefault();const button=$('loginForm').querySelector('button');button.disabled=true;$('loginStatus').textContent='Connexion…';
 try{const data=await request('/api/admin/auth',{method:'POST',body:{email:$('email').value,password:$('password').value}});showDashboard(data.user);await refresh()}
 catch(error){$('loginStatus').textContent=error.message;$('password').value=''}finally{button.disabled=false}
};
$('logout').onclick=async()=>{try{await request('/api/admin/auth',{method:'DELETE',body:{}});showLogin('Déconnecté.')}catch(error){$('reportStatus').hidden=false;$('reportStatus').textContent=error.message}};
$('passwordForm').onsubmit=async e=>{
 e.preventDefault();const button=$('passwordForm').querySelector('button');button.disabled=true;
 try{await request('/api/admin/auth',{method:'PATCH',body:{currentPassword:$('currentPassword').value,newPassword:$('newPassword').value}});$('passwordForm').reset();showLogin('Mot de passe modifié. Reconnectez-vous.')}catch(error){$('passwordStatus').textContent=error.message}finally{button.disabled=false}
};
$('refresh').onclick=refresh;$('event').onchange=refresh;
const periods=[...document.querySelectorAll('[data-days]')];
for(const button of periods)button.onclick=()=>{days=button.dataset.days;for(const b of periods)b.setAttribute('aria-checked',String(b===button));void refresh()};
const tabs=[...document.querySelectorAll('[role="tab"]')];
const titles={overview:'Vue d’ensemble',reservations:'Réservations',journey:'Parcours d’achat',marketing:'Acquisition',settings:'Mon compte'};
function selectTab(tab,push=true){
 for(const item of tabs){const selected=item===tab;item.setAttribute('aria-selected',String(selected));item.tabIndex=selected?0:-1;$(item.getAttribute('aria-controls')).hidden=!selected}
 const id=tab.getAttribute('aria-controls');$('pageTitle').textContent=titles[id];$('toolbar').hidden=id==='settings';$('headline').hidden=id==='settings';
 if(push&&location.hash!=='#'+id)history.replaceState(null,'','#'+id);window.scrollTo({top:0});
}
tabs.forEach((tab,i)=>{tab.onclick=()=>selectTab(tab);tab.onkeydown=e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const next=tabs[(i+(['ArrowDown','ArrowRight'].includes(e.key)?1:tabs.length-1))%tabs.length];selectTab(next);next.focus()}}});
for(const b of document.querySelectorAll('[data-goto]'))b.onclick=()=>selectTab($(b.dataset.goto));
selectTab(tabs.find(t=>'#'+t.getAttribute('aria-controls')===location.hash)||tabs[0],false);
setInterval(()=>{if(!document.hidden)void refresh()},60000);
try{const data=await request('/api/admin/auth');showDashboard(data.user);await refresh()}catch(error){showLogin(error.status===401?'':error.message)}
