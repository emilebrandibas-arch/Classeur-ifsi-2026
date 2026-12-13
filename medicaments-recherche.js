/* Recherche unifiée : fiches IDE rédigées + index officiel BDPM. */
(() => {
  'use strict';
  const curated = window.IFSI_MEDICINES_ALL;
  const bdpm = window.IFSI_BDPM_INDEX;
  const care = window.IFSI_NURSING_DETAILS;
  const molecularCare = window.IFSI_NURSING_MOLECULES;
  const $ = id => document.getElementById(id);
  const search = $('search'), category = $('category'), counter = $('counter');
  const result = $('results'), more = $('more'), rxFilter = $('rx-filter');
  const rules = window.IFSI_IDE_RX;
  const rxFor = b => rules?.evaluate(b) || {type:'non_evalue',reason:'Non évalué',conditions:'Vérifier la réglementation'};
  const rxMark = x => {
    if(x.type==='non_evalue')return '';
    const isNew=x.period==='nouveau';
    const label=isNew?'Nouveau droit de prescription IDE (2026)':'Droit IDE déjà existant avant 2026';
    const renewal=x.type==='renouvellement'?' · Renouvellement uniquement':'';
    return '<span class="prescription-mark '+(isNew?'new':'prior')+'">'+esc(label+renewal)+'</span>';
  };
  const rxDetails = x => x.type==='non_evalue'
    ? '<p><b>Prescription IDE :</b> non évaluée automatiquement pour cette spécialité. Absence de marquage ≠ interdiction.</p>'
    : '<p class="rx-info"><b>Prescription infirmière :</b> '+esc(x.reason)+'<br><b>Catégorie :</b> '+esc(x.period==='ancien'?'Déjà prescriptible avant 2026':'Nouveau droit de prescription 2026')+'<br><b>Conditions :</b> '+esc(x.conditions)+'<br><a href="'+esc(x.source)+'" target="_blank" rel="noopener noreferrer">Consulter le texte juridique officiel</a> · vérification documentaire du '+esc(x.verifiedOn)+'</p>';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const words = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z0-9]+/g) || [];
  const families = new Map((curated?.families || []).map(f => [f.family, f]));
  const cards = (curated?.brands || []).map(b => ({...b, kind:'fiche', rx:rxFor(b)}));
  const records = (bdpm?.entries || []).map(([cis,name,dci,form,route,status]) => ({
    cis,name,dci,form,route,status,kind:'officiel',rx:rxFor({name,dci,form,route})
  }));
  const counts = $('source-filter'), field = $('match-field'), pathway = $('route-filter');
  const routeTypes=b=>{
    const f=norm([b.form,b.route,b.name].filter(Boolean).join(' '));
    return {
      oral:/orale?|peros|comprime|gelule|pastille|buvable|gommeamacher/.test(f)&&!/vaginal|sublingual|oromucosal|gingival/.test(f),
      injectable:/inject|perfusion|intraveine|intramuscul|souscutan|intrader|intrathec|intravitr/.test(f)
    };
  };
  const fullName=b=>'https://base-donnees-publique.medicaments.gouv.fr/medicament/'+encodeURIComponent(b.cis)+'/extrait';
  const queryLink=(dci,voie)=>'?q='+encodeURIComponent(dci)+'&champ=dci&source=officiel&voie='+encodeURIComponent(voie);
  const related=b=>{
    const dci=String(b.dci||'').trim();
    if(!dci)return '';
    return '<p><b>Présentations de la même substance :</b> <a href="'+esc(queryLink(dci,'oral'))+'">Orales</a> · <a href="'+esc(queryLink(dci,'injectable'))+'">Injectables / perfusions</a>. Selon les résultats de l’index ; formes et voies non interchangeables.</p>';
  };
  const categoryByDci=new Map();
  for(const b of cards){
    const key=norm(b.dci),name=families.get(b.family)?.family;
    if(key&&name){const list=categoryByDci.get(key)||new Set();list.add(name);categoryByDci.set(key,list)}
  }
  const familyLabel=b=>{
    if(b.kind==='fiche')return families.get(b.family)?.family||b.family||'Voir la classe pharmacothérapeutique au RCP (rubrique 5.1).';
    const matches=categoryByDci.get(norm(b.dci));
    return matches?.size===1?[...matches][0]+' (repère pédagogique par substance ; vérifier la rubrique 5.1 du RCP de cette présentation).':'Voir la classe pharmacothérapeutique au RCP (rubrique 5.1).';
  };
  const labelNumber=n=>n.toLocaleString('fr-FR');
  const all = [...cards,...records].map(b=>{
    const f=families.get(b.family);
    const nw=words(b.name), dw=words(b.dci);
    return {...b,n:norm(b.name),d:norm(b.dci),nw,dw,allWords:[...nw,...dw,...words(b.form),...words(b.route),...words(b.cis),...words(b.family),...words(f?.group)]};
  }).sort((a,b) => a.name.localeCompare(b.name,'fr',{sensitivity:'base'}));
  const categories = [...new Set([...families.values()].map(f => f.group).filter(Boolean))].sort((a,b) => a.localeCompare(b,'fr',{sensitivity:'base'}));
  category.innerHTML = '<option value="">Tous les groupes thérapeutiques</option>' + categories.map(x => '<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');
  let limit = 48;
  const ranking = (b,query,mode) => {
    const {joined, tokens} = query;
    if(!joined) return 0;
    const matches=(wordList)=>tokens.every(t=>wordList.some(w=>w===t||(t.length>=3&&/^[a-z]/.test(t)&&w.startsWith(t))));
    // Matching tokens separately makes the order and accents optional, without
    // treating a short dosage as a substring of a different number.
    let score=Infinity;
    if(mode!=='dci'&&b.n===joined)score=0;
    if(mode!=='nom'&&b.d===joined)score=Math.min(score,2);
    if(mode==='tout'&&String(b.cis || '')===joined)score=Math.min(score,1);
    const canJoin=tokens.length===1 && /^[a-z]+$/.test(joined);
    if(mode!=='dci'&&matches(b.nw))score=Math.min(score,4);
    if(mode!=='nom'&&matches(b.dw))score=Math.min(score,6);
    if(mode==='tout'&&matches(b.allWords))score=Math.min(score,8);
    if(canJoin&&joined.length>=3){
      if(mode!=='dci'&&b.n.includes(joined))score=Math.min(score,10);
      if(mode!=='nom'&&b.d.includes(joined))score=Math.min(score,12);
    }
    return score===Infinity?Infinity:score+(b.kind==='fiche'?0:1);
  };
  const para = (label, value, style) => value ? '<p'+(style?' class="'+esc(style)+'"':'')+'><b>'+esc(label)+' :</b> '+esc(value)+'</p>' : '';
  const careSection = b => {
    const f = care?.families?.[b.family] || {};
    const molecule = molecularCare?.molecules?.[b.dci] || {};
    const global = care?.global || {};
    return '<section class="ide-care" aria-label="Surveillances IDE pédagogiques">'+
      '<h4>Préparation et sécurité</h4>'+
      para('Contrôles communs',global.checks)+
      para('Avant administration — vigilance par famille',f.before)+
      (molecule.special ? para('Point spécifique de la molécule',molecule.special,'molecule-point') :
        '<p class="care-caution">Ce médicament dispose de repères par famille, pas encore d’une note spécifique de molécule. Vérifier son RCP.</p>')+
      '<h4>Suivi et accompagnement</h4>'+
      para('Surveillances complémentaires',f.follow)+
      para('Points de surveillance propres à la molécule',molecule.follow)+
      para('Éducation et conseils au patient',f.education)+
      para('Réévaluation et traçabilité',global.evaluation)+
      '<p class="care-caution">'+esc(global.scope || 'Synthèse pédagogique : confirmer avec le RCP et le protocole du service.')+'</p>'+
      '</section>';
  };
  const itemFiche = b => {
    const f = families.get(b.family) || {};
    const ref = b.url ? '<a href="'+esc(b.url)+'" target="_blank" rel="noopener noreferrer">RCP / base officielle</a>' : '<a href="https://base-donnees-publique.medicaments.gouv.fr/" target="_blank" rel="noopener noreferrer">Rechercher dans la base publique</a>';
    const vid = b.vidalUrl ? '<a href="'+esc(b.vidalUrl)+'" target="_blank" rel="noopener noreferrer">Fiche VIDAL</a>' : '';
    return '<details class="drug"><summary><span class="names"><strong class="brand">'+esc(b.name)+'</strong><span class="dci">DCI : '+esc(b.dci)+'</span><span class="group">Fiche IDE · '+esc(f.group || '')+' · '+esc(f.family || b.family)+'</span>'+rxMark(b.rx)+'</span><span class="plus" aria-hidden="true">+</span></summary>'+
      '<div class="info"><div class="care-state">Fiche infirmière enrichie · repères par famille, précisions par molécule lorsqu’elles existent</div>'+rxDetails(b.rx)+'<p><b>Indications / rôle :</b> '+esc(f.aim || 'Consulter le RCP de cette spécialité.')+'</p><p><b>Rôle IDE :</b> '+esc(f.nurse || 'Vérifier prescription et protocole.')+'</p><p><b>Surveillance :</b> '+esc(f.monitor || 'À adapter à la molécule et au patient.')+'</p>'+
      '<p><b>Famille :</b> '+esc(familyLabel(b))+'</p><p><b>Posologie et administration :</b> sélectionner la présentation exacte dans la BDPM puis consulter la rubrique 4.2 de son RCP. Aucune posologie unique par marque ou DCI.</p>'+related(b)+
      '<p class="alert"><b>Signes d’alerte :</b> '+esc(f.alarm || 'Toute réaction indésirable grave ou aggravation clinique.')+'</p>'+careSection(b)+'<div class="refs">'+ref+vid+'<a href="https://www.has-sante.fr/jcms/c_1104569/fr/guide-outils-securisation-autoevaluation-administration-medicaments-partie2-mettre-en-oeuvre" target="_blank" rel="noopener noreferrer">Guide HAS des 5 B</a></div></div></details>';
  };
  const itemOfficial = b => {
    const url=fullName(b);
    const rcp=url;
    return '<details class="drug"><summary><span class="names"><strong class="brand">'+esc(b.name)+'</strong><span class="dci">Substance(s) active(s) : '+esc(b.dci || 'Voir RCP')+'</span><span class="group">Référence BDPM · fiche officielle de spécialité</span>'+rxMark(b.rx)+'</span><span class="plus" aria-hidden="true">+</span></summary>'+
      '<div class="info">'+rxDetails(b.rx)+'<p><b>Forme :</b> '+esc(b.form || 'Voir RCP')+'</p><p><b>Voie(s) :</b> '+esc(b.route || 'Voir RCP')+'</p><p><b>État de commercialisation (export BDPM) :</b> '+esc(b.status || 'Non renseigné')+'</p>'+
      '<p><b>Famille :</b> '+esc(familyLabel(b))+'</p><p><b>Posologie et administration :</b> <a href="'+esc(rcp)+'" target="_blank" rel="noopener noreferrer">ouvrir la fiche officielle, onglet RCP → rubrique 4.2</a>.</p>'+related(b)+
      '<p><b>Rôle IDE / surveillances :</b> non renseignés dans cet index. Vérifier la spécialité exacte, l’indication, les précautions, les interactions, les contre-indications et le RCP avant toute administration.</p>'+
      '<div class="refs"><a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Consulter la fiche officielle (CIS '+esc(b.cis)+')</a></div></div></details>';
  };
  function render() {
    const text=search.value.trim();
    const q={joined:norm(text),tokens:words(text)};
    const cat=category.value, rxValue=rxFilter?.value || '';
    const source=counts?.value || '', mode=field?.value || 'tout', voie=pathway?.value || '';
    const filtered=[];
    let fiches=0, official=0;
    for(const b of all){
      if(source&&b.kind!==source)continue;
      if(voie&&(!b.form&&!b.route&&b.kind==='fiche'||!routeTypes(b)[voie]))continue;
      if(cat&&(b.kind!=='fiche'||families.get(b.family)?.group!==cat))continue;
      if(rxValue&&(rxValue==='marques' ? b.rx.type==='non_evalue'||b.rx.period!=='nouveau' : ['ancien','nouveau'].includes(rxValue) ? b.rx.period!==rxValue : b.rx.type!==rxValue))continue;
      const score=ranking(b,q,mode);
      if(score===Infinity)continue;
      if(b.kind==='officiel')official++;else fiches++;
      filtered.push({b,score});
    }
    if(q.joined) filtered.sort((a,b)=>a.score-b.score);
    const shown=Math.min(filtered.length,limit);
    counter.innerHTML='<strong>'+labelNumber(filtered.length)+' résultat(s)</strong><span>'+
      labelNumber(fiches)+' fiche(s) IDE · '+labelNumber(official)+' spécialité(s) BDPM · '+labelNumber(shown)+' affiché(s)</span>';
    result.innerHTML = filtered.length ? filtered.slice(0,shown).map(({b}) => b.kind==='fiche' ? itemFiche(b) : itemOfficial(b)).join('') :
      '<div class="empty"><b>Aucune référence correspondante.</b><p>Essaie une marque ou une DCI, élargis la recherche avec « Tous les champs » ou efface les filtres. Consulte aussi la <a href="https://base-donnees-publique.medicaments.gouv.fr/" target="_blank" rel="noopener noreferrer">base officielle des médicaments</a>.</p></div>';
    more.hidden = filtered.length <= limit;
    more.textContent = 'Afficher les suivants ('+Math.min(48,filtered.length-shown)+')';
    const note=$('source-note');
    const date=bdpm?.downloadedAt?new Date(bdpm.downloadedAt):null;
    if(note) note.textContent = records.length ?
      labelNumber(records.length)+' spécialités et présentations BDPM (y compris les références signalées comme non commercialisées)'+
      (date&&!Number.isNaN(date.valueOf())?' · export du '+date.toLocaleDateString('fr-FR'):'')+
      ' · '+labelNumber(cards.length)+' fiches IDE pédagogiques. Le filtre thérapeutique ne concerne que les fiches IDE.' :
      'Index BDPM non chargé. '+labelNumber(cards.length)+' fiches IDE restent accessibles.';
  }
  const restart=()=>{limit=48;render()};
  search.addEventListener('input',restart);
  category.addEventListener('change',()=>{if(category.value&&counts)counts.value='fiche';restart()});
  counts?.addEventListener('change',()=>{if(counts.value!=='fiche')category.value='';restart()});
  field?.addEventListener('change',restart);
  pathway?.addEventListener('change',restart);
  rxFilter?.addEventListener('change',restart);
  more.addEventListener('click',()=>{limit+=48;render()});
  function reset(){
    category.value='';
    if(rxFilter)rxFilter.value='';
    if(counts)counts.value='';
    if(field)field.value='tout';
    if(pathway)pathway.value='';
  }
  $('clear').addEventListener('click',()=>{search.value='';reset();restart();search.focus()});
  document.querySelectorAll('[data-example]').forEach(btn=>btn.addEventListener('click',()=>{
    search.value=btn.dataset.example;reset();if(field&&btn.dataset.field==='dci')field.value='dci';restart();search.focus();
  }));
  const params=new URLSearchParams(window.location.search);
  if(params.has('q')) search.value=params.get('q').slice(0,100);
  if(field&&['nom','dci'].includes(params.get('champ')))field.value=params.get('champ');
  if(pathway&&['oral','injectable'].includes(params.get('voie')))pathway.value=params.get('voie');
  if(counts&&['fiche','officiel'].includes(params.get('source')))counts.value=params.get('source');
  render();
})();
