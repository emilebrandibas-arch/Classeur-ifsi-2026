'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const script=fs.readFileSync(require('node:path').join(__dirname,'..','medicaments-recherche.js'),'utf8');
const specs=[
  ['60000001','MARQUE-A 500 mg, comprimé','PARACÉTAMOL','comprimé','orale','Commercialisée'],
  ['60000002','MARQUE-B 5000 mg, comprimé','PARACÉTAMOL','comprimé','orale','Non commercialisée'],
  ['60000003','MARQUE-C 500 mg, gélule','PARACÉTAMOL + CAFÉINE','gélule','orale','Commercialisée'],
  ['60000004','PARACETAMOL NOM 500 mg','AUTRE SUBSTANCE','gélule','orale','Commercialisée'],
  ['60000005','Référence D solution pour perfusion','PARACÉTAMOL','solution pour perfusion','intraveineuse','Commercialisée']
];
function render({ q='', champ='', cards=true, official=true, voie='', source='' }={}){
  const events={};
  const ids=['search','category','counter','results','more','rx-filter','source-filter','match-field','route-filter','clear','source-note'];
  const els=Object.fromEntries(ids.map(id=>[id,{value:id==='match-field'?'tout':'',innerHTML:'',textContent:'',addEventListener(e,fn){events[id+'_'+e]=fn},focus(){}}]));
  vm.runInNewContext(script,{
    window:{
      location:{search:'?q='+encodeURIComponent(q)+'&champ='+champ+'&voie='+voie+'&source='+source},
      IFSI_MEDICINES_ALL:cards?{families:[{family:'Douleur',group:'Traitement symptomatique'}],brands:[{name:'MARQUE A',dci:'PARACÉTAMOL',family:'Douleur'}]}:undefined,
      IFSI_BDPM_INDEX:official?{entries:specs,downloadedAt:'2026-01-01'}:undefined
    },
    document:{getElementById:id=>els[id],querySelectorAll:()=>[]},URLSearchParams
  });
  return {els,events};
}
const {els,events}=render({q:'paracetamol',champ:'dci'});
assert.match(els.counter.innerHTML,/1 fiche\(s\) IDE · 4 spécialité/);
assert.match(els.results.innerHTML,/60000003/);
assert.doesNotMatch(els.results.innerHTML,/60000004/);
els.search.value='MG 500 PARACETAMOL';els['match-field'].value='tout';events.search_input();
assert.match(els.results.innerHTML,/60000001/);
assert.match(els.results.innerHTML,/60000003/);
assert.doesNotMatch(els.results.innerHTML,/60000002/);
els['source-filter'].value='officiel';events['source-filter_change']();
assert.match(els.counter.innerHTML,/0 fiche\(s\) IDE/);
events.clear_click();assert.match(els.counter.innerHTML,/6 résultat/);
els.category.value='Traitement symptomatique';events.category_change();
assert.equal(els['source-filter'].value,'fiche');assert.match(els.counter.innerHTML,/0 spécialité/);
const a=render({cards:false, q:'60000002'}).els;
assert.match(a.results.innerHTML,/60000002/);
assert.match(a.results.innerHTML,/Non commercialisée/);
assert.match(render({official:false}).els['source-note'].textContent,/Index BDPM non chargé/);
const inject=render({q:'paracétamol',champ:'dci',voie:'injectable',source:'officiel'}).els;
assert.match(inject.counter.innerHTML,/1 résultat/);
assert.match(inject.results.innerHTML,/60000005/);
assert.doesNotMatch(inject.results.innerHTML,/60000001/);
assert.match(inject.results.innerHTML,/rubrique 4\.2/);
assert.match(inject.results.innerHTML,/href="\?q=PARAC%C3%89TAMOL&amp;champ=dci&amp;source=officiel&amp;voie=oral"/);
console.log('OK : recherche nom / DCI, accents, dosage exact, CIS, filtres, compteurs, absence de catalogue IDE ou BDPM.');
