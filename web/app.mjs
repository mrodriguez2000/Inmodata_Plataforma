import {loadRows,loadData,summary,matrix,filterData,groupFields,getOptions,norm,exportCSV,required} from './data.mjs';
import {icon,buildings,coins,house,area} from './graphics.mjs';

// Formato en pesos colombianos y unidades de área.
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)];
const esc=str=>String(str??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const formatters={};
function fmt(v,d=0){
 if(v==null || !Number.isFinite(v))return '—';
 formatters[d]??=new Intl.NumberFormat('es-CO',{useGrouping:'always',maximumFractionDigits:d,minimumFractionDigits:d});
 return formatters[d].format(v);
}
const money=v=>v==null?'—':'$'+fmt(v);
const metric=v=>v==null?'—':fmt(v,v%1?1:0)+' m²';
const compact=v=>v>=1e6?'$'+fmt(v/1e6,v%1e6?1:0)+' M':money(v);
const dateLabel=iso=>iso?new Intl.DateTimeFormat('es-CO',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(iso)).replaceAll('.','').replaceAll(' de ',' '):'Sin fecha';

// Estado de la sesión. La fuente original queda disponible para deshacer una importación.
let dataset,base,items=[],stats,filters={},options={},limits=[],currentFile='',activeMenu=null;
let page=0,sortKey='',sortDir=1,tableRows=[],points=[];
let original = 'BigQuery';
const theme=()=>document.documentElement.dataset.theme;
const dark=()=>theme()==='dark';
const missing='Sin dato';
const modal=$('modal'),zoom=$('zoom');
const fields=[
 ['Ciudad_Apartamento','pin','Todas las ciudades','Ciudad'],
 ['Estrato_Apartamento','layers','Todos los estratos','Estrato'],
 ['Habitaciones','bed','Habitaciones','Habitaciones'],
 ['price','money','Rango de precios','Precio']
];
const labels=['Apartamentos','Precio promedio','Precio por m²','Área promedio'];
const graphics=[buildings,coins,house,area];
const colorBy={'1':'#4cbcd2','2':'#478af4','3':'#08b29b','4':'#9265ec','5':'#f7a33e','6':'#f46d88','Sin dato':'#8292a7'};
const color=x=>colorBy[x]||'#8396b4';
function setTheme(isDark){
 document.documentElement.dataset.theme=isDark?'dark':'light';
 $('theme').innerHTML=icon(isDark?'sun':'moon',21);
 $('theme').setAttribute('aria-label',$('theme').title='Activar modo '+(isDark?'claro':'oscuro'));
 if(stats){drawPlot();renderMatrix();}
}
all('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon,el.dataset.size||18));
try{setTheme(localStorage.getItem('appearance')==='dark');}catch{}
$('theme').onclick=()=>{setTheme(!dark());try{localStorage.setItem('appearance',theme());}catch{}};
$('filters').innerHTML=fields.map(([key,symbol,label])=>`<div class="field"><button id="f-${key}" aria-expanded="false" class="filter" aria-controls="p-${key}">${icon(symbol,18)}<span>${label}</span>${icon('down',17)}</button><div class="pop" id="p-${key}" hidden></div></div>`).join('')+'<button id="reset" class="reset">'+icon('reset',17)+'Limpiar filtros</button>';
$('kpis').innerHTML=labels.map((label,i)=>`<div class="kpi"><div class="kpi-label">${label}</div><div id="k${i}" class="kpi-value">—</div>${graphics[i]}</div>`).join('');

// Inicialización de las listas y de los límites de los filtros.
function initialize(data,filename){
 dataset=data; currentFile=filename;
 options=Object.fromEntries(groupFields.map(k=>[k,getOptions(dataset.items,k)]));
 const amounts=dataset.items.map(i=>i.Precio_Apartamento).filter(Number.isFinite);
 limits=amounts.reduce(([a,b],p)=>[Math.min(p,a),Math.max(p,b)],[Infinity,0]);
 $('date').textContent=(dataset!==base?'CSV · ':'BigQuery · ')+(dataset.lastDate?'Datos al '+dateLabel(dataset.lastDate):'Sin fecha de corte');
 $('file').textContent=filename;
 sortKey='';sortDir=1;
 $('top').value='8';$('scale').value='log';
 reset();
}

// Filtros de selección múltiple y rango de precios.
function closeMenu(focus=false){
 if(!activeMenu)return;
 const key=activeMenu;activeMenu=null;
 const control=$('f-'+key);
 control.setAttribute('aria-expanded','false');
 $('p-'+key).hidden=true;
 if(focus)control.focus({preventScroll:true});
}
function reset(){filters={};$('query').value='';closeMenu();if(dataset)render();}
$('reset').onclick=reset;
document.addEventListener('pointerdown',e=>{if(activeMenu&&!$('f-'+activeMenu).parentElement.contains(e.target))closeMenu();if(!e.target.closest('#plot,.heat td'))hideTip()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu(true);hideTip();}});
document.addEventListener('focusin',e=>{if(activeMenu&&!$('f-'+activeMenu).parentElement.contains(e.target))closeMenu()});
function updateLabels(){
 fields.forEach(([key,,label,name])=>{
   const btn=$('f-'+key),v=filters[key];
   if(key==='price' && v) label=compact(v[0])+' – '+compact(v[1]);
   if(key!=='price' && v?.size){
     const single=[...v][0];
     label=v.size>1?(key==='Ciudad_Apartamento'?v.size+' ciudades':name+' ('+v.size+')'):
       single===missing?name+' sin dato':
       key==='Habitaciones'?single+(single===1?' habitación':' habitaciones'):
       key==='Estrato_Apartamento'?'Estrato '+single:single;
   }
   btn.querySelector('span').textContent=label;
   btn.classList.toggle('engaged',!!(key==='price'?v:v?.size));
   btn.title=key==='price'&&v?v.map(money).join(' – '):label;
   btn.setAttribute('aria-label',name+' · '+btn.title);
 });
}
for(const [key] of fields){
 const btn=$('f-'+key),pop=$('p-'+key);
 btn.onclick=()=>{
  if(!dataset)return;
  const same=activeMenu===key;closeMenu();if(same)return;
  activeMenu=key;pop.hidden=false;btn.setAttribute('aria-expanded','true');
  if(key==='price'){priceMenu(pop);return;}
  const search=key==='Ciudad_Apartamento';
  pop.innerHTML=(search?'<label class="search">'+icon('search',16)+'<input aria-label="Buscar ciudad" type="search" placeholder="Buscar ciudad"></label>':'')+
   '<div class="choices">'+options[key].map((v,i)=>{
    let label=v;
    if(v!==missing && key==='Estrato_Apartamento')label='Estrato '+v;
    if(v!==missing && key==='Habitaciones')label=v+(v===1?' habitación':' habitaciones');
    const active=filters[key]?.has(v);
    return `<label class="option ${active?'selected':''}"><input type="checkbox" value="${i}" ${active?'checked':''}>${esc(label)}</label>`;
   }).join('')+'<div class="empty" hidden>Sin coincidencias</div></div><div class="pop-foot"><button class="link">Limpiar</button><button class="btn primary">Listo</button></div>';
  if(search){
    const input=pop.querySelector('input[type=search]');input.focus({preventScroll:true});
    input.oninput=()=>{
      let found=0;
      pop.querySelectorAll('.option').forEach(el=>{el.hidden=!norm(el.textContent).includes(norm(input.value));if(!el.hidden)found++;});
      pop.querySelector('.empty').hidden=!!found;
    };
  }
  pop.querySelectorAll('input[type=checkbox]').forEach(el=>el.onchange=()=>{
   const value=options[key][el.value];filters[key]??=new Set();
   if(el.checked)filters[key].add(value);else filters[key].delete(value);
   el.parentElement.classList.toggle('selected',el.checked);
   render();
  });
  pop.querySelector('.link').onclick=()=>{delete filters[key];closeMenu(true);render()};
  pop.querySelector('.btn').onclick=()=>closeMenu(true);
 };
}
function priceMenu(pop){
 const [min,max]=limits,v=filters.price||limits;
 pop.classList.add('price-pop');
 pop.innerHTML=`<form><b>Rango de precios (COP)</b>
 <div class="price-inputs">${['Mínimo','Máximo'].map((label,i)=>`<label>${label}<input autocomplete="off" type="text" inputmode="numeric" value="${fmt(v[i])}"></label>`).join('')}</div>
 <div class="sliders"><div class="slider-line"></div>${[0,1].map(i=>`<input type="range" aria-label="${i?'Límite superior':'Límite inferior'}" min="${min}" max="${max}" value="${v[i]}" step="1">`).join('')}</div>
 <div class="error" role="alert"></div><div class="pop-foot"><button class="link" type="button">Limpiar</button><button type="submit" class="btn primary">Aplicar</button></div></form>`;
 const inputs=[...pop.querySelectorAll('input[type=text]')],ranges=[...pop.querySelectorAll('input[type=range]')];
 const value=i=>inputs[i].value.trim()===''?limits[i]:Number(inputs[i].value.replace(/[^0-9]/g,''));
 function paint(){
  const [a,b]=ranges.map(el=>100*(+el.value-min)/(max-min||1));
  pop.querySelector('.slider-line').style.background='linear-gradient(to right,var(--track) '+a+'%,var(--teal) '+a+'%,var(--teal) '+b+'%,var(--track) '+b+'%)';
  ranges[0].style.zIndex=a>=99?'1':'0';
 }
 inputs.forEach((el,i)=>{
   el.onfocus=()=>el.select();
   el.oninput=()=>{el.value=el.value.replace(/[^0-9]/g,'');ranges[i].value=value(i);paint()};
   el.onblur=()=>el.value=fmt(value(i));
   ranges[i].oninput=()=>{
    const raw=+ranges[i].value,step=max-min>1e7?1e6:1;
    let n=raw===min||raw===max?raw:Math.max(min,Math.min(max,Math.round(raw/step)*step));
    n=i?Math.max(n,+ranges[0].value):Math.min(n,+ranges[1].value);
    ranges[i].value=n;el.value=fmt(n);paint();
   };
 });
 paint();
 pop.querySelector('.link').onclick=()=>{delete filters.price;closeMenu(true);render()};
 pop.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  const a=value(0),b=value(1);
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a>b){
    pop.querySelector('.error').textContent='Ingresa montos válidos con el mínimo menor o igual al máximo.';return;
  }
  filters.price=[a,b];closeMenu(true);render();
 };
}

