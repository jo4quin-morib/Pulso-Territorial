'use strict';
const $=id=>document.getElementById(id), {places,start,end}=window.corte
const labels=new Map([['24','Infraestructura'],['11','Humedales'],['59','Bosque primario'],['60','Bosque secundario'],['9','Plantaciones forestales'],['18','Agricultura']])
const fmt=(n,d=1)=>n==null?'Sin dato':n.toLocaleString('es-CL',{minimumFractionDigits:d,maximumFractionDigits:d})
const signed=n=>(n>0?'+':'')+fmt(n)
const pc=(a,b)=>fmt(a*100/b)+' %'
const loc=$('place'), year=$('year')
let code='24',timer
loc.add(new Option('Chile · agregado','CL'))
for(const k of Object.keys(places).filter(k=>k!=='CL').sort((a,b)=>places[a].name.localeCompare(places[b].name,'es')))loc.add(new Option(places[k].name,k))
const wanted=new URLSearchParams(location.search).get('cut')
if(Object.hasOwn(places,wanted))loc.value=wanted
function chart(v,i,mini=false){
 if(!v)return mini?'':'<p>Sin serie disponible para esta clase y territorio.</p>'
 const w=mini?80:640,h=mini?30:148,min=Math.min(...v),max=Math.max(...v)
 const x=j=>j*w/(v.length-1),y=a=>max===min?h/2:h-(a-min)*h/(max-min)
 const points=v.map((a,j)=>x(j)+','+y(a)).join(' ')
 const line=mini?'#32775a':'#cef59b'
 return (mini?'':'<div class="axis"><span>Mín. '+fmt(min)+' ha</span><span>Máx. '+fmt(max)+' ha</span></div>')+
 '<svg viewBox="-4 -7 '+(w+8)+' '+(h+14)+'" class="'+(mini?'spark':'chart')+'" aria-hidden="true">'+
 (mini?'':'<defs><linearGradient id="tint" x2="0" y2="1"><stop stop-color="#b7ed94" stop-opacity=".33"/><stop offset="1" stop-color="#b7ed94" stop-opacity="0"/></linearGradient></defs>'+[0,.5,1].map(t=>'<path stroke="#386256" stroke-dasharray="4 5" d="M0 '+t*h+'H640"/>').join('')+'<polygon points="0,148 '+points+' 640,148" fill="url(#tint)"/>')+
 '<polyline fill="none" stroke="'+line+'" stroke-width="'+(mini?1.7:3)+'" stroke-linejoin="round" points="'+points+'"/>'+
 '<path stroke="'+line+'" opacity=".65" d="M'+x(i)+' 0V'+h+'"/><circle cx="'+x(i)+'" cy="'+y(v[i])+'" r="'+(mini?3:5)+'" fill="'+line+'"/></svg>'
}
function card(title,label,value,note,href,src){
 return '<article class="card"><small>'+label+'</small><h3>'+title+'</h3><b>'+value+'</b><p>'+note+'</p>'+(href?'<a href="'+href+'">'+src+' ↗</a>':'')+'</article>'
}
function context(p){
 const w=p.water,b=p.poverty,e=p.vote,missing='Fuera de las 23 comunas del piloto.'
 const turnout=y=>pc(e[y][0],e[y][1])
 $('cards').innerHTML=card('Participación electoral','Elecciones locales · 2024',e?turnout(2024):'Sin dato',e?fmt(e[2024][0],0)+' votos sobre '+fmt(e[2024][1],0)+' inscritos.<br><a href="'+e[2022][2]+'">Plebiscito 2022</a> · '+turnout(2022):missing,e?.[2024][2],'SERVEL vía BCN')+
 card('Pobreza multidimensional','Personas · 2022',b?fmt(b[3])+' %':'Sin dato',b?'En 2017 fue '+fmt(b[2])+' %.<br>Por ingresos en 2022 · '+fmt(b[1])+' %.':missing,p.bcn,'CASEN vía BCN')+
 card('Abastecimiento por red','Viviendas · 2024',w?pc(w[0],w[4]):'Sin dato',w?fmt(w[0],0)+' de '+fmt(w[4],0)+' viviendas informantes.':'Sin viviendas elegibles.',loc.value==='CL'?'portada.html#regiones':'agua.html?cut='+loc.value,'Censo 2024')
}
function render(){
 const p=places[loc.value],i=+year.value-start,v=p.area[code],country=places.CL.area[code]
 $('territory').textContent=p.name
 $('region').textContent=loc.value==='CL'?'Agregado provisional de 343 comunas · Serie histórica':p.region+' · CUT '+loc.value+' · Cruce provisional'
 $('yr').textContent=$('out').textContent=year.value
 $('metric').textContent=labels.get(code)
 $('count').textContent=fmt(v?.[i])
 $('delta').textContent=!v?'Sin fila en la colección 2':i?signed(v[i]-v[i-1])+' ha en un año  ·  '+signed(v[i]-v[0])+' ha desde 1999':'Primera observación de la serie'
 $('country').textContent=loc.value==='CL'?'Elige una comuna para contrastarla con el agregado nacional.':'Chile · '+fmt(country[i])+' ha'+(i?'  ·  '+signed(country[i]-country[i-1])+' ha en un año':'')
 $('plot').innerHTML=chart(v,i)
 $('units').textContent='ha · '+year.value
 for(const [k,title] of labels){
  const a=p.area[k],button=$('opt'+k)
  button.setAttribute('aria-pressed',k===code)
  button.innerHTML='<span>'+title+'<strong>'+fmt(a?.[i])+'</strong></span>'+chart(a,i,true)
 }
 $('export').disabled=!Object.keys(p.area).length
}
function pause(){clearInterval(timer);timer=null;$('play').textContent='▶ Recorrer'}
for(const [k,title] of labels){
 const b=document.createElement('button')
 b.className='option';b.id='opt'+k;b.style.width='100%'
 b.onclick=()=>{pause();code=k;render()};$('options').append(b)
}
$('play').onclick=()=>{
 if(timer)return pause()
 if(+year.value===end)year.value=start
 render();$('play').textContent='Ⅱ Pausar'
 timer=setInterval(()=>{year.value=+year.value+1;render();if(+year.value===end)pause()},1000)
}
year.oninput=()=>{pause();render()}
loc.onchange=()=>{pause();render();context(places[loc.value])}
$('export').onclick=()=>{
 const p=places[loc.value],rows=[['territorio','nombre','anio','clase_C2','cobertura','ha','edicion']]
 for(const [k,title] of labels)for(let y=start;y<=end;y++)rows.push([loc.value,p.name,y,k,title,p.area[k]?.[y-start]??'',window.huella])
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='pulso_'+loc.value+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
$('status').textContent='Edición pública · Versión '+window.huella.slice(0,10)+' · Sin conexión en vivo'
loc.onchange()
