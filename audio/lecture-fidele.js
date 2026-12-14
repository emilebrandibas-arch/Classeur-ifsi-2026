/* Le texte vient du PDF en cours. Les adaptations ci-dessous ne concernent que la diction. */
(function(root){
'use strict';
const expansions=Object.freeze({
 CM:'cours magistral',TD:'travaux dirigés',TP:'travaux pratiques',UE:'unité d’enseignement',
 QCM:'questionnaire à choix multiples',IFSI:'institut de formation en soins infirmiers',
 ESI:'étudiant en soins infirmiers',DEI:'diplôme d’État infirmier',
 OMS:'Organisation mondiale de la santé',HAS:'Haute Autorité de santé',
 ARS:'agence régionale de santé',ANSM:'Agence nationale de sécurité du médicament',
 CPAM:'caisse primaire d’assurance maladie',ONU:'Organisation des Nations unies',
 ADN:'acide désoxyribonucléique',ARN:'acide ribonucléique',ATP:'adénosine triphosphate',
 ECG:'électrocardiogramme',IRM:'imagerie par résonance magnétique',
 VIH:'virus de l’immunodéficience humaine',VHB:'virus de l’hépatite B',VHC:'virus de l’hépatite C',
 INR:'rapport international normalisé',BPCO:'bronchopneumopathie chronique obstructive',HTA:'hypertension artérielle',AVC:'accident vasculaire cérébral',
 RCP:'résumé des caractéristiques du produit',DCI:'dénomination commune internationale',
 EPI:'équipement de protection individuelle',AES:'accident d’exposition au sang',
 NFS:'numération formule sanguine',ECBU:'examen cytobactériologique des urines',
 RAI:'recherche d’anticorps irréguliers',IMC:'indice de masse corporelle',
 IV:'intraveineuse',IM:'intramusculaire',SC:'sous-cutanée',FHA:'friction hydroalcoolique',
 DM:'dispositif médical',PUI:'pharmacie à usage intérieur',AMM:'autorisation de mise sur le marché',
 LP:'libération prolongée',FC:'fréquence cardiaque',FR:'fréquence respiratoire',
 PAS:'pression artérielle systolique',PAD:'pression artérielle diastolique',PAM:'pression artérielle moyenne',
 EVA:'échelle visuelle analogique',ETP:'éducation thérapeutique du patient',
 ORL:'oto-rhino-laryngologie',EHPAD:'établissement d’hébergement pour personnes âgées dépendantes',
 HAD:'hospitalisation à domicile',SMUR:'structure mobile d’urgence et de réanimation',
 CHU:'centre hospitalier universitaire',BMR:'bactérie multirésistante',
 AINS:'anti-inflammatoires non stéroïdiens',NANDA:'nanda',
 SRAA:'système rénine angiotensine aldostérone',SNC:'système nerveux central',
 SCA:'syndrome coronarien aigu',TVP:'thrombose veineuse profonde',
 RGO:'reflux gastro-œsophagien',IST:'infection sexuellement transmissible',
 GDS:'gaz du sang',DFG:'débit de filtration glomérulaire',VGM:'volume globulaire moyen',
 CRP:'protéine C réactive',BU:'bandelette urinaire',LCR:'liquide céphalorachidien',
 PDF:'document numérique',CSP:'Code de la santé publique',
 UV:'ultraviolets',SNCF:'Société nationale des chemins de fer français'
});
const headings=new Set(['PAS','FR','FC','IM','IV','SC']);
const denied=/(?:\bPatrick[\s\u00a0]+)?\b[kc]ar[cs][eé]nt[iy]\b/giu;
function pronounce(text){
 let s=String(text||'').normalize('NFC').replace(denied,'')
  .replace(/(?<![\p{L}\p{N}])(?:\p{Lu}[\p{Zs}\t]){2,}\p{Lu}(?![\p{L}\p{N}])/gu,run=>run.replace(/\s+/gu,''))
  .replace(/\b(?:C[ \t]+M|T[ \t]+[DP])\b/g,m=>m.replace(/\s+/gu,''))
  .replace(/\bI\s*\.?\s*D\s*\.?\s*E\b/gu,'IDE')
  .replace(/\bS\s*([1-6])\b/g,'semestre $1')
  .replace(/\b(CM|TD|TP)\s*(\d+)\b/gi,(_,k,n)=>expansions[k.toUpperCase()]+' '+n)
  .replace(/\bUE\s*([A-E])\s*([1-6])\b/gi,(_,k,n)=>'unité d’enseignement '+k.toLowerCase()+' '+n)
  .replace(/\bA([45])\b/g,'format a $1');
 s=s.replace(/(?<!\p{L})\p{Lu}[\p{Lu}\p{M}]{1,}(?!\p{L})/gu,(w,offset,source)=>{
  if(w==='IDE')return 'i, dé, euh';
  if(w==='PAS'){
   // Leçon en capitales (« NE PAS… ») vs abréviation tensionnelle.
   const before=source.slice(Math.max(0,offset-6),offset);
   const after=source.slice(offset+w.length);
   if(/\b(?:NE|N’|n’|ne)\s*$/i.test(before)||!/^\s*(?:[:=<>≥≤\d(]|mmHg)/i.test(after))return 'pas';
  } else if(headings.has(w)&&/^\p{Lu}{2,}\s+/u.test(source.slice(offset+w.length).trimStart())) return w.toLocaleLowerCase('fr-FR');
  return expansions[w]||w.toLocaleLowerCase('fr-FR');
 });
 return s.replace(/\s+([,;:.!?])/gu,'$1').replace(/[ \t]{2,}/g,' ').trim();
}
const numbers={un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6};
function speechWords(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
function unitIntent(input,unitNames={}){
 const words=speechWords(input);
 const hasDefinition=/\b(?:definition|lexique|signifie|veut dire)\b/.test(words);
 if(hasDefinition||/^(?:cherche|chercher|recherche|trouve)\b/.test(words))return null;
 const n='(1|2|3|4|5|6|un|une|deux|trois|quatre|cinq|six)';
 const unit='(?:ue|u e|eu|euh|u h e|unite(?: d enseignement)?)';
 const letter='(a|be|b|ce|c|de|d|e)';
 const format=words.match(/\b(?:en (?:format )?|format |sur (?:le )?classeur |(?:la |les )?fiches? )a\s*(4|5|quatre|cinq)\b/);
 const main=format?words.replace(format[0],' ').replace(/ +/g,' ').trim():words;
 const exact=main.match(new RegExp('(?:^| )'+unit+' *'+letter+' *'+n+'(?= |$)'));
 const explicitName=Object.entries(unitNames).find(([,title])=>main.includes(speechWords(title)));
 const opening=/^(?:ouvre|ouvrir|affiche|afficher|va|aller|passe|selectionne|choisis)\b/.test(main);
 const listening=/^(?:ecoute(?:r)?|lis|lire|mets|mettre|lance(?:r)?|demarre(?:r)?)\b/.test(main)||/\b(?:et|puis|pour) (?:en (?:faire|lancer) la lecture|(?:la |le )?(?:lis|lit|lire|ecoute|ecouter)|(?:commence|lance|demarre|lancer|demarrer) (?:la lecture|l audio)|(?:fais|faire) (?:moi )?(?:la lecture|lire))\b/.test(main);
 const bare=(!exact&&(opening||listening||new RegExp('^'+letter+' *'+n+'$').test(main)))?main.match(new RegExp('(?:^| )'+letter+' *'+n+'(?= |$)')):null;
 const generic=main.match(new RegExp('(?:^| )'+unit+' +'+n+'(?= |$)'));
 const m=exact||bare;
 const key=m?m[1][0].toUpperCase()+String(numbers[m[2]]||m[2]):explicitName?.[0]||(generic?'A'+String(numbers[generic[1]]||generic[1]):'');
 if(!key)return null;
 return {key,play:listening,format:format?'A'+String(numbers[format[1]]||format[1]):'',explicit:!!(exact||explicitName||generic),sem:(main.match(/\b(?:semestre|s) ?(1|2|3|4|5|6|un|une|deux|trois|quatre|cinq|six)\b/)||[])[1]||''};
}
function recognitionCommand(variants,names,available){
 const top=variants[0]||'';
 const first=unitIntent(top,names), topWords=speechWords(top);
 if(first&&available(first.key))return top;
 if(/\b(?:lexique|definition|medicaments?|quiz)\b/.test(topWords)||!/\b(?:ouvre|ouvrir|affiche|ecoute|lis|lire|ue|u e|unite)\b/.test(topWords))return top;
 for(const v of variants.slice(1)){
  const found=unitIntent(v,names);
  if(!found||!available(found.key))continue;
  if((first?.play||/^(?:lis|lire|ecoute)\b/.test(topWords)||/\b(?:lecture|lis la)\b/.test(topWords))&&!found.play)
   return 'Écoute '+v.replace(/^(?:ouvre|ouvrir|affiche|afficher)\s+/i,'');
  return v;
 }
 return top;
}
function pdfPage(data){
 // Utilise l’ordre du flux PDF au lieu d’assembler les colonnes sur un même rang.
 // Ne supprime ni titres, ni cellules, ni légendes, ni références du cours.
 const out=[];let last=null,newline=false;
 for(const item of data.items??[]){
  if(typeof item.str!=='string') continue;
  const t=item.str.normalize('NFC');
  if(!t.trim()){if(t.length&&last)last.space=true;if(item.hasEOL)newline=true;continue;}
  const [a,b,c,d,x,y]=item.transform??[1,0,0,1,0,0];
  const size=Math.hypot(c,d)||Math.hypot(a,b)||10;
  if(last){
   const dy=last.y-y;
   const gap=x-last.right;
   const same=!newline&&Math.abs(dy)<Math.max(1,size*.19);
   const joined=same&&Math.abs(gap)<Math.max(.5,size*.105)&&!last.space&&!/^\s/u.test(t);
   if(!joined){
    if(same&&gap>size*0.52&&gap<=size*2.6&&/^\p{Lu}$/u.test(last.text)&&/^\p{Lu}$/u.test(t.trim())) out.push('  ');
    else if(dy < -size*.7 || dy > Math.max(12,Math.max(size,last.size)*1.58) || (same&&gap>size*2.6)){
     // Sépare les cellules, encarts et paragraphes; n’intercale pas de nouveaux mots.
     if(!/[\s.!?;:]$/u.test(last.text))out.push('.');
     out.push('\n');
    }else out.push(' ');
   }
  }
  out.push(t.trim());
  last={x,y,size,right:x+(item.width||0),text:t.trim(),space:/\s$/u.test(t)};
  newline=!!item.hasEOL;
 }
 return out.join('').replace(/\u00ad/g,'').replace(/ *\n */g,'\n').trim();
}
function chunks(text){
 const spans=pronounce(text).split(/(?<=[.!?;:])\s+|\n+/gu);
 const result=[];
 for(const span of spans){
  let chunk='';
  for(const token of span.trim().split(/\s+/u).filter(Boolean)){
   if(chunk&&chunk.length+token.length+1>200){result.push(chunk);chunk='';}
   chunk+=(chunk?' ':'')+token;
  }
  if(chunk)result.push(chunk);
 }
 return result;
}
const api={pronounce,pdfPage,chunks,speechWords,unitIntent,recognitionCommand};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.IFSI_FIDELITE_AUDIO=api;
})(typeof globalThis!=='undefined'?globalThis:this);