// Único punto de actualización de indicadores, gráficos y tabla.
function render(){
 hideTip();updateLabels();
 items=filterData(dataset.items,filters);stats=summary(items);page=0;
 $('announce').textContent=fmt(items.length)+' apartamentos.';
 $('download').disabled=!items.length;
 document.getElementById('resumenIA').disabled=!items.length;
 $('notice').hidden=!!items.length && (dataset===base || !base);
 if(!items.length){
  $('notice').innerHTML='<span>No hay apartamentos que cumplan todos los filtros.</span><button class="link">Limpiar filtros</button>';
  $('notice').querySelector('button').onclick=reset;
 }else if(dataset!==base && base){
  $('notice').innerHTML='<span>'+icon('file',17).replace('class="icon"','style="display:inline;vertical-align:middle"')+' '+esc(currentFile)+' · '+fmt(dataset.items.length)+' apartamentos en esta sesión</span><button class="link">Volver a BigQuery</button>';
  $('notice').querySelector('button').onclick=()=>initialize(base,original);
 }
 const values=[fmt(stats.n),money(stats.price),money(stats.perM2),stats.area==null?'—':fmt(stats.area,1)+' <small>m²</small>'];
 values.forEach((val,i)=>{
  const el=$('k'+i);el.innerHTML=val;el.classList.toggle('long',el.textContent.length>10);
  el.classList.toggle('extra-long',el.textContent.length>12);
  el.parentElement.title=[stats.cities.length+(stats.cities.length===1?' ciudad':' ciudades'),'Promedio de precios publicados en COP','Promedio del precio por m² de cada apartamento en COP','Media de las áreas publicadas'][i];
 });
 renderScatter();renderBars();renderMatrix();renderTable();
}
const empty=message=>'<div class="empty">'+icon('filter',25)+'<span>'+message+'</span></div>';

