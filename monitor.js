(()=>{
const get=id=>document.getElementById(id)
const fields=['indicador','medida','ambito','lugar','periodo','valor','unidad','nota','incertidumbre','fuente','revision','proxima_revision','corte']
const safe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const display=s=>s.split('-').reverse().join('/')
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago'}).format(new Date())
let exportRows=[]
function renderMonitor(){
 const selected=get('place').value, all=selected==='CL', chosen=get('dimension').value, mode=get('alcance').value
 const name=window.corte.places[selected].name
 get('where').textContent=all?'Chile y sitios piloto':name+' · '+window.corte.places[selected].region
 get('alcance').disabled=all
 exportRows=[]
 let html='',due=0,covered=0
 for(const [k,m] of Object.entries(window.corte.monitor)){
  if(chosen && chosen!==k)continue
  const pending=m.next<=today()
  if(pending)due++
  const local=m.records.filter(r=>r.scope===selected)
  const regional=m.records.filter(r=>r.scope===selected.slice(0,2)&&r.scope!=='CL')
  const national=m.records.filter(r=>r.scope==='CL')
  const media=m.records.filter(r=>r.scope==='TV')
  const rows=all?m.records:mode==='solo'?local:[...local,...regional,...national,...media]
  const main=(local.length?local:regional.length&&mode!=='solo'?regional:rows.filter(r=>r.scope==='CL')).at(-1)||rows.at(-1)
  const format=r=>r.value.toLocaleString('es-CL',{minimumFractionDigits:m.digits,maximumFractionDigits:m.digits})+' '+m.unit
  const scope=r=>r.scope==='TV'?'Programa':r.scope==='CL'?'País':r.scope.length===2?'Región':k==='aire'?'Estación':'Sitio'
  const output=r=>[k,m.metric,r.scope,r.label,r.period,r.value,m.unit,r.note,m.uncertainty,r.url,m.review,m.next,window.huella]
  exportRows.push(...rows.map(output))
  let result='<p class="missing">Sin observación para esta selección.</p>'
  if(main){
    covered++
    const latest=rows.filter(r=>r.end===main.end)
    const range=all&&k==='aire'&&latest.length>1
    const values=latest.map(r=>r.value)
    const amount=range?Math.min(...values)+'–'+Math.max(...values)+' '+m.unit:format(main)
    const title=range?latest.length+' estaciones · rango observado':scope(main)+' · '+main.label
    result='<b class="reading">'+safe(amount)+'</b><div>'+safe(title)+'</div><p class="muted">'+safe(main.period.replace('/',' – '))+' · '+safe(main.note)+'</p>'
  }
  const history=rows.slice().reverse().map(r=>'<li><span>'+safe(r.label)+' · '+safe(r.period)+'</span><br><a href="'+safe(r.url)+'" target="_blank" rel="noopener">'+safe(format(r))+' ↗</a> · '+safe(r.note)+'</li>').join('')
  html+='<article class="measure"><div class="row"><small>'+safe(m.title)+'</small><span class="pill '+(pending?'due':'')+'">'+(pending?'Revisar fuente':'Revisar '+display(m.next))+'</span></div><h3>'+safe(m.metric)+'</h3>'+result+
   '<details><summary>Fuente e incertidumbre · '+rows.length+(rows.length===1?' registro':' registros')+'</summary><p>'+safe(m.uncertainty)+'</p><p><strong>Medición</strong> · '+safe(m.freq)+'<br>Revisión documental cada '+m.days+' días. Última '+display(m.review)+' · Próxima '+display(m.next)+'.</p><p><a href="'+safe(m.link)+'" target="_blank" rel="noopener">'+safe(m.source)+' ↗</a></p><ol>'+history+'</ol></details></article>'
 }
 get('measurements').innerHTML=html
 get('summaryMonitor').textContent=covered+(covered===1?' dimensión con datos · ':' dimensiones con datos · ')+exportRows.length+(exportRows.length===1?' registro · ':' registros · ')+due+(due===1?' fuente por revisar':' fuentes por revisar')
 get('saveMonitor').disabled=!exportRows.length
}
for(const [k,m] of Object.entries(window.corte.monitor))get('dimension').add(new Option(m.title,k))
for(const id of ['dimension','alcance','place'])get(id).addEventListener('change',renderMonitor)
get('saveMonitor').onclick=()=>{
 const quote=v=>{let s=String(v);if(typeof v==='string'&&/^[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 const csv=[fields,...exportRows].map(row=>row.map(quote).join(';')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}))
 a.download='monitoreo_'+get('place').value+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
renderMonitor()
function refresh(){
 if(document.hidden)return
 const signal=document.createElement('script')
 signal.src='pulso-version.js?check='+Date.now()
 signal.onerror=()=>{signal.remove();get('refreshState').textContent='No se pudo verificar el corte publicado.'}
 signal.onload=()=>{
  signal.remove()
  if(window.pulsoDisponible===window.huella){
   get('refreshState').textContent='Corte publicado comprobado · '+new Date().toLocaleTimeString('es-CL')
   return
  }
  const script=document.createElement('script')
  script.src='pulso-datos.js?v='+encodeURIComponent(window.pulsoDisponible)
  script.onerror=()=>{script.remove();get('refreshState').textContent='No se pudo leer el nuevo corte.'}
  script.onload=()=>{
   script.remove()
   get('refreshState').textContent='Nuevo corte publicado · '+window.huella.slice(0,10)
   Object.assign(places,window.corte.places)
   get('status').textContent='Edición pública · Versión '+window.huella.slice(0,10)+' · Sin conexión en vivo'
   render()
   context(places[get('place').value])
   renderMonitor()
  }
  document.head.append(script)
 }
 document.head.append(signal)
}
get('checkLocal').onclick=refresh

let date=today()
setInterval(()=>{if(date!==today()){date=today();renderMonitor()}},60000)
})()


