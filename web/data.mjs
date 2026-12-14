// Las columnas de la tabla conservan los nombres de apartamentos_consolidados.
export const required = ['ID_Apartamento','Ciudad_Apartamento','Precio_Apartamento','Area_Apartamento','Estrato_Apartamento','Habitaciones'];
export const dimensions = [
  ['Precio_Apartamento','Precio'],['Area_Apartamento','Área'],['Estrato_Apartamento','Estrato'],
  ['Habitaciones','Habitaciones'],['Banios','Baños'],['Garaje','Garaje'],
  ['Antiguedad_Apartamento','Antigüedad'],['Elevadores','Elevadores']
];
export const norm = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const canonical = [...new Set([...required,...dimensions.map(([key])=>key),'Nombre_Apartamento','Direccion_Apartamento','Apartamento_Remodelado','URL','Tipo_Inmueble','Porteria','Zona_Lavanderia','Gas','Parqueadero','fecha_hora_informacion','archivo_origen'])];
const known = new Map(canonical.map(key=>[norm(key),key]));
known.set('banos','Banios');
const missing = v => !v || /^(null|none|nan|n\/a|\\N)$/i.test(v);
const cmp = new Intl.Collator('es-CO',{numeric:true,sensitivity:'base'});
export function cityName(city){
  if (!city) return 'Sin dato';
  const label = city.trim().toLocaleLowerCase('es').replace(/(^|[\s-])\p{L}/gu, c=>c.toUpperCase());
  return label==='Tocancipa'?'Tocancipá':label;
}
function rowsFrom(text,sep){
  const rows=[];
  let row=[],val='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){
      if(c==='"' && text[i+1]==='"'){val+='"';i++;}
      else if(c==='"') quoted=false;
      else val+=c;
    }else if(c==='"' && !val.trim()){quoted=true;val='';}
    else if(c===sep){row.push(val.trim());val='';}
    else if(c==='\n'||c==='\r'){
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(val.trim());
      if(row.some(Boolean)) rows.push(row);
      row=[];val='';
    }else val+=c;
  }
  if(quoted) throw Error('Hay un campo con comillas sin cerrar. Revisa el archivo.');
  row.push(val.trim());
  if(row.some(Boolean)) rows.push(row);
  return rows;
}
export function numberValue(v,key){
  if(missing(v))return null;
  if(/^(no tiene|no)$/i.test(v) && ['Garaje','Elevadores'].includes(key))return 0;
  let s=String(v).replace(/(cop|m²|m2|años?|\s|\$)/gi,'');
  if(!s) return null;
  if(s.includes('.') && s.includes(',')){
    s=s.lastIndexOf('.')>s.lastIndexOf(',')?s.replaceAll(',',''):s.replaceAll('.','').replace(',','.');
  }else if(/^\d{1,3}([.,]\d{3}){2,}$/.test(s)|| (key==='Precio_Apartamento' && /^\d{1,3}[.,]\d{3}$/.test(s))){
    s=s.replace(/[.,]/g,'');
  }else s=s.replace(',','.');
  const n=Number(s);
  return Number.isFinite(n) && n>=0 && (n>0||!['Area_Apartamento','Precio_Apartamento'].includes(key))?n:null;
}
export function loadData(text){
  const body=text.replace(/^\uFEFF/,'').trimStart();
  const head=body.split(/[\r\n]/,1)[0];
  const sep=['|',',',';','\t'].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
  const [header,...lines]=rowsFrom(body,sep);
  return loadRows(header, lines);
}

