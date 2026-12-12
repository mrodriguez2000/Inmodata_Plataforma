import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadData,summary,matrix,filterData,exportCSV,pearson} from '../web/data.mjs';
const d=loadData(readFileSync(new URL('../datos/apartamentos_consolidados.csv',import.meta.url),'utf8'));
const approx=(v,x)=>assert.ok(Math.abs(v-x)<1e-5,v+' ≠ '+x);
test('Corte de InmoData, clasificación y promedios comprobados con pandas',()=>{
  assert.equal(d.header.length,21);assert.equal(d.rows,1835);assert.equal(d.other,101);
  assert.equal(d.lastDate,'2026-11-15');
  const s=summary(d.items);
  assert.equal(s.n,1734);assert.equal(s.cities.length,26);
  assert.deepEqual(s.cities.slice(0,2),[['Bogotá',685],['Soacha',201]]);
  approx(s.price,276792115.6689677);approx(s.perM2,4996364.971470576);
  approx(s.area,56.05767012687428);
  assert.equal(s.cities.reduce((sum,[,n])=>sum+n,0),s.n);
});
test('Correlaciones simétricas, pares completos y precios frente a área',()=>{
  const grid=matrix(d.items,d.metrics);
  assert.equal(grid.length,8);
  for(let i=0;i<grid.length;i++){
    approx(grid[i][i].r,1);
    for(let j=0;j<grid.length;j++)assert.deepEqual(grid[i][j],grid[j][i]);
  }
  approx(grid[0][1].r,.6900814786824702);
  assert.equal(grid[0][2].n,1732);
  assert.equal(grid[2][7].n,1730);
});
const f={Ciudad_Apartamento:new Set(['Bogotá']),Estrato_Apartamento:new Set([3]),Habitaciones:new Set([3]),price:[2e8,3e8]};
test('Filtros simultáneos de ciudad, estrato, habitaciones y precio',()=>{
  const rows=filterData(d.items,f),s=summary(rows);
  assert.equal(s.n,74);assert.deepEqual(s.cities,[['Bogotá',74]]);
  approx(s.price,256406801.7972973);approx(s.perM2,4915836.254460017);approx(s.area,52.66216216216216);
  approx(pearson(rows,'Precio_Apartamento','Area_Apartamento').r,.4518149268315531);
  assert.equal(pearson(rows,'Precio_Apartamento','Habitaciones').r,null);
  assert.equal(pearson(rows,'Estrato_Apartamento','Estrato_Apartamento').r,null);
});
test('Varias ciudades, precio exacto incluido, sin resultados y filtro vacío',()=>{
  assert.equal(filterData(d.items,{Ciudad_Apartamento:new Set(['Bogotá','Soacha'])}).length,886);
  const equal=filterData(d.items,{price:[2e8,2e8]});
  assert.ok(equal.length);assert.ok(equal.every(r=>r.Precio_Apartamento===2e8));
  assert.equal(summary(filterData(d.items,{price:[0,100]})).price,null);
  assert.equal(filterData(d.items,{}).length,1734);
});
test('Importar y exportar las 21 variables, nombres, orden e ID originales',()=>{
  const subset=filterData(d.items,f);
  const restored=loadData(exportCSV(d,subset));
  assert.deepEqual(d.header,restored.header);
  assert.deepEqual(subset.map(x=>x.raw),restored.items.map(x=>x.raw));
});
test('Valores colombianos, comillas, varias líneas, importación sin tipo y versiones por ID',()=>{
 const input='ID_Apartamento;Ciudad_Apartamento;Precio_Apartamento;Área_Apartamento;Estrato_Apartamento;Habitaciones;Nombre_Apartamento;fecha_hora_informacion;Baños\n001;CALI;$ 320.000.000;50,5 M²;3;2;"Edificio;\n""Azul""";2026-04-01;2\n001;CALI;350000000.0;;4;;;2026-05-01;\n002;CALI;9e7;0;4;2;Otro;2026-05-01;1';
 const sample=loadData(input);assert.equal(sample.items.length,2);
 const a=sample.items[0];assert.equal(a.Nombre_Apartamento,'Edificio;\n"Azul"');
 assert.equal(a.ID_Apartamento,'001');assert.equal(a.Precio_Apartamento,350000000);
 assert.equal(a.Area_Apartamento,50.5);assert.equal(a.Estrato_Apartamento,4);assert.equal(a.Banios,2);
 approx(summary(sample.items).perM2,350000000/50.5);
 assert.equal(summary(sample.items).price,220000000);
});
test('Archivo inválido rechazado, campos faltantes y delimitadores',()=>{
 assert.throws(()=>loadData('ID_Apartamento,Nombre\n1,A'),/obligatorias/);
 for(const sep of [',','|','\t',';']){
  const data=loadData(['ID_Apartamento','Ciudad_Apartamento','Precio_Apartamento','Area_Apartamento','Estrato_Apartamento','Habitaciones'].join(sep)+'\n'+['T','CALI','100000000','50','','3'].join(sep));
  assert.equal(data.items[0].Estrato_Apartamento,null);
  assert.equal(summary(data.items).perM2,2e6);
 }
});
