async function limites(draw,fail){
 try{
 const res=await fetch("https://geoide.minvu.cl/server2/rest/services/INFORMACION_EXTERNA/DPA/MapServer/5/query?where=1%3D1&outFields=CUT_COM&outSR=4326&maxAllowableOffset=0.003&geometryPrecision=5&f=geojson",{signal:AbortSignal.timeout(18000),referrerPolicy:'no-referrer'})
 if(!res.ok)throw Error()
 const {features}=await res.json(), paths=new Map()
 for(const {geometry:g,properties:p} of features){
 const id=String(p.CUT_COM).padStart(5,'0')
 const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates
 paths.set(id,polys.map(poly=>poly.map(ring=>ring.map(([lon,lat])=>{
 const a=Math.PI/180
 return [Math.round(6378137*a*lon),Math.round(-6378137*Math.asinh(Math.tan(a*lat)))]
 }))))
 }
 if(paths.size!==345)throw Error()
 draw(paths)
 }catch{fail()}
}
function trazar(polys,scale=1,x=0,y=0){
 return polys.flat().map(r=>'M'+r.map(([u,v])=>[+(u*scale+x).toFixed(2),+(v*scale+y).toFixed(2)].join(',')).join(' ')+'Z').join('')
}