// Distribución por ciudad. Al pulsar una barra se filtra toda la página.
function renderBars(){
 $('bars').scrollTop=0;
 if(!stats?.n){$('bars').innerHTML=empty('Sin datos para estos filtros');return;}
 const top=$('top').value;
 const subset=stats.cities.slice(0,top==='all'?undefined:Number(top));
 $('bars').innerHTML=subset.map(([city,count])=>`<button class="bar" title="Filtrar por ${esc(city)}" aria-label="${esc(city)}, ${count} apartamentos, ${fmt(100*count/stats.n,1)} %. Filtrar por ciudad">
 <span class="city">${esc(city)}</span><span class="track"><span style="width:${count/stats.cities[0][1]*100}%"></span></span><b>${fmt(count)}</b><span class="pct">${fmt(100*count/stats.n,1)}%</span></button>`).join('');
 all('#bars .bar').forEach((el,i)=>el.onclick=()=>{
  const city=subset[i][0];
  if(filters.Ciudad_Apartamento?.size===1 && filters.Ciudad_Apartamento.has(city))delete filters.Ciudad_Apartamento;
  else filters.Ciudad_Apartamento=new Set([city]);
  if(zoom.open)zoom.close();render();
 });
}
$('top').onchange=renderBars;
function showTip(html,x,y){
 const t=$('tip');const parent=zoom.open?zoom:document.body;
 if(t.parentElement!==parent)parent.append(t);
 t.innerHTML=html;t.hidden=false;
 const rect=t.getBoundingClientRect();
 t.style.left=Math.max(7,Math.min(x+13,innerWidth-rect.width-8))+'px';
 t.style.top=Math.max(6,y-rect.height-12<5?Math.min(y+19,innerHeight-rect.height-6):y-rect.height-12)+'px';
}
function hideTip(){$('tip').hidden=true;}
addEventListener('scroll',hideTip,true);

