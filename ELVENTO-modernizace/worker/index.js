const GH_API = "https://api.github.com";
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://elvento-cz.github.io",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Vary": "Origin"
};
function response(data,status=200,extra={}){return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...CORS_HEADERS,...extra}})}
function randomHex(bytes=32){const a=new Uint8Array(bytes);crypto.getRandomValues(a);return [...a].map(x=>x.toString(16).padStart(2,"0")).join("")}
function allowedOrigin(req,env){const o=req.headers.get("Origin");return !o||o===env.ALLOWED_ORIGIN}
async function gh(path,token,init={}){return fetch(GH_API+path,{...init,headers:{Accept:"application/vnd.github+json","Authorization":"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28",...(init.headers||{})}})}
async function getSession(req,env){const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return null;const raw=await env.SESSIONS.get("session:"+token);if(!raw)return null;const s=JSON.parse(raw);if(s.expires<Date.now()){await env.SESSIONS.delete("session:"+token);return null}return {id:token,...s}}
function isAdmin(login,env){return (env.ADMIN_GITHUB_USERS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean).includes(String(login).toLowerCase())}
async function readCatalog(env){const url=`/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${env.CATALOG_PATH||"data/catalog.json"}?ref=${encodeURIComponent(env.GITHUB_BRANCH||"main")}`;const r=await fetch(GH_API+url,{headers:{Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"}});if(r.status===404)return {products:[],sha:null};if(!r.ok)throw new Error("GitHub read failed: "+r.status);const f=await r.json();const bytes=Uint8Array.from(atob(f.content.replace(/\n/g,"")),c=>c.charCodeAt(0));const txt=new TextDecoder().decode(bytes);return {products:JSON.parse(txt).products||[],sha:f.sha}}
function validProducts(products){if(!Array.isArray(products)||products.length>500)return false;return products.every(p=>p&&typeof p.id==="string"&&p.id.length<100&&typeof p.name==="string"&&p.name.trim()&&p.name.length<=120&&typeof p.category==="string"&&p.category.trim()&&p.category.length<=60&&typeof(p.description||"")==="string"&&(p.description||"").length<=500&&typeof(p.price||"")==="string"&&(p.price||"").length<=60&&(!p.url||(typeof p.url==="string"&&/^https:\/\//i.test(p.url)&&p.url.length<2000)))}
export default {async fetch(req,env){
 const url=new URL(req.url),path=url.pathname;
 if(req.method==="OPTIONS"){return new Response(null,{status:204,headers:CORS_HEADERS})}
 if(!allowedOrigin(req,env))return response({error:"Origin not allowed"},403);
 try{
  if(path==="/auth/login"&&req.method==="GET"){
   const state=randomHex(24);await env.SESSIONS.put("state:"+state,"1",{expirationTtl:600});
   const redirect=`https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(env.GITHUB_CLIENT_ID)}&redirect_uri=${encodeURIComponent(env.GITHUB_CALLBACK_URL)}&scope=read:user%20public_repo&state=${state}`;
   return Response.redirect(redirect,302)
  }
  if(path==="/auth/callback"&&req.method==="GET"){
   const code=url.searchParams.get("code"),state=url.searchParams.get("state");
   if(!code||!state||!await env.SESSIONS.get("state:"+state))return new Response("Neplatný nebo vypršelý OAuth požadavek.",{status:400});
   await env.SESSIONS.delete("state:"+state);
   const tr=await fetch("https://github.com/login/oauth/access_token",{method:"POST",headers:{Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,code,redirect_uri:env.GITHUB_CALLBACK_URL})});
   const td=await tr.json();if(!td.access_token)return new Response("GitHub OAuth přihlášení se nezdařilo.",{status:401});
   const ur=await gh("/user",td.access_token);if(!ur.ok)return new Response("Nepodařilo se ověřit GitHub účet.",{status:401});
   const user=await ur.json();if(!isAdmin(user.login,env))return new Response("Tento GitHub účet nemá oprávnění administrátora.",{status:403});
   const session=randomHex(32);await env.SESSIONS.put("session:"+session,JSON.stringify({login:user.login,githubToken:td.access_token,expires:Date.now()+8*60*60*1000}),{expirationTtl:28800});
   return Response.redirect(env.ADMIN_URL+"#session="+session,302)
  }
  if(path==="/api/products"&&req.method==="GET"){const data=await readCatalog(env);return response({products:data.products})}
  if(path==="/api/me"&&req.method==="GET"){const s=await getSession(req,env);if(!s||!isAdmin(s.login,env))return response({error:"Unauthorized"},401);return response({login:s.login})}
  if(path==="/api/admin/products"&&(req.method==="GET"||req.method==="PUT")){
   const s=await getSession(req,env);if(!s||!isAdmin(s.login,env))return response({error:"Unauthorized"},401);
   if(req.method==="GET"){const data=await readCatalog(env);return response({products:data.products})}
   const body=await req.json();if(!validProducts(body.products))return response({error:"Neplatná data katalogu."},400);
   const current=await readCatalog(env);const content=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({products:body.products},null,2)+"\n")));
   const apiPath=`/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${env.CATALOG_PATH||"data/catalog.json"}`;
   const wr=await gh(apiPath,s.githubToken,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:"Update ELVENTO product catalog",content,branch:env.GITHUB_BRANCH||"main",...(current.sha?{sha:current.sha}:{})})});
   const wd=await wr.json();if(!wr.ok)return response({error:wr.status===409||wr.status===422?"GitHub odmítl změnu. Zkontrolujte oprávnění k zápisu a zkuste znovu.":"GitHub API chyba: "+(wd.message||wr.status)},wr.status===401?401:502);
   return response({products:body.products,commit:wd.commit?.sha||null})
  }
  if(path==="/auth/logout"&&req.method==="POST"){const s=await getSession(req,env);if(s)await env.SESSIONS.delete("session:"+s.id);return response({ok:true})}
  return response({error:"Not found"},404)
 }catch(e){return response({error:"Server error",detail:env.DEBUG==="true"?String(e):undefined},500)}
}}