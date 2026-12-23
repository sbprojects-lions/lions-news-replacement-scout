/* Ultimate Big Board's published research CSV; source and snapshot are preserved. */
(function (root) {
  "use strict";
  const ENDPOINT="https://lions-draft-board.mattdahm05.workers.dev/api/consensus";
  const SOURCE="https://ultimatebigboard.com";
  const BOARDKEY="sb-scout-consensus-2027-v1", METAKEY="sb-scout-notebook-2027-v1";
  const neat=x=>String(x??"").trim().slice(0,150);
  const norm=x=>neat(x).normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g,"");
  const pos=x=>({DL:"DT",DI:"DT",ED:"EDGE",DE:"EDGE",DB:"S",OL:"OL",T:"OT",G:"IOL",C:"IOL"}[neat(x).toUpperCase()]||neat(x).toUpperCase());
  // CSV parser handles quoted commas, escaped quotes, CRLF and line breaks.
  function parseCSV(text){
    if(typeof text!=="string"||text.length>1500000)throw Error("Invalid or oversized CSV");
    const rows=[];let row=[],cell="",quoted=false;
    text=text.replace(/^\uFEFF/,"");
    for(let i=0;i<text.length;i++){const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;continue;}
      if(c==='"'&&cell===""){quoted=true;continue;}
      if(c===","){row.push(cell);cell="";continue;}
      if(c==="\r"||c==="\n"){if(c==="\r"&&text[i+1]==="\n")i++;row.push(cell);if(row.some(x=>x!==""))rows.push(row);row=[];cell="";continue;}
      cell+=c;
    }
    if(quoted)throw Error("Incomplete CSV");
    row.push(cell);if(row.some(x=>x!==""))rows.push(row);return rows;
  }
  function profile(value){try{const u=new URL(value);return u.origin===SOURCE&&u.pathname.startsWith("/nfl/2027/players/")?u.href:"";}catch{return "";}}
  function parseBoard(text){
    const raw=parseCSV(text),header=raw.shift()||[],idx=Object.fromEntries(header.map((h,i)=>[h.trim().toLowerCase(),i]));
    for(const required of ["rank","player","position","school","draftyear","league","snapshot","snapshotgeneratedat","capturedat","profileurl","calculationversion","eligiblemocks"]){if(idx[required]===undefined)throw Error("This is not the Ultimate Big Board ranking CSV");}
    const rows=[],seen=new Set(),ranks=new Set();let meta;
    for(const a of raw){
      const get=k=>neat(a[idx[k]]), rank=Number(get("rank")), url=profile(get("profileurl"));
      if(get("draftyear")!=="2027"||get("league").toUpperCase()!=="NFL"||!Number.isSafeInteger(rank)||rank<1||!get("player")||!get("position")||!get("school")||!url)throw Error("Invalid ranking row");
      if(seen.has(url)||ranks.has(rank))throw Error("Duplicate prospect or rank"); seen.add(url);ranks.add(rank);
      const m={snapshot:get("snapshot"),generated:get("snapshotgeneratedat"),captured:get("capturedat"),version:get("calculationversion"),mocks:Number(get("eligiblemocks"))};
      if(!m.snapshot||!Number.isFinite(Date.parse(m.generated))||!Number.isFinite(Date.parse(m.captured))||!m.version||!Number.isInteger(m.mocks)||m.mocks<1)throw Error("Invalid source snapshot");
      if(meta&&JSON.stringify(meta)!==JSON.stringify(m))throw Error("Mixed source snapshots");meta=m;
      rows.push({rank,name:get("player"),school:get("school"),position:pos(get("position")),sourcePosition:get("position"),url});
    }
    if(!rows.length||rows.length>2000)throw Error("No valid current prospects");
    return {meta,rows:rows.sort((a,b)=>a.rank-b.rank),loadedAt:new Date().toISOString()};
  }
  if(typeof module!=="undefined"&&module.exports){module.exports={parseCSV,parseBoard,norm,pos};return;}
  const data=root.SB_DRAFT_BOARD,notes=root.SB_DRAFT_NOTES,by=id=>document.getElementById(id);
  if(!by("consensus-heading")||!data||!notes)return;
  const escape=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function read(k,fallback){try{const x=JSON.parse(localStorage.getItem(k)||"null");return x??fallback;}catch{return fallback;}}
  function write(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{return false;}}
  const curated=data.prospects.map(p=>({id:p.id,name:p.name,school:p.school,position:p.position,curated:true}));
  const exact=new Map(curated.map(p=>[norm(p.name)+"|"+norm(p.school),p]));
  let known=read(METAKEY,{});if(!known||typeof known!=="object"||Array.isArray(known))known={}; 
  let board=read(BOARDKEY,null);if(!board||!Array.isArray(board.rows)||!board.meta)board=null;
  let loading=false,attempted=0,visibleLimit=40,selected="";
  const positionNames=new Map(data.needs.map(n=>[n.id,n.title]));
  function identify(p){
    const cur=exact.get(norm(p.name)+"|"+norm(p.school));if(cur)return cur.id;
    const existing=Object.values(known).find(x=>x&&norm(x.name)===norm(p.name)&&norm(x.school)===norm(p.school));
    if(existing)return existing.id;
    return p.url?"ubb-2027:"+p.url.split("/").filter(Boolean).at(-1):"local-2027:"+norm(p.name)+":"+norm(p.school);
  }
  function entries(){
    const map=new Map(curated.map(x=>[x.id,x]));
    for(const x of Object.values(known)){if(x&&typeof x.id==="string"&&x.name)map.set(x.id,{...map.get(x.id),...x});}
    for(const r of board?.rows||[]){const id=identify(r);map.set(id,{...map.get(id),...r,id,curated:curated.some(p=>p.id===id)});}
    return map;
  }
  function displayDate(value){try{return new Date(value).toLocaleString();}catch{return value;}}
  function status(message){by("consensus-status").textContent=message;}
  function describe(prefix){if(!board)return prefix;const m=board.meta;return prefix+" · "+board.rows.length+" prospects · Snapshot "+m.snapshot+" · Source calculated "+displayDate(m.generated)+" · "+m.mocks+" eligible mocks · CSV captured "+displayDate(m.captured);}
  function hasNote(id){return Boolean(notes.get(id).notes.trim());}
  function showBoard(){
    const previous=by("consensus-position").value||"all";
    const positions=[...new Set((board?.rows||[]).map(r=>r.position))].sort();
    by("consensus-position").innerHTML='<option value="all">All positions</option>'+positions.map(p=>'<option>'+escape(p)+'</option>').join("");
    by("consensus-position").value=positions.includes(previous)?previous:"all";
    const q=norm(by("consensus-search").value), p=by("consensus-position").value, needs=by("consensus-needs").checked, noted=by("consensus-noted").checked;
    const matches=(board?.rows||[]).filter(r=>(!q||norm(r.name+" "+r.school).includes(q))&&(p==="all"||r.position===p)&&(!needs||positionNames.has(r.position))&&(!noted||hasNote(identify(r))));
    by("consensus-count").textContent=board?matches.length+" of "+board.rows.length+" ranked prospects · showing "+Math.min(visibleLimit,matches.length):"";
    by("consensus-list").innerHTML=matches.length?matches.slice(0,visibleLimit).map(r=>{
      const id=identify(r),fit=positionNames.get(r.position);
      return '<article class="consensus-row"><span class="consensus-rank">#'+escape(r.rank)+'</span><div><strong>'+escape(r.name)+'</strong><p class="sub">'+escape(r.sourcePosition+" · "+r.school+(fit?" · Detroit need: "+fit:""))+'</p><a href="'+escape(profile(r.url))+'" target="_blank" rel="noopener noreferrer">Source profile ↗</a></div><button type="button" data-notebook-open="'+escape(id)+'">'+(hasNote(id)?"View notes":"Add notes")+'</button></article>';
    }).join(""):'<div class="empty">'+(board?"No prospects match these filters.":"No consensus rankings loaded yet. Refresh or import the source CSV.")+'</div>';
    by("consensus-more").hidden=visibleLimit>=matches.length;
  }
  function renderNotebook(){
    const all=[...entries().values()].sort((a,b)=>a.name.localeCompare(b.name));
    by("notebook-player").innerHTML='<option value="">Choose a prospect…</option>'+all.map(p=>'<option value="'+escape(p.id)+'">'+escape(p.name+" · "+p.school+(hasNote(p.id)?" · notes saved":""))+'</option>').join("");
    by("notebook-player").value=selected;
    const saved=all.filter(p=>hasNote(p.id));
    by("notebook-saved").innerHTML=saved.length?'<p class="sub">'+saved.length+' prospect'+(saved.length===1?"":"s")+' with saved notes</p>'+saved.map(p=>'<button type="button" data-notebook-open="'+escape(p.id)+'">'+escape(p.name+" · "+p.school+" — "+notes.get(p.id).notes.replace(/\s+/g," ").slice(0,90))+'</button>').join(""):'<p class="sub">No notes yet. Select any prospect to start.</p>';
    by("notebook-export").disabled=!saved.length;
  }
  function select(id,jump=false){
    const p=entries().get(id);selected=p?id:"";
    if(p&&!p.curated){const old=known[p.id];known[p.id]={id:p.id,name:p.name,school:p.school,position:p.position,url:p.url||old?.url||""};write(METAKEY,known);}
    renderNotebook();const field=by("notebook-note");field.disabled=!p;field.value=p?notes.get(id).notes:"";
    by("notebook-status").textContent=p&&hasNote(id)?"Saved notes for "+p.name+".":"";
    if(jump&&p){by("notebook-heading").scrollIntoView({behavior:"smooth",block:"start"});field.focus({preventScroll:true});}
  }
  function applyBoard(next,label){
    // Preserve any noted metadata even if a prospect later drops off the source.
    for(const p of entries().values()){if(!p.curated&&hasNote(p.id))known[p.id]={id:p.id,name:p.name,school:p.school,position:p.position,url:p.url||""};}
    const metaSaved=write(METAKEY,known);board=next;const cached=write(BOARDKEY,board);visibleLimit=40;
    status(describe(label)+(cached&&metaSaved?"":" · Device storage unavailable; reload may lose this snapshot."));
    showBoard();renderNotebook();
  }
  async function refresh(){
    if(loading)return;loading=true;attempted=Date.now();by("consensus-refresh").disabled=true;status(describe("Checking published source…"));
    const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),15000);
    try{const r=await fetch(ENDPOINT,{signal:ctl.signal,cache:"no-store",credentials:"omit"});if(!r.ok)throw Error("HTTP "+r.status);if(!(r.headers.get("content-type")||"").includes("text/csv"))throw Error("Unexpected response");const parsed=parseBoard(await r.text());applyBoard(parsed,"Latest available source snapshot");}
    catch(e){status(describe(board?"Live refresh unavailable — showing last saved snapshot":"Live retrieval unavailable. Use the source CSV import below.")+" · "+(e.message||"Network error"));}
    finally{clearTimeout(timeout);loading=false;by("consensus-refresh").disabled=false;}
  }
  by("consensus-refresh").addEventListener("click",refresh);
  document.querySelector('nav [data-tab="draft"]')?.addEventListener("click",()=>{if(Date.now()-attempted>30*60*1000)refresh();});
  for(const id of ["consensus-search","consensus-position","consensus-needs","consensus-noted"])by(id).addEventListener(id==="consensus-search"?"input":"change",()=>{visibleLimit=40;showBoard();});
  by("consensus-more").addEventListener("click",()=>{visibleLimit+=40;showBoard();});
  by("consensus-import").addEventListener("change",async ev=>{const file=ev.target.files?.[0];if(!file)return;try{if(file.size>1500000)throw Error("File too large");applyBoard(parseBoard(await file.text()),"Imported source snapshot (local only)");}catch(e){status(describe("Import rejected: "+e.message));}finally{ev.target.value="";}});
  by("notebook-player").addEventListener("change",ev=>select(ev.target.value));
  for(const id of ["consensus-list","notebook-saved"])by(id).addEventListener("click",ev=>{const b=ev.target.closest("[data-notebook-open]");if(b)select(b.dataset.notebookOpen,true);});
  by("notebook-note").addEventListener("input",ev=>{if(!selected)return;const p=entries().get(selected);if(!p)return;let metaOK=true;if(!p.curated){known[p.id]={id:p.id,name:p.name,school:p.school,position:p.position,url:p.url||""};metaOK=write(METAKEY,known);}const ok=notes.set(selected,ev.target.value);by("notebook-status").textContent=ok&&metaOK?"Saved on this device.":"Unable to save locally — export notes before closing.";});
  document.addEventListener("sb-draft-notes",ev=>{showBoard();renderNotebook();if(ev.detail?.id===selected&&document.activeElement!==by("notebook-note"))by("notebook-note").value=notes.get(selected).notes;});
  by("notebook-add").addEventListener("submit",ev=>{ev.preventDefault();const p={name:neat(by("notebook-name").value),school:neat(by("notebook-school").value),position:pos(by("notebook-pos").value)};if(!p.name||!p.school||!p.position)return;const existing=[...entries().values()].find(x=>norm(x.name)===norm(p.name)&&norm(x.school)===norm(p.school));if(existing){select(existing.id,true);return;}p.id=identify(p);known[p.id]=p;const ok=write(METAKEY,known);ev.target.reset();select(p.id,true);if(!ok)by("notebook-status").textContent="Device storage unavailable; export your notes."});
  by("notebook-export").addEventListener("click",()=>{const items=[...entries().values()].filter(p=>hasNote(p.id)).sort((a,b)=>a.name.localeCompare(b.name));if(!items.length)return;const text=["Silver & Blues — 2027 prospect notebook","Exported "+new Date().toISOString(),"Notes are private editorial research; verify before publishing.","",...items.flatMap(p=>[p.name+" | "+p.school+" | "+p.position,p.url?"Source profile: "+p.url:"",notes.get(p.id).notes,""])].join("\n");const a=document.createElement("a"),u=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));a.href=u;a.download="silverandblues-2027-prospect-notes.txt";a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);});
  if(board)status(describe("Last saved snapshot (local)"));
  showBoard();renderNotebook();
})(typeof window!=="undefined"?window:globalThis);
