/* Draft Watch is independent of the live Worker and app.js. */
(function(){
 "use strict";
 const data=window.SB_DRAFT_BOARD;
 const by=id=>document.getElementById(id);
 const root=by("draft"); if(!root)return;
 if(!data||!Array.isArray(data.prospects)||!Array.isArray(data.needs)){by("draft-context").textContent="The draft data file did not load. Refresh or check deployment.";return;}
 const ESC={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>ESC[c]);
 function safeURL(s){try{const u=new URL(s);return u.protocol==="https:"?u.href:"";}catch{return "";}}
 const link=(name,url)=>{const href=safeURL(url);return href?'<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+esc(name)+' ↗</a>':"";};
 const sourceLinks=ids=>ids.map(id=>{const s=data.sources[id];return s?link(s.label,s.url):"";}).join("");
 const STORE="sb-scout-draft-watch-v1";
 const needsBy=new Map(data.needs.map(n=>[n.id,n]));
 const prospectsBy=new Map(data.prospects.map(p=>[p.id,p]));
 let saved={};
 try{const read=JSON.parse(localStorage.getItem(STORE)||"{}");if(read&&typeof read==="object"&&!Array.isArray(read)){for(const [id,s] of Object.entries(read)){if(s&&typeof s==="object")saved[id]={shortlisted:s.shortlisted===true,notes:typeof s.notes==="string"?s.notes.slice(0,8000):""};}}}catch{}
 function persist(){try{localStorage.setItem(STORE,JSON.stringify(saved));return true;}catch{by("draft-status").textContent="Device storage unavailable. Export your shortlist before closing this page.";return false;}}
 const isSaved=id=>saved[id]?.shortlisted===true;
 const noteChange=id=>document.dispatchEvent(new CustomEvent("sb-draft-notes",{detail:{id}}));
 window.SB_DRAFT_NOTES={
   get:id=>({shortlisted:saved[id]?.shortlisted===true,notes:saved[id]?.notes||""}),
   all:()=>Object.fromEntries(Object.entries(saved).map(([id,v])=>[id,{...v}])),
   set:(id,note)=>{
     const state=saved[id]||(saved[id]={shortlisted:false,notes:""});
     state.notes=String(note).slice(0,8000);
     const ok=persist();
     if(prospectsBy.has(id)){
       const t=[...root.querySelectorAll("[data-draft-note]")].find(e=>e.dataset.draftNote===id);
       if(t){t.value=state.notes;t.closest(".draft-notes").querySelector("summary").textContent="My film / scouting notes"+(state.notes&&ok?" · saved":"");}
     }
     noteChange(id);return ok;
   }
 };
 function matchWindow(p,w){
  if(w==="all")return true;
  const nums=(p.window.match(/\d+/g)||[]).map(Number);
  if(!nums.length)return false;
  const min=nums[0],max=nums.at(-1);
  if(w==="early")return min<=1&&max>=1;
  if(w==="middle")return min<=3&&max>=2;
  return max>=4;
 }
 function countSummary(){
  const shown=data.prospects.filter(p=>p.position===by("draft-position").value||by("draft-position").value==="all");
  const q=by("draft-search").value.trim().toLowerCase(), w=by("draft-window").value, only=by("draft-only-saved").checked;
  return shown.filter(p=>(!q||(p.name+" "+p.school+" "+p.position).toLowerCase().includes(q))&&matchWindow(p,w)&&(!only||isSaved(p.id)));
 }
 function renderProspects(){
  const list=countSummary();
  const count=data.prospects.filter(p=>isSaved(p.id)).length;
  by("draft-count").textContent=list.length+" of "+data.prospects.length+" prospects shown · "+count+" shortlisted";
  by("draft-export").disabled=count===0;
  by("draft-prospects").innerHTML=list.length?list.map(p=>{
   const n=needsBy.get(p.position);
   return '<article class="card draft-prospect" data-draft-card="'+esc(p.id)+'"><div class="row"><span class="draft-priority-badge '+esc((n?.priority||"").toLowerCase())+'">'+esc(n?.title||p.position)+'</span><span class="status-pill">'+esc(p.window)+'</span></div>'
    +'<h4>'+esc(p.name)+'</h4><p class="sub">'+esc(p.school)+' · '+esc(p.position)+'</p><p class="draft-entry">'+esc(p.entry)+'</p>'
    +'<p><strong>Scouting evidence:</strong> '+esc(p.evidence)+'</p>'+(p.stat?'<p class="draft-stat">'+esc(p.stat)+'</p>':"")
    +'<p class="draft-fit"><strong>Potential Lions fit:</strong> '+esc(p.fit)+'</p><p><strong>What to verify:</strong> '+esc(p.check)+'</p>'
    +'<div class="draft-source-list">'+p.sources.map(s=>link(s[0],s[1])).join("")+'</div>'
    +'<div class="draft-action row"><button type="button" data-draft-save="'+esc(p.id)+'" aria-pressed="'+isSaved(p.id)+'">'+(isSaved(p.id)?"★ Shortlisted":"☆ Shortlist")+'</button></div>'
    +'<details class="draft-notes"><summary>My film / scouting notes'+(saved[p.id]?.notes?" · saved":"")+'</summary><label for="dw-note-'+esc(p.id)+'">Notes</label><textarea rows="3" maxlength="8000" data-draft-note="'+esc(p.id)+'" id="dw-note-'+esc(p.id)+'" placeholder="Film watched, source/date, measurements, role fit…">'+esc(saved[p.id]?.notes||"")+'</textarea><p class="draft-note-status" aria-live="polite"></p></details></article>';
  }).join(""):'<div class="empty">No prospects match these filters. Change the position, round or search.</div>';
 }
 function jump(){by("draft-prospect-heading").scrollIntoView({behavior:"smooth",block:"start"});}
 by("draft-reviewed").textContent="Reviewed "+data.reviewed;
 by("draft-context").textContent=data.context+" This board is a dated editorial snapshot, not a live draft ranking.";
 by("draft-priorities").innerHTML=["High","Medium","Monitor"].map((p,i)=>'<div class="draft-priority"><b>'+data.needs.filter(n=>n.priority===p).length+'</b><span>'+esc(["High-priority needs","Secondary needs","Depth to monitor"][i])+'</span></div>').join("");
 by("draft-needs").innerHTML=data.needs.map(n=>'<article class="draft-need"><div class="row"><h4>'+esc(n.title)+'</h4><span class="draft-priority-badge '+esc(n.priority.toLowerCase())+'">'+esc(n.priority)+'</span></div><p>'+esc(n.why)+'</p><details><summary>Role, draft precedent and what could change</summary><p><strong>Role:</strong> '+esc(n.role)+'</p><p><strong>Historical signal:</strong> '+esc(n.history)+'</p><p><strong>Revisit after:</strong> '+esc(n.trigger)+'</p><div class="draft-source-list">'+sourceLinks(n.sources)+'</div></details><button type="button" data-draft-filter="'+esc(n.id)+'">View '+data.prospects.filter(p=>p.position===n.id).length+' prospect'+(data.prospects.filter(p=>p.position===n.id).length===1?"":"s")+'</button></article>').join("");
 by("draft-habits").innerHTML=data.habits.map(h=>'<div class="draft-habit"><h4>'+esc(h.title)+'</h4><p>'+esc(h.text)+'</p><p class="sub">'+esc(h.examples)+'</p><div class="draft-source-list">'+sourceLinks(h.sources)+'</div></div>').join("");
 by("draft-sources").innerHTML=Object.values(data.sources).map(s=>link(s.label,s.url)).join("");
 by("draft-position").innerHTML='<option value="all">All positions</option>'+data.needs.map(n=>'<option value="'+esc(n.id)+'">'+esc(n.title)+'</option>').join("");
 by("draft-jump").addEventListener("click",jump);
 by("draft-needs").addEventListener("click",ev=>{
  const b=ev.target.closest("[data-draft-filter]");if(!b)return;
  by("draft-position").value=b.dataset.draftFilter;by("draft-search").value="";by("draft-window").value="all";by("draft-only-saved").checked=false;
  renderProspects();jump();
 });
 for(const id of ["draft-position","draft-window","draft-only-saved"])by(id).addEventListener("change",renderProspects);
 by("draft-search").addEventListener("input",renderProspects);
 by("draft-prospects").addEventListener("click",ev=>{
  const b=ev.target.closest("[data-draft-save]");if(!b)return;
  const id=b.dataset.draftSave;if(!prospectsBy.has(id))return;
  const state=saved[id]||(saved[id]={shortlisted:false,notes:""});state.shortlisted=!state.shortlisted;
  const ok=persist();by("draft-status").textContent=ok?(state.shortlisted?"Added to your device shortlist.":"Removed from your device shortlist."):"Could not save to this device; export before closing.";
  if(by("draft-only-saved").checked&&!state.shortlisted){renderProspects();return;}
  b.setAttribute("aria-pressed",String(state.shortlisted));b.textContent=state.shortlisted?"★ Shortlisted":"☆ Shortlist";
  const count=data.prospects.filter(p=>isSaved(p.id)).length;
  by("draft-count").textContent=countSummary().length+" of "+data.prospects.length+" prospects shown · "+count+" shortlisted";
  by("draft-export").disabled=count===0;
 });
 by("draft-prospects").addEventListener("input",ev=>{
  const t=ev.target.closest("[data-draft-note]");if(!t||!prospectsBy.has(t.dataset.draftNote))return;
  const s=saved[t.dataset.draftNote]||(saved[t.dataset.draftNote]={shortlisted:false,notes:""});s.notes=t.value.slice(0,8000);
  const status=t.closest(".draft-notes").querySelector(".draft-note-status");
  const ok=persist();status.textContent=ok?"Notes saved on this device.":"Could not save notes; export before closing.";
  t.closest(".draft-notes").querySelector("summary").textContent="My film / scouting notes"+(s.notes&&ok?" · saved":"");
  noteChange(t.dataset.draftNote);
 });
 by("draft-export").addEventListener("click",()=>{
  const shortlist=data.prospects.filter(p=>isSaved(p.id));if(!shortlist.length)return;
  const text=["Silver and Blues — "+data.year+" Draft Watch","Editorial board reviewed "+data.reviewed,"Exported "+new Date().toLocaleString(),"Verify availability, eligibility, film and sources before publishing.","",...shortlist.flatMap(p=>[p.name+" | "+p.school+" | "+p.position+" | "+p.window,p.entry,"Fit: "+p.fit,"To verify: "+p.check,"My notes: "+(saved[p.id]?.notes||"None"),"Sources: "+p.sources.map(s=>s.join(" — ")).join("\n"),""])].join("\n");
  const blob=new Blob([text],{type:"text/plain;charset=utf-8"}),a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download="silverandblues-2027-draft-shortlist.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 });
 renderProspects();
})();

