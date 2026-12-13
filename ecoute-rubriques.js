(()=>{
'use strict';
const main=document.querySelector('main')||document.querySelector('article')||document.body;
const synth=window.speechSynthesis;
const loc=new URL(location.href);
const root=new URL(document.currentScript.src);root.pathname=root.pathname.replace(/ecoute-rubriques\.js$/,'');root.search='';root.hash='';
const routes={'medicaments':'medicaments.html','anatomie':'anatomie/index.html','planning':'planning.html','reperes':'reperes-calculs.html','prelevements':'prelevements-sanguins.html','abreviations':'echelles-abreviations.html'};
const bar=document.createElement('section');bar.setAttribute('aria-label','Audio du classeur');bar.style.cssText='max-width:68rem;margin:14px auto;padding:10px 14px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:#142e40;background:#eef7f7;border:1px solid #afc8cf;border-radius:10px;font:0.95rem system-ui;box-sizing:border-box';
const status=document.createElement('span');status.setAttribute('role','status');
const button=(text,action)=>{
 const b=document.createElement('button');b.type='button';b.textContent=text;b.style.cssText='font:inherit;padding:.45rem .65rem;background:white;color:#114c60;border:1px solid #779ba9;border-radius:7px;cursor:pointer';b.addEventListener('click',action);bar.append(b);return b
};
let seq=0,recognition=null,selection='';
function visibleText(el,{includeTables=false}={}){
 if(!el)return '';
 const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{
  acceptNode(n){
   const p=n.parentElement;if(!n.textContent.trim()||!p||p.closest('script,style,noscript,svg,[hidden],[aria-hidden="true"],button,select,input,textarea,nav,footer'+(includeTables?'':',table')))return NodeFilter.FILTER_REJECT;
   const details=p.closest('details:not([open])');if(details&&!p.closest('summary'))return NodeFilter.FILTER_REJECT;
   if(!p.getClientRects().length)return NodeFilter.FILTER_REJECT;
   return NodeFilter.FILTER_ACCEPT
  }
 });
 const chunks=[];while(walker.nextNode())chunks.push(walker.currentNode.textContent.trim());
 return chunks.join(' ');
}
const say=(text)=>{
 if(!synth||!window.SpeechSynthesisUtterance){status.textContent='Audio indisponible dans ce navigateur.';return}
 if(!text.trim()){status.textContent='Aucun texte lisible ici. Ouvre d’abord la fiche souhaitée.';return}
 const id=++seq;synth.cancel();
 const chunks=(text.slice(0,80000).match(/[^.!?;]+[.!?;]*/g)||[]).flatMap(x=>x.trim().match(/.{1,190}(?:\s|$)|\S+/g)||[]).filter(Boolean);
 let i=0;
 function next(){
  if(id!==seq||i>=chunks.length)return;
  const u=new SpeechSynthesisUtterance(chunks[i++]);u.lang='fr-FR';
  u.onstart=()=>{if(id===seq)status.textContent='Lecture en cours.'};
  u.onend=()=>{if(id===seq&&i>=chunks.length)status.textContent='Lecture terminée.';else next()};
  u.onerror=()=>{if(id===seq)status.textContent='Touche Écouter pour autoriser la lecture sur cet appareil.'};
  try{synth.speak(u)}catch{status.textContent='Impossible de démarrer la voix.'}
 }
 next();
};
const isDrugs=loc.pathname.endsWith('/medicaments.html');
function norm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim()}
function matchDrug(){
 const q=norm(document.getElementById('search')?.value);
 const all=[...document.querySelectorAll('#results details.drug')];
 const exact=all.filter(el=>{
  const dci=norm(el.querySelector('.dci')?.textContent).replace(/^dci /,'');
  const brand=norm(el.querySelector('.brand')?.textContent);
  return q&&(brand===q||dci===q);
 });
 if(exact.length===1)return exact[0];
 if(all.length===1)return all[0];
 return null;
}
function readCurrent(){
 if(selection){const t=selection;selection='';say(t);return}
 if(isDrugs){
  const open=[...document.querySelectorAll('#results details[open]')];
  const result=open.length===1?open[0]:matchDrug();
  if(!result){status.textContent='Ouvre une fiche médicament pour l’écouter, ou sélectionne un passage.';return}
  result.open=true;
  const text=visibleText(result);say('Fiche pédagogique. Vérifie le résumé officiel des caractéristiques du produit. '+text);return
 }
 say(visibleText(main));
}
function go(path,params={}){
 const u=new URL(path,root);for(const [k,v] of Object.entries(params))if(v)u.searchParams.set(k,v);
 location.assign(u.href)
}
function command(value){
 const plain=value.trim(),n=norm(plain);
 const drug=plain.match(/^(?:ouvre|ouvrir|cherche(?:r)?|affiche|[ée]coute(?:r)?|lis|lire)\s+(?:(?:la\s+)?fiche(?:\s+(?:du|de))?\s+)?(?:le\s+)?m[ée]dicament\s+(.+)$/i);
 if(drug){go(routes.medicaments,{q:drug[1].slice(0,100),ecouter:/^(?:[ée]coute|lis|lire)/i.test(plain)?'1':''});return}
 if(/^(?:stop|arrete|arreter)(?: la lecture| la voix)?$/.test(n)){++seq;synth?.cancel();status.textContent='Lecture arrêtée.';return}
 if(n==='pause'){synth?.pause();return}
 if(/^(?:reprends?|reprendre|continuer?)$/.test(n)){if(synth?.paused)synth.resume();else readCurrent();return}
 if(/^(?:lis|lire|ecoute|ecouter)(?: (?:le contenu|la rubrique|la page|la fiche|cette fiche|ici))?$/.test(n)){readCurrent();return}
 if(/^(?:reviens|retour|ouvre|ouvrir)(?: au| le| au menu du)? classeur$/.test(n)||n==='retour'){go('');return}
 if(/\b(?:quiz|lexique|semestre|definition|ue|u e|a4|a5|sommaire|juridique)\b/.test(n)){go('',{commande:plain.slice(0,160)});return}
 const key=Object.keys(routes).find(k=>n.endsWith(k));
 if(key){go(routes[key],{ecouter:/^(?:ecoute|lis|lire)/.test(n)?'1':''});return}
 if(isDrugs&&/^(?:ouvre|cherche|ecoute|lis)\s+/.test(n)){const q=plain.replace(/^\S+\s+/,'');go(routes.medicaments,{q:q.slice(0,100),ecouter:/^(?:ecoute|lis)/.test(n)?'1':''});return}
 status.textContent='Essaie « Lis cette rubrique », « Ouvre le quiz » ou « Retour au classeur ».';
}
const readBtn=button(isDrugs?'🔊 Écouter la fiche':'🔊 Écouter la rubrique',readCurrent);
button('Écouter la sélection',()=>{selection=window.getSelection()?.toString().trim()||'';if(selection)readCurrent();else status.textContent='Sélectionne d’abord un passage du texte.'});
button('Arrêter',()=>{++seq;synth?.cancel();status.textContent='Lecture arrêtée.'});
const Voice=window.SpeechRecognition||window.webkitSpeechRecognition;
button('🎙 Commande vocale',()=>{
 if(!Voice){status.textContent='Micro indisponible. Utilise Saisir une commande.';return}
 if(recognition){recognition.abort();return}
 try{
  recognition=new Voice();recognition.lang='fr-FR';recognition.continuous=false;
  recognition.onstart=()=>{status.textContent='Parle maintenant.'};
  recognition.onresult=e=>{const transcript=e.results[e.resultIndex??0]?.[0]?.transcript;if(transcript)command(transcript)};
  recognition.onerror=()=>{status.textContent='Micro non disponible ou commande non entendue.'};
  recognition.onend=()=>{recognition=null};
  recognition.start()
 }catch{recognition=null;status.textContent='Impossible de démarrer le micro.'}
});
button('Saisir une commande',()=>{const v=window.prompt('Exemples : Lis cette rubrique, Ouvre médicament paracétamol, Retour au classeur.');if(v)command(v)});
bar.append(status);
if(main===document.body)main.prepend(bar);else main.before(bar);
if(isDrugs){
 const results=document.querySelector('#results');
 results?.addEventListener('toggle',event=>{
  const d=event.target;
  if(!d.open||!d.classList?.contains('drug')||d.querySelector('[data-voice-drug]'))return;
  const speak=document.createElement('button');speak.type='button';speak.dataset.voiceDrug='1';speak.textContent='🔊 Écouter cette fiche';
  speak.onclick=()=>say('Fiche pédagogique. '+visibleText(d));d.querySelector('summary')?.after(speak)
 },true);
 const chosen=matchDrug();if(chosen)chosen.open=true;
}
if(loc.searchParams.get('ecouter')==='1'){status.textContent='Appuie sur '+readBtn.textContent+' pour démarrer la voix.';if(isDrugs&&matchDrug())readCurrent()}
window.addEventListener('pagehide',()=>{++seq;synth?.cancel();recognition?.abort()});
})();
