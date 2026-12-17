import {timeline,bars,funnel,stacked,blank} from './charts.js';
import {stageCount,rentalFunnel,quoteFunnel,cartPreferences,timelineData,sectionNames} from './view-data.mjs';

// Statut lisible + ton de pastille + explication pour une réservation.
export function reservationStatus(r){
 if(r.offline)return {key:'offline',label:'Hors ligne',tone:'offline',help:'Réservation saisie à la main : écrans bloqués, paiement géré hors Stripe.'};
 if(r.state==='released'){
  if(r.reason==='session_expired')return {key:'abandoned',label:'Paiement abandonné',tone:'neutral',help:'Le client est allé sur Stripe sans payer; la session a expiré après 30 min. Aucun argent reçu, écrans remis en stock.'};
  if(r.reason==='payment_failed')return {key:'failed',label:'Paiement refusé',tone:'danger',help:'La carte ou le paiement a été refusé. Aucun argent reçu, écrans remis en stock.'};
  if(r.reason==='full_refund')return {key:'refunded',label:'Remboursée',tone:'info',help:'Paiement remboursé en entier. Écrans remis en stock.'};
  return {key:'released',label:'Annulée',tone:'neutral',help:'Réservation libérée, écrans remis en stock. Aucun paiement conservé.'};
 }
 return ({
  paid:{key:'paid',label:'Payée',tone:'success',help:'Paiement confirmé par Stripe. Écrans réservés.'},
  held:{key:'open',label:'Paiement en cours',tone:'warn',help:'Le client est sur la page Stripe; les écrans sont bloqués pendant 30 min au maximum.'},
  allocating:{key:'open',label:'Paiement en cours',tone:'warn',help:'Réservation en cours de création (quelques secondes).'},
  pending:{key:'pending',label:'Paiement en attente',tone:'warn',help:'Paiement reçu mais pas encore confirmé par la banque (paiement différé).'},
  review:{key:'review',label:'À vérifier',tone:'danger',help:'Situation anormale (montant différent, paiement sans écrans…). À vérifier dans Stripe.'},
 })[r.state]||{key:'other',label:r.state||'Inconnu',tone:'neutral',help:''};
}
const legendOrder=[['paid','Payée'],['open','Paiement en cours'],['pending','Paiement en attente'],['abandoned','Paiement abandonné'],['failed','Paiement refusé'],['refunded','Remboursée'],['review','À vérifier'],['offline','Hors ligne']];
let stateFilter='all';

