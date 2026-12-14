const paths={
 home:'<path d="M3 21V5l9-3v19m0-13 9 3v10M1 21h22M7 8v1m0 4v1m9-1v1m0 3v1"/>',
 nav:'<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
 matrix:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/>',
 table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14.5h18M10 9v11"/>',
 upload:'<path d="M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4M12 16V3M7 8l5-5 5 5"/>',
 download:'<path d="M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4M12 3v13m-5-5 5 5 5-5"/>',
 moon:'<path d="M20.9 13.45A9 9 0 0 1 10.6 3.1a9 9 0 1 0 10.3 10.35Z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M7 3v4m10-4v4M3 10h18M7 14h1m4 0h1m-6 3h1"/>',
 info:'<circle cx="12" cy="12" r="9.2"/><path d="M12 16v-4.8M12 8h.01" stroke-width="2.1"/>',
 pin:'<path d="M19.5 10C19.5 15.6 12 22 12 22S4.5 15.6 4.5 10a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="10" r="2.6"/>',
 layers:'<path d="m12 2 10 5-10 5L2 7zm-10 10 10 5 10-5M2 17l10 5 10-5"/>',
 bed:'<path d="M3 18v2m18-2v2M2 18v-5a2 2 0 0 1 2-2h16q2 0 2 2v5zM4 11V6q0-2 2-2h12q2 0 2 2v5M12 4v7"/>',
 money:'<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M5.5 12h.1m12.8 0h.1"/>',
 reset:'<path d="M3 4v6h6M3.4 10a9 9 0 1 1 2 8"/>',
 down:'<path d="m6.5 9 5.5 5.5L17.5 9"/>',
 expand:'<path d="M8 4H4v4m12-4h4v4M8 20H4v-4m12 4h4v-4"/>',
 close:'<path d="M6 6l12 12M6 18 18 6"/>',
 search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
 back:'<path d="m15 6-6 6 6 6"/>',
 next:'<path d="m9 6 6 6-6 6"/>',
 sort:'<path d="m8 9 4-4 4 4m-8 6 4 4 4-4"/>',
 db:'<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13a8 3 0 0 0 16 0v-13M4 12a8 3 0 0 0 16 0"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v1"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 file:'<path d="M5 21V3h9l5 5v13zM14 3v6h5M9 13h6m-6 4h6"/>',
 question:'<circle cx="12" cy="12" r="9.3"/><path d="M9.3 9a2.8 2.8 0 0 1 5.5.4c0 2.3-2.8 2.3-2.8 4.1M12 16.7h.01"/>',
 filter:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>'
};
export function icon(name,size=18){
 return '<svg class="icon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
}
const rep=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
function wrap(content,defs){
 return '<svg viewBox="0 0 112 104" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>'+defs+'</defs>'+content+'</svg>';
}
function grad(name,a,b,x=1){
 return '<linearGradient id="'+name+'" x1="0" x2="'+x+'" y1="0" y2="1"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient>';
}
function tower(x,y,w,h,n){
 const d=w*.43,f=h/n;
 return `<g transform="translate(${x} ${y})">
 <path d="M0 0 ${w} ${d} V${h+d} L0 ${h}Z" fill="url(#wall)"/>
 <g transform="translate(${w} ${d}) skewY(24)">
 <path d="M0 0h-${w}v${h}h${w}Z" fill="url(#left)"/>
 ${rep(n,i=>'<path fill="#14a99e" opacity=".84" d="M-'+(w-3)+' '+(i*f+2)+'h'+(w-6)+'v'+f*.54+'h-'+(w-6)+'z"/><path stroke="#c0fff5" stroke-width="1.6" d="M-'+(w-1)+' '+((i+1)*f-1)+'H2"/>')}
 <path d="M-${w*.68} 0v${h}m${w*.37} 0V0" stroke="#a2f3e7" stroke-width="1.5"/>
 </g>
 <g transform="translate(${w} ${d}) skewY(-24)">
 <path d="M0 0h${w*.74}v${h}H0z" fill="url(#wall)"/>
 ${rep(n,i=>rep(2,j=>'<rect x="'+(w*(.13+j*.31))+'" y="'+(i*f+2)+'" width="'+w*.18+'" height="'+(f*.56)+'" fill="#077d78" opacity=".7"/>'))}
 </g>
 <path d="M0 0 ${w*.74} -${d*.76} ${w*1.74} ${d*.24} ${w} ${d}Z" fill="#e1fffb"/>
 <path d="M4 0 ${w*.74} -${d*.76-2} ${w*1.74-4} ${d*.24} ${w} ${d-2}Z" fill="#80e0d7"/>
 </g>`;
}
export const buildings=wrap(`
 <path d="M4 77 56 54l54 21-50 25Z" fill="#8cdad0" opacity=".27"/>
 ${tower(34,19,30,61,7)}${tower(15,47,22,33,4)}
 <path fill="#a0e8dc" d="M9 81 35 92l-5 2L4 83z"/>
 <path d="M84 79V63m10 20V70" stroke="#4aaf9d" stroke-width="2"/>
 <ellipse cx="84" cy="62" rx="5.8" ry="12" fill="url(#tree)"/><ellipse cx="94" cy="69" rx="5" ry="9" fill="url(#tree)"/>`,grad('wall','#33c2b3','#098d87')+grad('left','#a4f8eb','#64dbca')+grad('tree','#73e6c5','#18a98d'));