// Colores y celdas de la matriz de Pearson.
function heatColor(r){
 if(r==null)return 'background:var(--track);color:var(--muted)';
 const start=dark()?[38,53,72]:[245,247,249];
 const dest=r<0?[216,107,56]:[0,135,122];
 const strength=Math.pow(Math.abs(r),.9);
 const rgb=start.map((v,i)=>Math.round(v+(dest[i]-v)*strength));
 return 'background:rgb('+rgb+');color:'+(dark()||strength>.69?'#fff':'#173348');
}
function renderMatrix(){
 const el=$('heat'),vars=dataset.metrics;
 if(!items.length){el.innerHTML=empty('Sin datos para estos filtros');return;}
 const data=matrix(items,vars);
 el.innerHTML='<table aria-label="Correlaciones de Pearson"><thead><tr><th></th>'+vars.map(([,label])=>'<th scope="col">'+label+'</th>').join('')+'</tr></thead><tbody>'+
  data.map((row,i)=>'<tr><th scope="row">'+vars[i][1]+'</th>'+row.map(({n,r},j)=>
  `<td tabindex="0" style="${heatColor(r)}" aria-label="${vars[i][1]} y ${vars[j][1]}, ${r==null?'sin correlación calculable':fmt(r,2)}, ${n} pares">${r==null?'—':fmt(Math.abs(r)<.005?0:r,2)}</td>`).join('')+'</tr>').join('')+'</tbody></table>';
 all('#heat td').forEach(td=>{
  td.onpointerenter=td.onfocus=td.onclick=()=>{
    const r=td.getBoundingClientRect();
    const i=td.parentNode.sectionRowIndex,j=td.cellIndex-1,val=data[i][j];
    showTip('<b>'+vars[i][1]+' · '+vars[j][1]+'</b>'+(val.r==null?'Variación o datos insuficientes':'Pearson = '+fmt(val.r,3))+'<br><small>'+fmt(val.n)+' pares válidos</small>',r.left+r.width/2,r.top);
  };
  td.onblur=td.onpointerleave=hideTip;
 });
}

// Escala lineal o logarítmica y gráfico de área frente a precio.
function axis(min,max,log,length,horiz){
 const spaced=horiz?44:34;
 const count=Math.max(3,Math.floor(length/spaced));
 let a,b,ticks=[];
 const transform=log?Math.log:x=>x;
 if(log && max/min>1.6){
  a=min/Math.pow(max/min,.04);b=max*Math.pow(max/min,.04);
  const candidates=[];
  for(let power=Math.floor(Math.log10(a));power<=Math.ceil(Math.log10(b));power++){
    for(const f of [1,1.2,1.5,1.6,1.8,2,2.5,3,3.5,4,4.5,5,6,7,8,9]){
      const tick=+(f*10**power).toPrecision(9);
      if(tick>=a && tick<=b)candidates.push(tick);
    }
  }
  let last=-Infinity;
  for(const val of candidates.sort((x,y)=>x-y)){
    const at=length*Math.log(val/a)/Math.log(b/a);
    if(at-last<spaced*.87)continue;
    const nextMajor=candidates.find(x=>x>val && [1,2,3,5].includes(+(x/10**Math.floor(Math.log10(x))).toFixed(2)));
    if(nextMajor && length*Math.log(nextMajor/val)/Math.log(b/a)<spaced*.87 && at>spaced && ![1,2,3,5].includes(+(val/10**Math.floor(Math.log10(val))).toFixed(2)))continue;
    ticks.push(val);last=at;
  }
 }else{
  const pad=(max-min)*.04 || Math.max(max*.1,.5);
  a=Math.max(log?min*.7:0,min-pad);b=max+pad;
  const rough=(b-a)/count,unit=10**Math.floor(Math.log10(rough));
  const step=([1,1.5,2,2.5,3,4,5,6,8,10].find(x=>x>=rough/unit)||10)*unit;
  a=Math.max(log?min*.7:0,Math.floor(a/step)*step);b=Math.ceil(b/step)*step;
  for(let i=Math.ceil(a/step);i<=Math.floor(b/step+1e-8);i++)ticks.push(+(i*step).toPrecision(9));
 }
 const pos=x=>(transform(x)-transform(a))/(transform(b)-transform(a))*length;
 return {ticks,pos};
}
function drawPlot(){
 const canvas=$('dots');if(!canvas)return;
 hideTip();
 const {width:w,height:h}=canvas.getBoundingClientRect();
 if(!w||!h)return;
 const dpi=Math.min(devicePixelRatio||1,3);
 canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
 const g=canvas.getContext('2d');
 g.scale(dpi,dpi);
 const narrow=w<450;
 const left=narrow?64:89,top=12,ph=h-top-51,pw=w-left-(narrow?15:22);
 const logs=$('scale').value==='log';
 const bounds=points.reduce(([x1,x2,y1,y2],{row:r})=>[Math.min(x1,r.Area_Apartamento),Math.max(x2,r.Area_Apartamento),Math.min(y1,r.Precio_Apartamento),Math.max(y2,r.Precio_Apartamento)],[Infinity,0,Infinity,0]);
 const x=axis(bounds[0],bounds[1],logs,pw,true),y=axis(bounds[2],bounds[3],logs,ph,false);
 const styles=getComputedStyle(document.documentElement);
 const muted=styles.getPropertyValue('--muted'),fg=styles.getPropertyValue('--body');
 g.strokeStyle=styles.getPropertyValue('--grid');g.fillStyle=muted;g.lineWidth=1;
 g.font='450 '+(narrow?12:12.5)+'px Inter, sans-serif';
 g.textAlign='center';g.setLineDash([3,4]);
 for(const t of x.ticks){
  const at=left+x.pos(t);
  g.fillText(fmt(t,t%1?1:0),at,top+ph+20);
  g.beginPath();g.moveTo(at,top);g.lineTo(at,top+ph);g.stroke();
 }
 g.textAlign='right';g.textBaseline='middle';
 for(const t of y.ticks){
  const at=top+ph-y.pos(t);
  const priceTick=t>=1e6?'$'+fmt(t/1e6,t%1e6?2:0).replace(/,00$/,'')+' M':money(t);
  g.fillText(priceTick,left-10,at,left-13-(narrow?0:14));
  g.beginPath();g.moveTo(left,at);g.lineTo(left+pw,at);g.stroke();
 }
 g.setLineDash([]);g.beginPath();g.moveTo(left,top);g.lineTo(left,top+ph);g.lineTo(left+pw,top+ph);g.stroke();
 g.fillStyle=fg;g.font='525 13px Inter, sans-serif';g.textAlign='center';
 g.fillText('Área (m²)',left+pw/2,h-9);
 if(!narrow){g.save();g.translate(7,top+ph/2);g.rotate(-Math.PI/2);g.fillText('Precio (COP)',0,0);g.restore();}
 g.globalAlpha=dark()?.76:.65;
 const radius=(points.length<150?5.3:points.length<600?4.6:3.85)*(narrow?.84:1);
 for(const dot of points){
  const r=dot.row;
  dot.x=left+x.pos(r.Area_Apartamento);
  dot.y=top+ph-y.pos(r.Precio_Apartamento);
  g.fillStyle=color(r.Estrato_Apartamento??missing);g.beginPath();g.arc(dot.x,dot.y,radius,0,2*Math.PI);g.fill();
 }
}
function renderScatter(){
 points=items.filter(row=>row.Precio_por_m2!=null).map(row=>({row}));
 if(!points.length){$('plot').innerHTML=empty('Sin precios o áreas para mostrar');$('legend').innerHTML='';return;}
 const strata=getOptions(points.map(p=>p.row),'Estrato_Apartamento');
 $('legend').innerHTML='<b>Estrato</b>'+strata.map(v=>`<span><i class="dot" style="background:${color(v)}"></i>${esc(v)}</span>`).join('');
 $('plot').innerHTML='<canvas id="dots" role="img" aria-label="Área en m² frente al precio en COP de '+points.length+' apartamentos por estrato. Datos disponibles en la tabla."></canvas>';
 const canvas=$('dots');
 function nearest(e){
  const rect=canvas.getBoundingClientRect();
  let d=e.pointerType==='touch'?20:11,best=null;
  for(const p of points){
    const dist=Math.hypot(e.clientX-rect.left-p.x,e.clientY-rect.top-p.y);
    if(dist<d){d=dist;best=p;}
  }
  return best;
 }
 canvas.onpointermove=e=>{
  const dot=nearest(e);canvas.style.cursor=dot?'pointer':'default';
  if(!dot){hideTip();return;}
  const row=dot.row;

  showTip('<b>'+esc(row.Nombre_Apartamento||row.Ciudad_Apartamento)+'</b>'+esc(row.Ciudad_Apartamento)+' · Estrato '+(row.Estrato_Apartamento??'sin dato')+'<br>'+metric(row.Area_Apartamento)+' · '+money(row.Precio_Apartamento)+'<br><small>'+money(row.Precio_por_m2)+' / m²</small>',e.clientX,e.clientY);
 };
 canvas.onpointerleave=hideTip;
 canvas.onclick=e=>{const dot=nearest(e);if(dot)showApartment(dot.row);};
 drawPlot();
}
new ResizeObserver(drawPlot).observe($('plot'));
document.fonts.ready.then(drawPlot);
$('scale').onchange=drawPlot;

