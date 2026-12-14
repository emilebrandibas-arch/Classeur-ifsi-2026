/* Cahier de simulation IFSI : corrections différées, aucune donnée transmise. */
(() => {
'use strict';
const workbook=window.IFSI_DOSE_WORKBOOK;
const E=v=>esc(String(v??''));
const modal=document.querySelector('#modalLayer');
const btn=(id,label,primary=false)=>'<button type="button" class="btn'+(primary?' primary':'')+'" id="'+id+'">'+label+'</button>';
const topics=['Problèmes de santé et signes','Risques et complications','Réactions humaines et ressources','Priorité, objectifs et actions','Parcours de soins et réévaluation'];
const close='<div class="ex-actions">'+btn('closeModal','Fermer')+'</div>';
const style=document.createElement('style');style.textContent='.ex-grid{display:grid;gap:12px}.ex-nav,.ex-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.ex-grid textarea{width:100%;min-height:68px}.ex-grid input,.ex-grid select,.ex-grid button,.ex-nav button{min-height:42px}.ex-grid article,.ex-reminder{padding:12px;border:1px solid #cfdbd9;border-radius:12px;background:#f6faf8}.ex-grid details{padding:10px;border:1px solid #cfdbd9;border-radius:9px}.ex-grid summary{cursor:pointer;font-weight:650}.ex-grid :focus-visible,.ex-nav :focus-visible{outline:2px solid #185c68;outline-offset:3px}.ex-grid .ex-work{white-space:pre-wrap;overflow-wrap:anywhere}.ex-grid label{font-size:.87rem}.ex-grid h3{margin:.4em 0}';document.head.append(style);
const list=arr=>'<ol>'+arr.map(x=>'<li>'+E(x)+'</li>').join('')+'</ol>';
const query=(root,id)=>root.querySelector('#'+id);
const format=workbook.format;
const parse=s=>{const t=s.trim().replace(/[\s\u00a0\u202f]/g,'').replace(',','.');return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(t)?Number(t):NaN};
let savedCases;
function newSeries(theme,count){
 const list=workbook.entries.flatMap(([key])=>theme&&key!==theme?[]:Array.from({length:12},(_,i)=>workbook.create(key,i)));
 for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
 return count?list.slice(0,count):list;
}
function open(initial='formules'){
 showModal('<h2>Cahier d’exercices IFSI</h2><p>Situations et produits fictifs pour la révision. Ce cahier n’est ni une prescription ni un protocole de soins. En stage, suis la prescription, les procédures du service et l’encadrement.</p><div class="ex-nav" aria-label="Rubriques du cahier">'+btn('exFormules','Formules',true)+btn('exDoses','Calculs de doses',true)+btn('exCases','Cas cliniques (TP)',true)+'</div><div id="ifsiWorkbook" class="ex-grid"></div>'+close);
 const root=modal.querySelector('#ifsiWorkbook'),by=id=>query(root,id);
 let recent='formules',change=0;
 const set=(name,html)=>{recent=name;root.innerHTML=html;for(const [id,key] of [['exFormules','formules'],['exDoses','doses'],['exCases','cas']])modal.querySelector('#'+id).setAttribute('aria-pressed',String(key===name))};
 const read=(title,body)=>'<article><h3>'+E(title)+'</h3>'+body+'</article>';
 const formulas=()=>{
  change++;
  set('formules',read('Méthode en quatre étapes',list(['Relève ce qui est demandé et l’unité du résultat.','Convertis les données pour utiliser des unités cohérentes.','Écris la formule, remplace par les valeurs, puis calcule.','Vérifie l’ordre de grandeur et rédige une phrase complète avec l’unité.']))+
  workbook.entries.map(([key,f])=>{const example=f.create(2);return '<details><summary>'+E(f.title)+'</summary><p><b>'+E(f.formula)+'</b></p><p>'+E(f.tip)+'</p><p><b>Exemple :</b> '+E(example.q)+'</p>'+list(example.lines)+'<p>'+E(example.phrase)+'</p></details>'}).join('')+
  '<p><a href="https://www.omedit-centre.fr/medias/B-A-BA_PCA.pdf" target="_blank" rel="noopener noreferrer">Repère OMéDIT : lien entre concentration et débit</a>.</p>'+btn('exGo','Faire une série de calculs',true));
  by('exGo').onclick=setup;
 };
 let config={theme:'',size:10},series=[],answers=[],index=0;
 const setup=()=>{
  change++;
  set('doses','<h3>Calculs de doses · '+workbook.size+' exercices</h3><p>Pose chaque calcul, donne le chiffre et formule ta réponse. La note porte sur le chiffre dans l’unité demandée ; le corrigé permet de vérifier tes étapes et ta phrase.</p><label>Thème<select id="exTheme"><option value="">Tous les thèmes</option>'+workbook.entries.map(([k,f])=>'<option value="'+k+'">'+E(f.title)+'</option>').join('')+'</select></label><label>Longueur<select id="exSize"><option value="5">5 exercices</option><option value="10">10 exercices</option><option value="20">20 exercices (ou toute la sélection)</option><option value="0">Toute la sélection</option></select></label>'+btn('exStart','Commencer la série',true));
  by('exTheme').value=config.theme;by('exSize').value=String(config.size);
  by('exStart').onclick=()=>{config={theme:by('exTheme').value,size:Number(by('exSize').value)};series=newSeries(config.theme,config.size);restart()};
 };
 function restart(){index=0;answers=series.map(()=>({work:'',value:'',sentence:''}));showQuestion()}
 function showQuestion(){
  const q=series[index],a=answers[index];
  set('doses','<p>Exercice '+(index+1)+' sur '+series.length+'</p>'+read('Énoncé','<p id="workbookReadable">'+E(q.q)+'</p>')+
    '<label>Pose ton calcul<textarea id="exWork" rows="3" placeholder="Indique la formule, les conversions et le calcul…"></textarea></label>'+
    '<label>Résultat chiffré ('+E(q.unit)+')<input id="exValue" type="text" inputmode="decimal" autocomplete="off"></label>'+
    '<label>Réponse rédigée avec l’unité<textarea id="exSentence" rows="2" placeholder="Dans … mL, il y a … mg."></textarea></label><p id="exFeedback" role="status"></p><div class="ex-actions">'+btn('exPrevious','Précédent')+btn('exNext',index===series.length-1?'Voir le corrigé et ma note':'Suivant',true)+'</div>');
  for(const [id,key] of [['exWork','work'],['exValue','value'],['exSentence','sentence']]){const field=by(id);field.value=a[key];field.oninput=()=>{a[key]=field.value}};
  by('exPrevious').disabled=!index;
  by('exPrevious').onclick=()=>{index--;showQuestion()};
  by('exNext').onclick=()=>{if(!Number.isFinite(parse(a.value))){by('exFeedback').textContent='Entre le résultat sous forme de nombre (virgule acceptée).';by('exValue').focus();return}if(index===series.length-1)correctDoses();else{index++;showQuestion()}};
 }
 function correctDoses(){
  const ok=series.map((q,i)=>Math.abs(parse(answers[i].value)-q.result)<=1e-7*Math.max(1,Math.abs(q.result)));
  const score=ok.filter(Boolean).length;
  set('doses','<h3 id="exScore" role="status">Note : '+format(Math.round(score/series.length*200)/10)+' / 20 · '+score+' / '+series.length+'</h3>'+
   series.map((q,i)=>read((i+1)+'. '+(ok[i]?'✓ Correct':'À revoir'),'<p>'+E(q.q)+'</p><p><b>Ta réponse :</b> '+E(answers[i].value)+' '+E(q.unit)+'</p><p><b>Ton calcul :</b> <span class="ex-work">'+E(answers[i].work||'Non renseigné')+'</span></p><p><b>Ta phrase :</b> '+E(answers[i].sentence||'Non renseignée')+'</p>'+list(q.lines)+'<p><b>Réponse attendue :</b> '+E(q.phrase)+'</p>')).join('')+
   '<div class="ex-actions">'+btn('exRetry','Refaire la même série')+btn('exNew','Choisir une nouvelle série',true)+'</div>');
  by('exRetry').onclick=restart;by('exNew').onclick=setup;by('exScore').scrollIntoView?.({block:'nearest'});
 }
 let cases=[],selected=0,drafts=[];
 async function caseList(){
  const id=++change;
  set('cas','<p role="status">Chargement des cas cliniques…</p>');
  try{
   const release=window.__IFSI_RELEASE__?.sha||'1';
   savedCases??=fetch('./exercices-cas.json?v='+encodeURIComponent(release)).then(r=>{if(!r.ok)throw Error('Cas indisponibles');return r.json()}).catch(e=>{savedCases=null;throw e});
   cases=await savedCases;
   if(id!==change||!root.isConnected)return;
   set('cas',read('Méthode trifocale et parcours de soins','<p><b>1.</b> Pars des problèmes de santé et des signes observés. <b>2.</b> Distingue les risques de ce qui est déjà présent. <b>3.</b> Identifie les réactions et ressources de la personne. Puis priorise : qui intervient, quand, avec quelles transmissions et quels critères de réévaluation ?</p>')+
    '<p>'+cases.length+' TP fictifs, avec corrigés argumentés. Les réponses rédigées ne sont pas notées automatiquement : plusieurs analyses sont recevables si elles s’appuient sur les données du cas.</p><label>Choisir une situation<select id="exCasePick">'+cases.map((c,i)=>'<option value="'+i+'">'+E(c.title)+' · '+E(c.setting)+'</option>').join('')+'</select></label>'+
    btn('exOpenCase','Ouvrir le cas',true)+'<p><a href="https://ifsi-ifas.ch-chartres.fr/sites/default/files/Livret%20d-accueil%20%20CDEN_23_01_2023-V4.pdf#page=10" target="_blank" rel="noopener noreferrer">IFSI de Chartres : repères sur le modèle trifocal</a>.</p>');
   by('exCasePick').value=String(selected);by('exOpenCase').onclick=()=>{selected=Number(by('exCasePick').value);drafts=topics.map(()=>'');showCase()};
  }catch{if(id===change&&root.isConnected)set('cas','<p role="alert">Impossible de charger les cas. Réessaie dans quelques instants.</p>')}
 }
 function showCase(){
  const c=cases[selected];
  set('cas',read(c.title,'<p><b>'+E(c.setting)+'</b></p><p id="workbookReadable">'+E(c.stem)+'</p>')+
   topics.map((t,i)=>'<label>'+E(t)+'<textarea id="exCase'+i+'" rows="3"></textarea></label>').join('')+
   '<p>Ne saisis pas de données de patient réel. Tes réponses restent dans cet onglet et ne sont pas envoyées.</p><div class="ex-actions">'+btn('exList','Autre cas')+btn('exCompare','Comparer avec le corrigé',true)+'</div>');
  topics.forEach((_,i)=>{const f=by('exCase'+i);f.value=drafts[i];f.oninput=()=>{drafts[i]=f.value}});
  by('exCompare').onclick=correctCase;by('exList').onclick=caseList;
 }
 function correctCase(){
  const c=cases[selected];
  set('cas','<h3 id="exScore" role="status">Corrigé proposé : '+E(c.title)+'</h3>'+
    topics.map((t,i)=>read(t,'<p><b>Ton analyse :</b> <span class="ex-work">'+E(drafts[i]||'Non renseignée')+'</span></p><p><b>Repères du corrigé :</b> '+E(c.correction[i])+'</p>')).join('')+
    '<div class="ex-actions">'+btn('exAmend','Reprendre mon analyse')+btn('exReset','Refaire ce cas')+btn('exChoose','Choisir un autre cas',true)+'</div>');
  by('exAmend').onclick=showCase;by('exReset').onclick=()=>{drafts=topics.map(()=>'');showCase()};by('exChoose').onclick=caseList;by('exScore').scrollIntoView?.({block:'nearest'});
 }
 modal.querySelector('#closeModal').onclick=closeModal;
 modal.querySelector('#exFormules').onclick=formulas;modal.querySelector('#exDoses').onclick=setup;modal.querySelector('#exCases').onclick=caseList;
 if(initial==='doses')setup();else if(initial==='cas')caseList();else formulas();
}
window.openIfsiWorkbook=open;
document.querySelector('[data-ifsi-workbook]')?.addEventListener('click',()=>open());
if(new URLSearchParams(location.search).get('section')==='exercices')open();
})();
