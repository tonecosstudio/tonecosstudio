import assert from "node:assert/strict";
import { test } from "node:test";
import esbuild from "esbuild";
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const entry = new URL("../worker/telegramPublic.ts", import.meta.url).pathname.replace(/^\/([A-Z]:)/i, "$1");
const built = await esbuild.build({entryPoints:[entry], bundle:true, platform:"browser",format:"esm",target:"es2022",write:false});
const {routeTelegramStudioShowcase} = await import("data:text/javascript;base64,"+Buffer.from(built.outputFiles[0].text).toString("base64"));
const id="tg_abcdef0123456789abcdef01",sha="a".repeat(64),base="https://worker.test/api/telegram-studios";
function fixture(){
 const queries=[],keys=[],bindings=[];
 const row={id,name:"Escultura Teste",telegram_studio:"Studio A",telegram_character:"Escultura Teste",variant_name:"Busto",telegram_origin_id:"2370335738",telegram_name_provisional:1,telegram_gallery_order:'[1212]',telegram_revision:4,image_count:1,cover_sha:sha,category:"Anime",category_slug:"anime",franchise:"One Piece",franchise_slug:"one-piece"};
 const sources=[{image_id:"tg:1212",source_sha256:sha,position:0}];
 return {row,sources,queries,keys,bindings,env:{
  DB:{prepare(sql){queries.push(sql);let params=[];return {
   bind(...v){params=v;bindings.push({sql,values:v});return this},
   async first(){if(sql.includes("COUNT(*)"))return {total:1};if(sql.includes("s.source_sha256")&&params[1]===sha)return {source_sha256:sha};if(sql.includes("FROM models m")&&params[0]===id)return row;return null},
   async all(){if(sql.includes("GROUP BY"))return {results:[{studio:"Studio A",total:1}]};if(sql.includes("SELECT m.id"))return {results:[row]};if(sql.includes("FROM model_image_sources"))return {results:sources};return {results:[row]}}
  }}},
  PRIVATE_TELEGRAM:{async get(key){keys.push(key);return {body:new ReadableStream({start(c){c.enqueue(new TextEncoder().encode("RIFFxxxxWEBP"));c.close()}})}}}
 }};
}
const request=(path,method="GET")=>new Request(base+path,{method});
// TELEGRAM_PUBLIC_SHOWCASE_ENABLED=false (kill-switch, decisão do dono de
// 21/12/2026): a superfície pública telegram-studios responde 404 como
// PRIMEIRA instrução do handler — antes de método, bindings, D1 e R2.
// As asserções da superfície aberta que ocupavam este arquivo voltam junto
// da constante, num ato nomeado de reabertura. Os dois testes de
// migration/SQL no fim do arquivo não chamam o handler e seguem intocados.
test("closed showcase answers 404 not_found on every public route shape, without touching D1 or R2",async()=>{
 const {env,queries,keys}=fixture();
 const paths=["?limit=24&offset=0","/studios","/"+id,"/"+id+"/media/"+sha+"/thumb","/"+id+"/media/"+sha+"/display","?identity=unidentified","?identity=identified","?category=anime","?provisional=1","?studio=Studio%20A&q=Chibi&limit=24","?franchise=one-piece&character_id=chr_ace&limit=24","?offset=-1","?limit=999"];
 for(const path of paths){
  const res=await routeTelegramStudioShowcase(request(path),env);
  assert.equal(res.status,404,path);
  assert.deepEqual(await res.json(),{error:"not_found"});
 }
 const post=await routeTelegramStudioShowcase(request("","POST"),env);
 assert.equal(post.status,404);
 assert.deepEqual(await post.json(),{error:"not_found"});
 assert.equal(queries.length,0,"closed gate must never read D1");
 assert.equal(keys.length,0,"closed gate must never read private R2");
});
test("closed showcase answers 404 even without bindings (gate precedes availability and method checks)",async()=>{
 const bare=await routeTelegramStudioShowcase(request("?limit=24"),{});
 assert.equal(bare.status,404);
 assert.deepEqual(await bare.json(),{error:"not_found"});
 const down=await routeTelegramStudioShowcase(request("/studios"),{DB:undefined,PRIVATE_TELEGRAM:undefined});
 assert.equal(down.status,404);
 const post=await routeTelegramStudioShowcase(request("/"+id,"POST"),{});
 assert.equal(post.status,404);
});