// Orden, búsqueda y paginación de la tabla.
const columns=[
 ['Nombre_Apartamento','Apartamento'],['Ciudad_Apartamento','Ciudad'],['Estrato_Apartamento','Estrato'],['Habitaciones','Hab.'],['Banios','Baños'],['Area_Apartamento','Área'],['Precio_Apartamento','Precio'],['Precio_por_m2','Precio por m²']
];
const collator=new Intl.Collator('es-CO',{numeric:true,sensitivity:'base'});
const size=10;
function renderTable(){
 if(!dataset)return;
 const q=norm($('query').value);
 tableRows=q?items.filter(r=>[r.ID_Apartamento,r.Nombre_Apartamento,r.Direccion_Apartamento,r.Ciudad_Apartamento].some(v=>norm(v).includes(q))):items.slice();
 if(sortKey)tableRows.sort((a,b)=>{
  const x=a[sortKey],y=b[sortKey];
  if(x==null || y==null)return (x==null)-(y==null);
  return (typeof x==='number'?x-y:collator.compare(x,y))*sortDir;
 });
 $('tableTotal').textContent=fmt(tableRows.length);
 $('thead').innerHTML='<tr>'+columns.map(([key,name])=>`<th scope="col" aria-sort="${sortKey!==key?'none':sortDir===1?'ascending':'descending'}"><button>${name}${sortKey===key?'<span style="transform:rotate('+(sortDir===1?180:0)+'deg)">'+icon('down',15)+'</span>':icon('sort',15)}</button></th>`).join('')+'<th><span class="sr">Detalles</span></th></tr>';
 all('#thead button').forEach((btn,i)=>btn.onclick=()=>{const k=columns[i][0];sortDir=sortKey===k?-sortDir:1;sortKey=k;page=0;renderTable()});
 renderPage();
}
function renderPage(){
 const n=tableRows.length,start=page*size,end=Math.min(n,start+size);
 $('tbody').innerHTML=tableRows.slice(start,end).map((r,i)=>`<tr data-row="${i}">
 <td><button class="name">${esc(r.Nombre_Apartamento||r.ID_Apartamento)}</button></td><td>${esc(r.Ciudad_Apartamento)}</td>
 <td>${r.Estrato_Apartamento??'—'}</td><td>${r.Habitaciones??'—'}</td><td>${r.Banios??'—'}</td>
 <td>${metric(r.Area_Apartamento)}</td><td>${money(r.Precio_Apartamento)}</td><td>${money(r.Precio_por_m2)}</td><td>${icon('next',16)}</td></tr>`).join('')||'<tr><td colspan="9">No hay coincidencias.</td></tr>';
 all('#tbody [data-row]').forEach((tr,i)=>tr.onclick=()=>showApartment(tableRows[start+i]));
 $('range').textContent=(n?fmt(start+1)+' – '+fmt(end)+' de ':'')+fmt(n)+' apartamentos';
 const last=Math.ceil(n/size)-1;
 const pages=[...new Set([0,page-1,page,page+1,last])].filter(x=>x>=0&&x<=last).sort((a,b)=>a-b);
 $('pages').innerHTML='<button data-page="'+(page-1)+'" class="icon-btn" aria-label="Anterior" '+(page===0?'disabled':'')+'>'+icon('back')+'</button>'+
 pages.map((p,i)=>(i&&p-pages[i-1]>1?'…':'')+`<button class="icon-btn" data-page="${p}" ${p===page?'aria-current="page"':''}>${p+1}</button>`).join('')+
 '<button class="icon-btn" aria-label="Siguiente" data-page="'+(page+1)+'" '+(page>=last?'disabled':'')+'>'+icon('next')+'</button>';
 all('#pages button').forEach(btn=>btn.onclick=()=>{page=Number(btn.dataset.page);renderPage();$('apartamentos').scrollIntoView({block:'start'});});
}
$('query').oninput=()=>{page=0;renderTable()};

