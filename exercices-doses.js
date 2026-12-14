/* Cas fictifs de calcul, sans molécules, sans posologies cliniques. */
(() => {
'use strict';
const n=v=>Number(v.toFixed(8)).toLocaleString('fr-FR',{maximumFractionDigits:8});
const def=(title,formula,tip,create)=>({title,formula,tip,create});
const item=(q,lines,result,unit,phrase)=>({q,lines,result,unit,phrase});
const families={
 masse:def('Conversions de masse','1 g = 1 000 mg ; 1 mg = 1 000 µg. Vers la petite unité : × 1 000 ; vers la grande : ÷ 1 000.','Écris l’unité à chaque ligne. Ne confonds pas mg et µg.',i=>{
  const a=(i+3)/4,m=i%3;
  if(m===0)return item('Convertis '+n(a)+' g en mg.',[n(a)+' × 1 000 = '+n(a*1000)+' mg.'],a*1000,'mg',n(a)+' g correspondent à '+n(a*1000)+' mg.');
  if(m===1)return item('Convertis '+n(a*100)+' µg en mg.',[n(a*100)+' ÷ 1 000 = '+n(a/10)+' mg.'],a/10,'mg',n(a*100)+' µg correspondent à '+n(a/10)+' mg.');
  return item('Convertis '+n(a)+' mg en µg.',[n(a)+' × 1 000 = '+n(a*1000)+' µg.'],a*1000,'µg',n(a)+' mg correspondent à '+n(a*1000)+' µg.');
 }),
 temps:def('Volumes et durées','1 L = 1 000 mL ; 1 h = 60 min ; durée en heures = minutes ÷ 60.','1 h 30 min = 1,5 h, pas 1,30 h.',i=>{
  const a=i/4+0.25, h=Math.floor(a), m=Math.round((a-h)*60);
  return i%2?item('Convertis '+h+' h '+m+' min en heures décimales.',[m+' min ÷ 60 = '+n(m/60)+' h.',h+' + '+n(m/60)+' = '+n(a)+' h.'],a,'h','La durée totale est de '+n(a)+' h.'):
  item('Convertis '+n(a)+' L en mL.',[n(a)+' × 1 000 = '+n(a*1000)+' mL.'],a*1000,'mL','Le volume correspond à '+n(a*1000)+' mL.');
 }),
 concentration:def('Concentration et proportionnalité','C = quantité ÷ volume ; quantité = C × volume.','Mets toutes les masses et tous les volumes dans les mêmes unités avant le calcul.',i=>{
  const v=10+i*2,c=5+i*5,d=v/2;
  return i%2?item('Une solution fictive contient '+n(c*v)+' mg dans '+v+' mL. Quelle quantité se trouve dans '+d+' mL ?',[n(c*v)+' ÷ '+v+' = '+c+' mg/mL.',c+' × '+d+' = '+n(c*d)+' mg.'],c*d,'mg','Dans '+d+' mL, il y a '+n(c*d)+' mg de produit.'):
  item('Une solution fictive contient '+n(c*v)+' mg dans '+v+' mL. Quelle est sa concentration ?',[n(c*v)+' mg ÷ '+v+' mL = '+c+' mg/mL.'],c,'mg/mL','La concentration de la solution est de '+c+' mg/mL.');
 }),
 volume:def('Volume à prélever et unités orales','Volume (mL) = dose demandée (mg) ÷ concentration (mg/mL). Nombre d’unités = quantité voulue ÷ quantité par unité.','Une unité ne se fractionne que si sa présentation le permet. Les exercices précisent les hypothèses.',i=>{
  const c=25+5*i,v=(i+2)/2,kg=2+i%4;
  return i%2?item('On dispose d’unités fictives de '+c+' mg chacune. Combien d’unités entières pour obtenir '+c*kg+' mg ?',[c*kg+' mg ÷ '+c+' mg par unité = '+kg+' unités.'],kg,'unités','Il faut '+kg+' unités entières.'):
  item('Une solution fictive est à '+c+' mg/mL. Quel volume contient '+n(c*v)+' mg ?',[n(c*v)+' mg ÷ '+c+' mg/mL = '+n(v)+' mL.'],v,'mL','Il faut '+n(v)+' mL de cette solution pour obtenir '+n(c*v)+' mg.');
 }),
 poids:def('Dose par poids, par jour ou par prise','Quantité = coefficient (mg/kg) × poids (kg). Si la quantité journalière est répartie en prises identiques, divise par le nombre de prises.','Lis bien « par prise » ou « par jour ». Ne divise pas une deuxième fois une quantité donnée par prise.',i=>{
  const kg=12+2*i,c=2+i%6,k=i%2?2:4,res=kg*c/k;
  return item('Dans un cas fictif, le calcul demandé est '+c+' mg/kg/jour pour '+kg+' kg, réparti en '+k+' prises égales. Quelle quantité par prise ?',[c+' × '+kg+' = '+c*kg+' mg par jour.',c*kg+' ÷ '+k+' = '+n(res)+' mg par prise.'],res,'mg par prise','Chaque prise correspond à '+n(res)+' mg.');
 }),
 perfusion:def('Débit et durée de perfusion','Débit (mL/h) = volume (mL) ÷ durée (h) ; durée (h) = volume (mL) ÷ débit (mL/h).','Convertis le temps avant de diviser. Contrôle : débit × durée doit redonner le volume.',i=>{
  const h=(i+2)/2,d=24+8*i,v=h*d;
  return i%2?item('Un montage simulé doit délivrer '+v+' mL à '+d+' mL/h. Quelle durée en heures ?',[v+' mL ÷ '+d+' mL/h = '+n(h)+' h.'],h,'h','À ce débit, le volume passe en '+n(h)+' h.'):
  item('Il faut répartir '+v+' mL sur '+Math.round(60*h)+' min dans un montage simulé. Quel débit en mL/h ?',[Math.round(60*h)+' ÷ 60 = '+n(h)+' h.',v+' ÷ '+n(h)+' = '+d+' mL/h.'],d,'mL/h','Le débit calculé est de '+d+' mL/h.');
 }),
 gouttes:def('Débit en gouttes par minute','Gouttes/min = volume (mL) × facteur (gouttes/mL) ÷ durée (min).','Utilise le facteur donné, jamais un facteur supposé. Arrondis comme demandé, uniquement à la fin.',i=>{
  const v=50+25*i,f=[15,20,60][i%3],t=35+10*i,q=v*f/t,r=Math.round(q);
  return item('Pour '+v+' mL en '+t+' min, le dispositif de simulation indique '+f+' gouttes/mL. Calcule le débit arrondi à la goutte/min la plus proche.',[v+' × '+f+' = '+n(v*f)+' gouttes.',n(v*f)+' ÷ '+t+' ≈ '+n(Number(q.toFixed(2)))+' gouttes/min.', 'À l’unité : '+r+' gouttes/min.'],r,'gouttes/min','Le débit arrondi est de '+r+' gouttes par minute.');
 }),
 dilution:def('Reconstitution et dilution','Après reconstitution : C = quantité totale ÷ volume final. Pour une dilution simple : C₁ × V₁ = C₂ × V₂.','Le volume final n’est pas le volume de diluant ajouté. Si l’exercice ne donne pas le volume final après reconstitution, ne le devine pas.',i=>{
  const c=10+2*i,v=15+i,s=5+i%4,stock=c*s;
  return i%2?item('On part d’une solution fictive à '+stock+' mg/mL. On veut '+v*s+' mL au total à '+c+' mg/mL. Quel volume de solution initiale faut-il prélever ?',[c+' × '+v*s+' = '+c*v*s+' mg dans le mélange final.',c*v*s+' ÷ '+stock+' = '+v+' mL.'],v,'mL','Le volume de solution initiale à prélever est de '+v+' mL.'):
  item('Un flacon fictif contient '+c*v+' mg. Après reconstitution, le volume final indiqué est de '+v+' mL. Quelle concentration obtient-on ?',[c*v+' ÷ '+v+' = '+c+' mg/mL.'],c,'mg/mL','Après reconstitution, la concentration est de '+c+' mg/mL.');
 }),
 pousse:def('Pousse-seringue : quantité par heure','Débit (mL/h) = quantité par heure ÷ concentration. Pour passer de µg/min à µg/h, multiplie par 60.','Convertis en premier pour mettre la concentration et la quantité par heure dans la même unité de masse.',i=>{
  const d=10+2*i,c=100+i*20,r=60*d/c;
  return item('Simulation sans médicament réel : une solution est à '+c+' µg/mL. Le débit de quantité demandé est '+d+' µg/min. Quel débit en mL/h ?',[d+' × 60 = '+d*60+' µg/h.',d*60+' ÷ '+c+' = '+n(r)+' mL/h.'],r,'mL/h','Le débit calculé est de '+n(r)+' mL/h.');
 }),
 pourcentage:def('Pourcentage masse/volume','1 % m/V = 1 g pour 100 mL = 10 mg/mL.','Cette relation vaut lorsque l’énoncé précise masse/volume, pas pour tous les pourcentages.',i=>{
  const c=(i+1)/4,r=10*c,v=12+2*i;
  return item('Une solution fictive est à '+n(c)+' % masse/volume. Quelle quantité contient '+v+' mL ?',[n(c)+' g pour 100 mL = '+n(r)+' mg/mL.',n(r)+' × '+v+' = '+n(r*v)+' mg.'],r*v,'mg','Dans '+v+' mL de solution, il y a '+n(r*v)+' mg.');
 })
};
const entries=Object.entries(families);
window.IFSI_DOSE_WORKBOOK={families,entries,size:entries.length*12,create:(key,i)=>families[key].create(i),format:n};
})();
