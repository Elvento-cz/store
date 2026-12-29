const API_BASE=(window.ELVENTO_CONFIG&&window.ELVENTO_CONFIG.apiBase||"").replace(/\/$/,"");
let products=[],active="Vše";
const $=s=>document.querySelector(s);
const toast=m=>{const el=$("#toast");el.textContent=m;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2400)};
function safeUrl(v){try{const u=new URL(v);return ["https:","http:"].includes(u.protocol)?u.href:null}catch{return null}}
function render(){
 const q=$("#search").value.trim().toLocaleLowerCase("cs");
 const cats=["Vše",...new Set(products.map(p=>p.category).filter(Boolean))];
 $("#filters").innerHTML=cats.map(c=>`<button class="filter ${c===active?"active":""}" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join("");
 $("#filters").querySelectorAll("button").forEach(b=>b.onclick=()=>{active=b.dataset.cat;render()});
 const shown=products.filter(p=>(active==="Vše"||p.category===active)&&[p.name,p.category,p.description].join(" ").toLocaleLowerCase("cs").includes(q));
 $("#products").innerHTML=shown.map(p=>`<article class="product"><div class="product-image">${escapeHtml((p.category||"E").slice(0,1).toUpperCase())}</div><div class="product-content"><span class="product-category">${escapeHtml(p.category||"Výběr ELVENTO")}</span><h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description||"Pečlivě vybraný produkt.")}</p><div class="product-bottom"><span class="price">${escapeHtml(p.price||"Cena u obchodníka")}</span>${safeUrl(p.url)?`<a class="product-link" href="${escapeHtml(safeUrl(p.url))}" target="_blank" rel="noopener noreferrer sponsored">Zobrazit produkt ↗</a>`:"<span class='product-link'>Připravuje se</span>"}</div></div></article>`).join("");
 $("#empty").hidden=shown.length>0;
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function load(){
 try{const r=await fetch(API_BASE+"/api/products",{headers:{Accept:"application/json"}});if(!r.ok)throw Error();const d=await r.json();products=Array.isArray(d.products)?d.products:[]}
 catch{products=[];$("#products").innerHTML="<p class='loading'>Katalog se právě připravuje. Zkuste to prosím později.</p>";$("#empty").hidden=true;return}
 render();
}
$("#search").addEventListener("input",render);$("#year").textContent=new Date().getFullYear();load();