// Ventanas de detalle, ayuda y ampliación.
function openModal(title,html){
 hideTip();closeMenu();$('modalTitle').textContent=title;$('modalContent').innerHTML=html;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
$('dismiss').onclick=()=>modal.close();
for(const d of [modal,zoom])d.addEventListener('click',e=>{
 if(e.target!==d)return;
 const rect=d.getBoundingClientRect();
 if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)d.close();
});
function showApartment(r){
 const quality=[
 ['ID',r.ID_Apartamento],['Ciudad',r.Ciudad_Apartamento],['Dirección',r.Direccion_Apartamento],
 ['Precio publicado',money(r.Precio_Apartamento)],['Precio por m²',money(r.Precio_por_m2)],['Área',metric(r.Area_Apartamento)],
 ['Estrato',r.Estrato_Apartamento],['Habitaciones',r.Habitaciones],['Baños',r.Banios],['Garaje',r.Garaje],
 ['Antigüedad',r.Antiguedad_Apartamento==null?'':r.Antiguedad_Apartamento+(r.Antiguedad_Apartamento===1?' año':' años')],
 ['Remodelado',r.Apartamento_Remodelado],['Elevadores',r.Elevadores],['Portería',r.Porteria],['Gas',r.Gas],
 ['Zona de lavandería',r.Zona_Lavanderia],['Parqueadero',r.Parqueadero],['Fecha del registro',r.fecha_hora_informacion]
 ];
 let link='';
 try{const url=new URL(r.URL);if(url.protocol==='https:' && (url.hostname==='habi.co'||url.hostname.endsWith('.habi.co')))link='<a class="btn" rel="noopener noreferrer" target="_blank" href="'+esc(url.href)+'">Ver publicación en Habi</a>';}catch{}
 openModal(r.Nombre_Apartamento||'Ficha del apartamento','<dl>'+quality.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>'+link);
}
const help={
 scatter:['Área vs. precio','Cada punto representa un apartamento con área y precio disponibles. El color indica el estrato. Selecciona un punto para consultar su ficha.','En la escala logarítmica, distancias iguales representan el mismo cambio porcentual. La escala lineal muestra diferencias absolutas. La M indica millones de pesos colombianos.'],
 cities:['Distribución por ciudad','Cada barra representa el número de apartamentos en la ciudad. La más larga corresponde a la mayor cantidad. El porcentaje se calcula sobre todos los resultados de los filtros, incluidas las ciudades que no aparecen entre las primeras.','Selecciona una barra para filtrar el panel por esa ciudad. Vuelve a seleccionarla para quitar el filtro.'],
 matrix:['Matriz de correlaciones','El coeficiente de Pearson mide la relación lineal entre dos variables. Los tonos verdes indican relaciones positivas y los naranjas, negativas. Un valor cercano a cero indica poca asociación lineal.','Cada celda usa los registros con ambas variables disponibles. El guion indica que hay menos de dos pares válidos o que alguna variable es constante. Selecciona una celda para ver el número de pares. Una correlación no implica causalidad.']
};
all('[data-help]').forEach(el=>el.onclick=()=>{
 const [title,...body]=help[el.dataset.help];openModal(title,body.map(v=>'<p>'+v+'</p>').join(''));
});
let zoomState;
all('[data-expand]').forEach(btn=>btn.onclick=()=>{
 if(zoom.open){zoom.close();return;}
 const chart=$(btn.dataset.expand),placeholder=document.createComment('chart');
 zoomState={chart,placeholder,btn,title:btn.getAttribute('aria-label')};
 chart.replaceWith(placeholder);zoom.append(chart);
 btn.innerHTML=icon('close',21);btn.setAttribute('aria-label','Cerrar vista ampliada');btn.title='Cerrar';
 zoom.showModal();btn.focus({preventScroll:true});
});
zoom.onclose=()=>{
 hideTip();document.body.append($('tip'));
 const {chart,placeholder,btn,title}=zoomState;
 placeholder.replaceWith(chart);btn.innerHTML=icon('expand',19);btn.setAttribute('aria-label',title);btn.title=title;
 btn.focus({preventScroll:true});syncNav();
};
function showData(){
 if(!dataset)return;
 const d=dataset;
 openModal('Datos y metodología',`<p><b>${esc(currentFile)}</b></p><p>${fmt(d.items.length)} apartamentos de ${fmt(d.rows)} registros. ${d.lastDate?'Último corte del '+dateLabel(d.lastDate)+'.':''} ${d.hasType?'Se excluyeron '+fmt(d.other)+' inmuebles de otros tipos y '+fmt(d.unknown)+' sin clasificar.':'Al faltar Tipo_Inmueble, se consideraron apartamentos todos los registros.'}</p>
 ${d.duplicates||d.invalid||d.partial?'<p>'+fmt(d.duplicates)+' ID repetidos consolidados, '+fmt(d.invalid)+' filas inválidas descartadas y '+fmt(d.partial)+' apartamentos con precio o área faltante.</p>':''}
 <p><b>Selección actual</b><br>${fmt(stats.n)} apartamentos en ${fmt(stats.cities.length)} ${stats.cities.length===1?'ciudad':'ciudades'}. Los precios publicados están expresados en pesos colombianos (COP).</p>
 <p class="small">El precio promedio usa ${fmt(stats.counts[0])} precios válidos. El precio por m² es el promedio de dividir el precio de cada apartamento entre su área (${fmt(stats.counts[1])} registros). El área promedio usa ${fmt(stats.counts[2])} áreas positivas.</p>
 <p class="small">Se cuenta una vez cada ID_Apartamento y se conserva el dato no vacío más reciente de cada campo. Los filtros se aplican a todos los gráficos y a la exportación. La búsqueda de la tabla solo afecta esa vista.</p>
 <p class="small">Al recargar la página se reutiliza el último resultado de BigQuery hasta por cinco minutos. Los filtros y la importación manual de CSV funcionan solo en tu navegador.</p>`);
}
$('fileInfo').onclick=$('dataInfo').onclick=showData;

// Exportación de la selección e importación local de otro corte.
$('download').onclick=()=>{
 if(!items.length)return;
 const blob=new Blob([exportCSV(dataset,items)],{type:'text/csv;charset=utf-8;'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download='InmoData_'+items.length+'_apartamentos.csv';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('upload').onclick=()=>{
 openModal('Importar CSV',`<p>Explora otro corte de InmoData. El archivo se procesa en este navegador y se descarta al recargar la página.</p>
 <label class="drop">${icon('upload',29)}<span>Selecciona o arrastra tu CSV</span><input type="file" accept=".csv,text/csv" id="selectFile"><small>Hasta 20 MB · UTF-8 o Windows-1252</small></label>
 <p id="importMessage" role="status"></p>
 <p class="small">Se admiten archivos separados por barra vertical (|), coma, punto y coma o tabulación. Usa precios en COP y áreas en m².</p>
 <details><summary>Ver columnas obligatorias</summary><p>${required.join(', ')}.</p><p>Si falta Tipo_Inmueble, se interpretan todas las filas como apartamentos. Para consolidar ID repetidos, incluye fecha_hora_informacion en formato ISO.</p></details>
 <div id="useFile"></div>`);
 let seq=0;
 const parse=async file=>{
  const current=++seq,el=$('importMessage');el.className='small';
  $('useFile').innerHTML='';el.textContent='Revisando el archivo…';
  try{
   if(!file || !file.name.toLowerCase().endsWith('.csv'))throw Error('Selecciona un archivo con extensión .csv.');
   if(file.size>20*1024*1024)throw Error('El archivo supera 20 MB. Importa un corte más pequeño.');
   const buffer=await file.arrayBuffer();if(current!==seq||!el.isConnected)return;
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer)}catch{text=new TextDecoder('windows-1252').decode(buffer)}
   const d=loadData(text);
   el.textContent=file.name+' · '+fmt(d.items.length)+' apartamentos de '+fmt(d.rows)+' filas. '+(d.hasType?fmt(d.other+d.unknown)+' de otros tipos o sin clasificar. ':'Sin Tipo_Inmueble, se tratan todas las filas como apartamentos. ')+fmt(d.duplicates)+' duplicadas, '+fmt(d.invalid)+' inválidas y '+fmt(d.partial)+' sin precio o área válidos.';
   $('useFile').innerHTML='<button class="btn primary">Usar estos datos</button>';
   $('useFile').firstChild.onclick=()=>{modal.close();initialize(d,file.name);window.scrollTo(0,0)};
  }catch(e){el.className='error';el.textContent=e.message;}
 };
 const drop=modal.querySelector('.drop');
 $('selectFile').onchange=e=>parse(e.target.files[0]);
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('dragging')};
 drop.ondragleave=()=>drop.classList.remove('dragging');
 drop.ondrop=e=>{e.preventDefault();drop.classList.remove('dragging');parse(e.dataTransfer.files[0])};
};
function syncNav(){
 if(zoom.open)return;
 const offset=$('header').offsetHeight+(getComputedStyle(document.querySelector('.filter-wrap')).position==='sticky'?$('filters').offsetHeight+40:0)+35;
 let current='resumen';
 for(const key of ['correlaciones','apartamentos'])if($(key).getBoundingClientRect().top<=offset)current=key;
 if(innerHeight+scrollY>=document.documentElement.scrollHeight-2)current='apartamentos';
 all('nav a').forEach(link=>{if(link.hash==='#'+current)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')});
}
addEventListener('scroll',syncNav,{passive:true});
all('nav a,.brand').forEach(a=>a.onclick=()=>closeMenu());

// El HTML recibe las filas de la consulta de Python. No hay un CSV de respaldo.
function start() {
  try {
    const elemento = $('fuente-inmodata');
    if (!elemento) {
      throw Error('Recarga la página para obtener los datos de BigQuery.');
    }
    const fuente = JSON.parse(elemento.textContent);
    original = fuente.nombre;
    base = loadRows(fuente.columnas, fuente.filas);
    initialize(base, original);
    if (['#apartamentos', '#correlaciones'].includes(location.hash)) {
      $(location.hash.slice(1)).scrollIntoView();
    }
  } catch (error) {
    $('date').textContent = 'Fuente no disponible';
    $('notice').hidden = false;
    $('notice').textContent = error.message;
    console.error(error);
  }
}

start();

const cacheIA=new Map();
$('resumenIA').onclick=async()=>{
 if(!stats?.n)return;
 const {n,price,perM2,area,cities,counts}=stats;
 const redondear=x=>x==null?null:Math.round(x);
 const datos={total:n,precioCOP:redondear(price),m2COP:redondear(perM2),
   areaM2:area==null?null:+area.toFixed(2),conPrecio:counts[0],conM2:counts[1],conArea:counts[2]};
 const cuerpo=JSON.stringify(datos);
 const formato=x=>x==null?'Sin datos':x.toLocaleString('es-CO');
 openModal('Resumen con IA',`
   <p class="small">Selección actual · ${formato(n)} inmuebles · Promedios</p>
   <dl><dt>Precio (COP)</dt><dd>${formato(datos.precioCOP)}</dd>
   <dt>Precio por m² (COP)</dt><dd>${formato(datos.m2COP)}</dd>
   <dt>Área (m²)</dt><dd>${formato(datos.areaM2)}</dd></dl>
   <p id="textoIA" role="status">Generando resumen con Gemini…</p>
   <p class="small">Gemini recibe solo cifras agregadas de los filtros generales. La búsqueda de la tabla se excluye. Verifica las conclusiones con los indicadores.</p>`);
 const salida=$('textoIA');
 try{
   if(!cacheIA.has(cuerpo)){
     const r=await fetch('/api/resumen',{method:'POST',headers:{'Content-Type':'application/json'},body:cuerpo,signal:AbortSignal.timeout(45000)});
     if(!r.ok)throw Error();
     const {texto}=await r.json();
     if(!texto)throw Error();
     if(cacheIA.size>=30)cacheIA.clear();
     cacheIA.set(cuerpo,texto);
   }
   salida.textContent=cacheIA.get(cuerpo);
 }catch{
   salida.textContent='No se pudo generar el resumen con IA. Los promedios siguen disponibles.';
   const boton=document.createElement('button');
   boton.className='btn';boton.textContent='Reintentar';
   boton.onclick=()=>$('resumenIA').click();
   salida.after(boton);
 }
};