export function renderDashboard(data,h){
 const {$,money,number,date,node,table,link,names,montage}=h;
 const pill=status=>{const p=node('span',status.label,'pill '+status.tone);p.title=status.help;return p};
 $('environment').textContent=data.environment==='live'?'Paiements réels':'Mode test';$('environment').className='env'+(data.environment==='live'?'':' test');
 $('updated').textContent='Actualisé à '+new Intl.DateTimeFormat('fr-CA',{timeZone:'America/Toronto',hour:'2-digit',minute:'2-digit'}).format(new Date(data.generatedAt));
 const selected=$('event').value;$('event').replaceChildren(new Option('Toutes les pages',''),...data.events.map(e=>new Option(e.name,e.id)));$('event').value=selected;
 const pageName=id=>data.events.find(e=>e.id===id)?.name||id;
 const telemetry=data.telemetry,report=telemetry.report,stripe=data.stripe,business=data.business,stock=data.stock||{available:false},stripeReady=stripe.available&&!stripe.notApplicable;
 const measured=telemetry.available,views=measured?report?.totals?.views:null,sessions=measured?report?.totals?.sessions:null;
 const period={1:'Dernières 24 h',7:'7 derniers jours',30:'30 derniers jours'}[data.days]||'Période';
 const rows=business.available?business.reservations:[];
 const statuses=rows.map(r=>({r,s:reservationStatus(r)}));
 const count=key=>statuses.filter(x=>x.s.key===key).length;
 const abandoned=count('abandoned')+count('failed');

 // KPI
 const kpi=(label,value,note,tone='')=>{const e=node('article',undefined,'kpi'),l=node('span',undefined,'kpi-label');l.append(node('i',undefined,'kpi-dot '+tone),label);e.append(l,node('strong',value,'kpi-value'),node('span',note,'kpi-note'));return e};
 const net=stripeReady&&stripe.unverifiedPayments===0?stripe.netCents:null;
 $('metrics').replaceChildren(
  kpi('Encaissé (TTC)',money(net),stripe.notApplicable?'Page sur devis, sans paiement':stripeReady?'Remboursements déduits, avant frais Stripe':'Stripe indisponible','success'),
  kpi('Réservations payées',number(stripeReady?stripe.paid:business.available?count('paid'):null),business.available?`${number(rows.reduce((s,r)=>s+(reservationStatus(r).key==='paid'?r.screens:0),0))} écran(s) vendus sur la période`:'—','success'),
  kpi('Paiements non terminés',number(business.available?abandoned:null),abandoned?'Clients allés sur Stripe sans payer':'Aucun abandon sur la période','warn'),
  kpi('Visiteurs suivis',number(sessions),measured?`${number(views)} pages vues · avec accord du visiteur`:'Suivi indisponible','neutral'),
 );

 // Phrase de synthèse
 const head=$('headline');head.replaceChildren();
 const b=t=>node('strong',t);
 head.append(period+' : ',b(`${number(stripeReady?stripe.paid:count('paid'))} réservation${(stripeReady?stripe.paid:count('paid'))>1?'s':''} payée${(stripeReady?stripe.paid:count('paid'))>1?'s':''}`),', ',...(net===null?[]:[b(money(net)+' encaissés'),', ']),b(`${number(abandoned)} paiement${abandoned>1?'s':''} non terminé${abandoned>1?'s':''}`),measured?` et ${number(sessions)} visiteur${sessions>1?'s':''} suivi${sessions>1?'s':''}.`:'.');

 // Alertes
 const warnings=[];if(!measured)warnings.push('Le suivi de navigation ne répond pas : les chiffres de visites manquent (ce n’est pas un zéro).');else if(!telemetry.enabled)warnings.push('Le suivi de navigation est en pause : seules les données déjà collectées sont affichées.');
 if(!business.available)warnings.push('Les réservations ne répondent pas pour le moment.');if(!stripe.available)warnings.push('Stripe ne répond pas pour le moment.');
 if(stripe.truncated||business.truncated)warnings.push('Résultat partiel : réduisez la période pour tout voir.');
 if(stripe.unverifiedPayments)warnings.push('Certains montants Stripe ne sont pas vérifiables : total masqué.');
 const status=$('reportStatus');status.className='alert';
 if(!warnings.length&&measured&&sessions<20){warnings.push(`Peu de visiteurs suivis (${number(sessions)}) : les graphiques de comportement donnent une tendance, pas une conclusion.`);status.className='alert info'}
 status.textContent=warnings.join(' ');status.hidden=!warnings.length;

 // Stock
 if(stock.available&&stock.byEvent.length){
  $('stock').replaceChildren(...stock.byEvent.filter(s=>!data.eventId||data.eventId===s.eventId||data.eventId==='generic').map(s=>{
   const box=node('div',undefined,'stock-event'),top=node('div',undefined,'stock-top'),big=node('span',undefined,'big');
   big.append(String(s.available),node('small',` / ${s.capacity} disponibles`));top.append(node('strong',pageName(s.eventId)),big);
   const chart=node('div');stacked(chart,[{label:'Payés',value:s.paid,tone:'paid'},{label:'Paiement en cours',value:s.held+s.pending+s.review,tone:'held'},{label:'Hors ligne',value:s.offline,tone:'offline'},{label:'Disponibles',value:s.available,tone:'free'}],{total:s.capacity});
   box.append(top,chart);return box;
  }));
  if(!$('stock').children.length)blank($('stock'),'Pas de stock pour cette page','La page d’accueil fonctionne sur devis.');
 }else blank($('stock'),'Stock momentanément indisponible');

 // Dernières réservations
 if(!business.available)blank($('recent'),'Réservations indisponibles');
 else if(!rows.length)blank($('recent'),'Aucune réservation sur cette période');
 else{const list=node('ul',undefined,'recent');for(const {r,s} of statuses.slice(0,5)){const li=node('li'),main=node('div',undefined,'r-main'),side=node('div',undefined,'r-side');
  main.append(node('strong',`${r.screens} écran${r.screens>1?'s':''} · ${montage(r.montage)}`),node('span',date(r.createdAt)));side.append(node('span',r.offline?'—':money(r.expectedTotalCents)),pill(s));li.append(main,side);list.append(li)}$('recent').replaceChildren(list)}

 // Réservations : filtres + tableau
 const legend=$('stateLegend');legend.replaceChildren();
 for(const [key] of legendOrder){const sample=statuses.find(x=>x.s.key===key)?.s||reservationStatus(key==='abandoned'?{state:'released',reason:'session_expired'}:key==='failed'?{state:'released',reason:'payment_failed'}:key==='refunded'?{state:'released',reason:'full_refund'}:key==='offline'?{offline:true}:key==='open'?{state:'held'}:{state:key});const dt=node('dt');dt.append(pill(sample));legend.append(dt,node('dd',sample.help))}
 const renderOrders=()=>{
  const chips=[['all','Toutes',statuses.length],...legendOrder.filter(([k])=>count(k)).map(([k,l])=>[k,l,count(k)])];
  $('stateFilters').replaceChildren(...chips.map(([key,label,n])=>{const c=node('button',undefined,'chip');c.type='button';c.setAttribute('aria-pressed',String(stateFilter===key));c.append(label,node('b',String(n)));c.onclick=()=>{stateFilter=key;renderOrders()};return c}));
  if(stateFilter!=='all'&&!count(stateFilter))stateFilter='all';
  const visible=statuses.filter(x=>stateFilter==='all'||x.s.key===stateFilter).slice(0,200);
  table('orders',[['Date'],['Événement'],['Écrans','num'],['Création'],['Montant TTC','num'],['Statut'],['Stripe']],visible.map(({r,s})=>{
   const st=node('div');st.append(pill(s));
   const stripeLink=/^pi_[A-Za-z0-9]+$/.test(r.stripePaymentIntentId||'')?link('Paiement ↗',`https://dashboard.stripe.com/${data.environment==='test'?'test/':''}payments/${r.stripePaymentIntentId}`):/^cs_[A-Za-z0-9_]+$/.test(r.stripeSessionId||'')?link('Session ↗',`https://dashboard.stripe.com/${data.environment==='test'?'test/':''}checkout/sessions/${r.stripeSessionId}`):'—';
   if(stripeLink instanceof Node)stripeLink.classList.add('ext');
   const confirm=r.notificationState==='sent'?'Confirmation envoyée':s.key==='paid'?'Confirmation non envoyée':'';
   if(confirm){const sub=node('span',confirm,'sub');st.append(sub)}
   return [date(r.createdAt),pageName(r.eventId),number(r.screens),montage(r.montage),r.offline?'—':money(r.expectedTotalCents),st,stripeLink];
  }),{cards:true,empty:stateFilter==='all'?'Aucune réservation sur cette période':'Aucune réservation avec ce statut'});
 };
 if(business.available){
  const c=business.counts;$('reservationCounts').textContent=`${c.total} réservation${c.total>1?'s':''} créée${c.total>1?'s':''} sur la période (${period.toLowerCase()}). Montants des récapitulatifs, pas un total comptable.`;
  renderOrders();
 }else{$('reservationCounts').textContent='Les réservations ne répondent pas pour le moment.';$('stateFilters').replaceChildren();blank($('orders'),'Réservations indisponibles')}

 // Visites, parcours, acquisition
 const rental=measured?rentalFunnel(report):[];
 if(measured){
  timeline($('trend'),timelineData(report.days||[]),{since:data.since,until:data.until});
  funnel($('miniFunnel'),rental,{empty:'Aucun panier ouvert',help:'Les étapes apparaîtront dès qu’un visiteur suivi ouvrira le panier.',totalLabel:'Jusqu’à Stripe'});
  funnel($('rentalFunnel'),rental,{empty:'Aucun panier ouvert',help:'Aucun visiteur suivi n’a ouvert le panier sur cette période.',totalLabel:'Jusqu’à Stripe'});
  funnel($('quoteFunnel'),quoteFunnel(report),{empty:'Aucune demande de devis',help:'Aucun visiteur suivi n’a ouvert le formulaire de devis.',totalLabel:'Jusqu’au courriel'});
  $('rentalJourney').hidden=data.eventId==='generic';$('quoteJourney').hidden=!!data.eventId&&data.eventId!=='generic';
  const preferences=cartPreferences(report.carts||[]);
  bars($('packChart'),preferences.packs,{empty:'Aucun choix d’écrans observé',sort:false});
  bars($('designChart'),preferences.designs,{empty:'Aucun choix de création observé',sort:false});
  table('funnelDetails',[['Action mesurée'],['Visiteurs','num'],['Nombre de fois','num']],(report.funnel||[]).map(r=>[names[r.name]||r.name,number(r.sessions),number(r.events)]));
  table('carts',[['Dernière observation'],['Page'],['Écrans','num'],['Création'],['Dernière action'],['Montant','num']],(report.carts||[]).map(r=>[date(r.created_at),pageName(r.event_id),number(r.props.screens),montage(r.props.montage),names[r.name]||r.name,money(r.props.totalCents)+(Number.isSafeInteger(r.props.totalCents)?r.props.amountBasis==='tax_included'?' TTC':' HT':'')]),{cards:true,empty:'Aucun panier suivi sur cette période'});
  table('pages',[['Page'],['Pages vues','num'],['Visiteurs','num']],(report.pages||[]).map(r=>[pageName(r.event_id),number(r.views),number(r.sessions)]));
  bars($('pagesChart'),(report.pages||[]).map(r=>({label:pageName(r.event_id),value:r.views})),{empty:'Aucune page vue mesurée'});
  const sourceName=s=>!s||s==='direct'?'Accès direct':/checkout\.stripe\.com$/.test(s)?'Retour depuis Stripe':s;
  const sources=new Map();for(const row of report.sources||[]){const key=sourceName(row.source);sources.set(key,(sources.get(key)||0)+row.views)}
  bars($('sourceChart'),[...sources].map(([label,value])=>({label,value})),{empty:'Aucune source mesurée'});
  table('sources',[['Source'],['Support'],['Campagne'],['Pages vues','num'],['Visiteurs','num']],(report.sources||[]).map(r=>[sourceName(r.source),r.medium||'—',r.campaign||'—',number(r.views),number(r.sessions)]));
  if(telemetry.interactions?.available){
   bars($('reachChart'),telemetry.interactions.sections.map(r=>({label:sectionNames[r.section]||r.section,value:r.seenSessions})),{empty:'Aucune lecture mesurée',sort:false,max:10,showShare:false});
   bars($('clickChart'),telemetry.interactions.sections.map(r=>({label:sectionNames[r.section]||r.section,value:r.clicks})),{empty:'Aucun clic mesuré',help:'Clarity montre toutes les zones cliquées.'});
   $('interactionNote').textContent=telemetry.interactions.truncated?'Basé sur les 1 000 dernières observations.':'';
  }else{blank($('reachChart'),'Lecture momentanément indisponible');blank($('clickChart'),'Clics momentanément indisponibles');$('interactionNote').textContent=''}
 }else{
  for(const id of ['trend','miniFunnel','rentalFunnel','quoteFunnel','packChart','designChart','funnelDetails','carts','pages','pagesChart','sourceChart','sources','reachChart','clickChart'])blank($(id),'Données de navigation indisponibles');
 }

 // Stripe
 if(stripe.notApplicable){for(const id of ['paymentChart','stockPayments'])blank($(id),'Page sur devis','Les demandes de devis ne passent pas par Stripe.');blank($('payments'),'—')}
 else if(stripe.available){
  for(const id of ['paymentChart','stockPayments'])stacked($(id),[{label:'Payées',value:stripe.paid,tone:'paid'},{label:'Ouvertes',value:stripe.open,tone:'held'},{label:'Expirées sans paiement',value:stripe.expired,tone:'neutral'},{label:'En attente bancaire',value:stripe.asyncPending,tone:'s1'}],{empty:'Aucune session Stripe sur cette période',help:'Une session est créée quand un client clique sur Payer.'});
  table('payments',[['Indicateur'],['Résultat','num']],[['Sessions créées',number(stripe.sessions)],['Payées',number(stripe.paid)],['Encore ouvertes',number(stripe.open)],['Expirées sans paiement',number(stripe.expired)],['Taux de paiement',!stripe.truncated&&stripe.sessions?`${Math.round(stripe.paid/stripe.sessions*100)} %`:'—'],['Remboursé TTC',money(stripe.refundedCents)]]);
 }else{for(const id of ['paymentChart','stockPayments'])blank($(id),'Stripe indisponible');blank($('payments'),'—')}

 $('notes').replaceChildren(...data.notes.map(text=>node('li',text)));
 const clarity=data.integrations.clarity;$('clarityCard').hidden=!clarity.configured;$('clarityActions').replaceChildren();
 if(clarity.configured)$('clarityActions').append(link('Cartes de chaleur',clarity.heatmapsUrl||clarity.url),link('Relire des visites',clarity.recordingsUrl||clarity.url));
 const integrations=[];const nf=node('div',undefined,'integration-note');nf.append(node('h3','Netlify : trafic du serveur'),node('p','Compte aussi les visites sans consentement. Non importé ici; selon votre forfait Netlify.'),link('Ouvrir Netlify',data.integrations.netlify.url));integrations.push(nf);
 const sf=node('div',undefined,'integration-note');sf.append(node('h3','Stripe : paiements et reçus'),node('p','Paiements, remboursements et reçus clients.'),link('Ouvrir Stripe',`https://dashboard.stripe.com/${data.environment==='test'?'test/':''}payments`));integrations.push(sf);
 if(data.integrations.ga4.configured){const ga=node('div',undefined,'integration-note');ga.append(node('h3','Google Analytics'),link('Ouvrir Google Analytics',data.integrations.ga4.url));integrations.push(ga)}
 $('integrations').replaceChildren(...integrations);
}