function stack(x,y,n){
 return `<g transform="translate(${x} ${y})">${rep(n,i=>`<g transform="translate(0 ${i*-7})"><path d="M-25 0v6a25 9 0 0 0 50 0V0" fill="url(#edge)"/><ellipse rx="25" ry="9" fill="url(#top)" stroke="#d0e6ff" stroke-width=".9"/><ellipse rx="20" ry="6.4" stroke="#83b6ff"/></g>`)}</g>`;
}
export const coins=wrap(`
 <ellipse cx="58" cy="85" rx="48" ry="9" fill="#669ef8" opacity=".15"/>
 ${stack(44,65,7)}
 <g transform="translate(72 63) rotate(18)">
 <ellipse cx="-4" rx="23" ry="30" fill="url(#edge)"/><ellipse rx="23" ry="30" fill="url(#top)" stroke="#dcebff" stroke-width="1.5"/>
 <ellipse rx="19" ry="25" fill="url(#coin)" stroke="#669ffc" stroke-width="1.3"/>
 <path d="M7-9C3-14-6-12-6-6s13 5 13 11S-2 14-7 9M0-16v32" stroke="#f7fbff" stroke-width="3.4" stroke-linecap="round"/></g>`,
 '<linearGradient id="edge"><stop stop-color="#74aaff"/><stop offset=".28" stop-color="#a3ceff"/><stop offset=".63" stop-color="#518ef0"/><stop offset="1" stop-color="#326cdb"/></linearGradient>'+grad('top','#dbeaff','#91bfff')+grad('coin','#8abdff','#3677ed'));
export const house=wrap(`
 <path d="M8 75 52 54l53 21-45 23Z" fill="#9877ea" opacity=".19"/>
 <path d="M18 44 39 18 63 46v46L18 74Z" fill="url(#front)"/>
 <path d="M63 46 95 31v45L63 92Z" fill="url(#side)"/>
 <path d="M10 48 36 13l7 3 28 43-6 3L38 24 16 51l-6-3Z" fill="#7952ce"/>
 <path d="M36 13 69 3l33 41-31 15Z" fill="url(#roof)"/>
 <path d="m71 59 31-15v6L71 65l-6-3Z" fill="#6743c1"/>
 <path d="M29 78V54l13 5v25Z" fill="#966be4"/><path d="M46 59l10 4v12l-10-4zM22 48l4 1v12l-4-1z" fill="#b599f2"/>
 <path d="M28 78V53l14 5" stroke="#fff" stroke-width="1.4"/>
 <circle cx="79" cy="76" r="20" fill="url(#badge)" stroke="#f5efff" stroke-width="2"/>
 <text x="79" y="81" text-anchor="middle" fill="white" font-size="18" font-weight="650">m²</text>`,
 grad('front','#f6edff','#d1b8ff')+grad('side','#bda1ff','#9066ee')+grad('roof','#bb9aff','#9061e9')+grad('badge','#b289ff','#7944d8'));
export const area=wrap(`
 <path d="m9 65 46-25 48 25-46 26Z" fill="#eb9f42" opacity=".2"/>
 <path d="m9 53 48 26v7L9 60Z" fill="#ffb365"/><path d="m57 79 46-26v7L57 86Z" fill="#f19346"/>
 <path d="m9 53 46-25 48 25-46 26Z" fill="url(#slab)" stroke="#f1ac59"/>
 <path d="M10 53v-9l45-25v9zm45-34 47 24v10L55 28Z" fill="#fff1d5"/>
 <path d="M14 54v-9l41-22v9zm41-31 43 22v9L55 32Z" fill="#ffbc6f"/>
 <path d="M10 43 55 18l48 25-5 3-43-22-40 22z" fill="#ffddaa"/>
 <path d="M10 43v11l5 3V46m88-3v11l-5 3V46" fill="#f99b43"/>
 <path d="M38 66 58 55 36 43m33 7 13-7" stroke="#f29b4f" stroke-width="4"/>
 <path d="M38 63 58 52 36 40m33 7 13-7" stroke="#fff3d4" stroke-width="4"/>
 <path d="M10 35 54 11l48 24M9 31v8m45-32v8m48 16v8M10 69l46 25 46-25M7 71l5-5m41 31 6-6m41-25 5 5" stroke="#eb902d" stroke-width="1.6" stroke-linecap="round"/>`,grad('slab','#ffcf89','#fff0cf'));