test("showcase migration preserves existing visible rows and keeps new drafts private",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("CREATE TABLE models (id TEXT PRIMARY KEY, telegram_group_key TEXT, telegram_review_status TEXT, telegram_rights_status TEXT, telegram_studio TEXT, name TEXT);");
  const put=db.prepare("INSERT INTO models (id,telegram_group_key,telegram_review_status,telegram_rights_status,telegram_studio,name) VALUES (?,?,?,?,?,?)");
  put.run("shown","a","pending","not_reviewed","Studio A","Already visible");
  put.run("shown2","b","reviewing","not_reviewed","Studio B","Another existing");
  put.run("rejected","c","rejected","not_reviewed","Studio A","Rejected");
  put.run("unrelated",null,"pending","not_reviewed","Commercial","Untouched");
  const sql=readFileSync(new URL("../migrations/0025_telegram_showcase_private_visibility.sql",import.meta.url),"utf8");
  db.exec(sql);
  const status=(name)=>db.prepare("SELECT telegram_showcase_visible AS visible FROM models WHERE id=?").get(name)?.visible;
  assert.equal(status("shown"),1);
  assert.equal(status("shown2"),1);
  assert.equal(status("rejected"),0);
  assert.equal(status("unrelated"),0);
  put.run("new-private","d","pending","not_reviewed","VX-Labs","Private draft");
  assert.equal(status("new-private"),0);
  assert.throws(()=>db.prepare("UPDATE models SET telegram_showcase_visible=1 WHERE id='new-private'").run(),/showcase requires editorial review and rights/);
  assert.throws(()=>db.prepare("INSERT INTO models(id,telegram_group_key,telegram_review_status,telegram_rights_status,telegram_studio,name,telegram_showcase_visible) VALUES('bad','e','pending','not_reviewed','VX-Labs','Wrong',1)").run(),/showcase requires editorial review and rights/);
  assert.equal(status("new-private"),0);
  db.prepare("UPDATE models SET telegram_review_status='confirmed',telegram_rights_status='approved' WHERE id='new-private'").run();
  assert.equal(status("new-private"),0,"approval must not automatically publish");
  db.prepare("UPDATE models SET telegram_showcase_visible=1 WHERE id='new-private'").run();
  assert.equal(status("new-private"),1);
  db.prepare("UPDATE models SET telegram_rights_status='not_reviewed' WHERE id='new-private'").run();
  assert.equal(status("new-private"),0,"revoking rights withdraws the public preview");
 }finally{db.close()}
});

test("Telegram showcase alphabetical pagination uses the visibility-scoped D1 index", () => {
 const db = new DatabaseSync(":memory:");
 try {
  db.exec("CREATE TABLE models(id TEXT PRIMARY KEY,name TEXT NOT NULL,telegram_studio TEXT NOT NULL,telegram_group_key TEXT,telegram_showcase_visible INTEGER NOT NULL,telegram_review_status TEXT NOT NULL,telegram_rights_status TEXT NOT NULL)");
  const put = db.prepare("INSERT INTO models VALUES(?,?,?,?,?,?,?)");
  for(const row of [
   ["z","Zeta","Studio A","group-z",1,"pending","not_reviewed"],
   ["aB","Alpha","Studio B","group-a",1,"pending","not_reviewed"],
   ["aA","alpha","Studio A","group-b",1,"pending","not_reviewed"],
   ["hidden","Aardvark","Studio A","group-c",0,"pending","not_reviewed"],
   ["rejected","Aardvark","Studio A","group-d",1,"rejected","not_reviewed"],
   ["no-rights","Aardvark","Studio A","group-e",1,"pending","rejected"],
   ["no-group","Aardvark","Studio A",null,1,"pending","not_reviewed"],
  ]) put.run(...row);
  const migration = readFileSync(new URL("../migrations/0028_telegram_showcase_listing_index.sql",import.meta.url),"utf8");
  db.exec(migration);
  const query = "SELECT m.id FROM models m WHERE m.telegram_group_key IS NOT NULL AND m.telegram_showcase_visible=1 AND m.telegram_review_status<>'rejected' AND m.telegram_rights_status<>'rejected' ORDER BY m.name COLLATE NOCASE,m.telegram_studio COLLATE NOCASE,m.id LIMIT ? OFFSET ?";
  const plan = db.prepare("EXPLAIN QUERY PLAN " + query).all(24,0).map(row=>row.detail).join("\n");
  assert.match(plan,/USING INDEX idx_models_telegram_showcase_name/);
  assert.doesNotMatch(plan,/USE TEMP B-TREE/);
  assert.deepEqual(db.prepare(query).all(24,0).map(x=>x.id),["aA","aB","z"]);
  assert.deepEqual(db.prepare(query).all(2,1).map(x=>x.id),["aB","z"]);
 } finally { db.close(); }
});

test("franchise and exact character filters preserve canonical identity",async()=>{
 const {env,queries,bindings}=fixture();
 const response=await routeTelegramStudioShowcase(request("?franchise=one-piece&character_id=chr_ace&limit=24"),env);
 assert.equal(response.status,200);
 const count=queries.find(sql=>sql.startsWith("SELECT COUNT(*) AS total"));
 assert.ok(count.includes('f.slug=?'));
 assert.ok(count.includes('mc.character_id=?'));
  assert.ok(count.includes("mc.review_state='confirmed'"));
 assert.doesNotMatch(count,/m.telegram_character LIKE/);
 const page=queries.find(sql=>sql.includes("WITH page AS MATERIALIZED"));
 assert.deepEqual(bindings.find(x=>x.sql===page).values,["one-piece","chr_ace",24,0]);
 for(const invalid of ["?character_id=chr_ace","?character_id=chr_ace&franchise=-one-piece","?character_id=%20chr_ace&franchise=one-piece","?character_id=chr_ace&character_id=chr_ace&franchise=one-piece"]){
   assert.equal((await routeTelegramStudioShowcase(request(invalid),env)).status,400,invalid);
 }
});