// Punto de entrada común a BigQuery (flujo inicial) y a la importación manual.
export function loadRows(header,lines){
  if(!Array.isArray(header)||!Array.isArray(lines)||!lines.length)
    throw Error('El origen debe contener encabezados y al menos una fila de datos.');
  const keys=header.map(k=>known.get(norm(k))||k);
  if(new Set(keys).size!==keys.length||keys.some(k=>!k))throw Error('Revisa las columnas sin nombre o con nombres repetidos.');
  const absent=required.filter(k=>!keys.includes(k));
  if(absent.length)throw Error('Faltan columnas obligatorias. Revisa '+absent.join(', ')+'.');
  const all=new Map();
  let invalid=0,duplicates=0,other=0,unknown=0;
  const hasType=keys.includes('Tipo_Inmueble');
  for(const fields of lines){
    if(!Array.isArray(fields)||fields.length!==keys.length){invalid++;continue;}
    const item=Object.create(null);
    keys.forEach((key,i)=>{
      const texto=String(fields[i]??'').trim();
      item[key]=missing(texto)?'':texto;
    });
    if(!item.ID_Apartamento){invalid++;continue;}
    const existing=all.get(item.ID_Apartamento);
    if(existing){
      duplicates++;
      // Para cada campo, conservar el valor no vacío más reciente.
      existing.push(item);
    }else all.set(item.ID_Apartamento,[item]);
  }
  const items=[];
  let lastDate='';
  for(const versions of all.values()){
    if(versions.length>1)versions.sort((a,b)=>String(b.fecha_hora_informacion||'').localeCompare(a.fecha_hora_informacion||''));
    const raw=versions[0];
    for(let i=1;i<versions.length;i++)for(const k of keys)if(!raw[k])raw[k]=versions[i][k];
    if(hasType && !['apartamento','apartaestudio','apto','apartamentos'].includes(norm(raw.Tipo_Inmueble))){
      if(raw.Tipo_Inmueble)other++; else unknown++; continue;
    }
    const item={raw};
    for(const k of keys)if(!['raw','__proto__','Precio_por_m2'].includes(k)) item[k]=raw[k];
    for(const [k] of dimensions) item[k]=numberValue(raw[k],k);
    item.Precio_por_m2=item.Precio_Apartamento && item.Area_Apartamento ? item.Precio_Apartamento/item.Area_Apartamento:null;
    item.Ciudad_Apartamento=cityName(raw.Ciudad_Apartamento);
    const day=raw.fecha_hora_informacion?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    if(day && day>lastDate && !isNaN(Date.parse(day)))lastDate=day;
    items.push(item);
  }
  if(!items.length)throw Error('No se encontraron apartamentos con un ID válido. Revisa el tipo de inmueble y los separadores.');
  if(!items.some(r=>r.Precio_Apartamento && r.Area_Apartamento))throw Error('No hay apartamentos con precio y área válidos. Revisa las unidades y los separadores numéricos.');
  return {header,keys,items,other,unknown,invalid,duplicates,hasType,lastDate,rows:lines.length,
    metrics:dimensions.filter(([k])=>keys.includes(k)),
    partial:items.filter(r=>!r.Precio_por_m2).length};
}
export const groupFields=['Ciudad_Apartamento','Estrato_Apartamento','Habitaciones'];
export function getOptions(items,field){
  return [...new Set(items.map(item=>item[field]??'Sin dato'))].sort((a,b)=>cmp.compare(String(a),String(b)));
}
export function filterData(items,filters){
  return items.filter(item=>groupFields.every(k=> !filters[k]?.size || filters[k].has(item[k]??'Sin dato')) &&
    (!filters.price || (item.Precio_Apartamento!=null && item.Precio_Apartamento>=filters.price[0] && item.Precio_Apartamento<=filters.price[1])));
}
export function summary(items){
  const cities=new Map(),sums=[0,0,0],counts=[0,0,0];
  for(const row of items){
    const name=row.Ciudad_Apartamento;
    cities.set(name,(cities.get(name)||0)+1);
    [row.Precio_Apartamento,row.Precio_por_m2,row.Area_Apartamento].forEach((v,i)=>{
      if(Number.isFinite(v)){sums[i]+=v;counts[i]++;}
    });
  }
  const [price,perM2,area]=sums.map((s,i)=>counts[i]?s/counts[i]:null);
  return {n:items.length,price,perM2,area,counts,cities:[...cities].sort((a,b)=>b[1]-a[1]||cmp.compare(a[0],b[0]))};
}
// Covarianzas incrementales para pares completos. La correlación es indefinida con varianza cero.
export function pearson(items,x,y){
  let n=0,mx=0,my=0,sx=0,sy=0,sxy=0;
  for(const row of items){
    const a=row[x],b=row[y];
    if(!Number.isFinite(a)||!Number.isFinite(b))continue;
    n++;
    const dx=a-mx,dy=b-my;
    mx+=dx/n;my+=dy/n;
    sx+=dx*(a-mx);sy+=dy*(b-my);sxy+=dx*(b-my);
  }
  const r=n>1 && sx>0 && sy>0 ? Math.max(-1,Math.min(1,sxy/Math.sqrt(sx*sy))):null;
  return {n,r};
}
export function matrix(items,metrics){
  const result=metrics.map(()=>[]);
  for(let i=0;i<metrics.length;i++)for(let j=0;j<=i;j++)
    result[i][j]=result[j][i]=pearson(items,metrics[i][0],metrics[j][0]);
  return result;
}
export function exportCSV(dataset,items){
  function escapeCell(v){
    let s=String(v??'');
    if(/^[=+@\-\t\r]/.test(s))s="'"+s;
    return /[",;|\r\n\t]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
  }
  return '\uFEFF'+[dataset.header.map(escapeCell).join('|'),...items.map(row=>dataset.keys.map(k=>escapeCell(row.raw[k])).join('|'))].join('\r\n');
}
