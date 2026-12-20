"use strict";
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const KEYS={api:"sb-scout-api",news:"sb-scout-news",injuries:"sb-scout-injuries",candidates:"sb-scout-candidates",reports:"sb-scout-reports"};
function get(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function put(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{alert("Could not save on this device. Check available storage and export any existing reports.");return false;}}
function e(s=""){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function url(s){try{const x=new URL(s);return x.protocol==="https:"?x.href:null;}catch{return null;}}
const search=q=>"https://www.google.com/search?q="+encodeURIComponent(q);
const POS=["QB","RB","FB","WR","TE","OT","IOL","EDGE","DL","LB","CB","S","K","P","LS","OL","Other"];
const TRAITS={QB:"accuracy, pocket movement, timing",RB:"ball security, pass protection, vision",FB:"lead blocking, special teams",WR:"route running, blocking, separation",TE:"in-line blocking, receiving, special teams",OT:"pass protection, run blocking, anchor",IOL:"anchor, run blocking, communication",OL:"pass protection, run blocking, versatility",EDGE:"run defense, contain, pass rush",DL:"run defense, gap discipline, pressure",LB:"coverage, tackling, run defense",CB:"coverage, run defense, tackling",S:"coverage, tackling, versatility",K:"accuracy, range",P:"hang time, placement",LS:"snap accuracy, consistency"};
// Research leads from previously discussed names: NOT claims of availability, trait competence, or recent status.
const SEED=[["Kelvin Beachum","OT"],["Chris Hubbard","OT"],["Jerome Baker","LB"],["Germaine Pratt","LB"],["Bobby Wagner","LB"],["Tyquan Lewis","EDGE"],["Tyrus Wheat","EDGE"]].map(([name,position])=>({name,position,traits:"",availability:"Unverified",evidence:"Previously researched name; no current status or performance verified.",source:"",checked:""}));
const DEFAULT_API="https://lions-scout-api.mattdahm05.workers.dev";

let api=get(KEYS.api,"")||DEFAULT_API,news=get(KEYS.news,null),injuries=get(KEYS.injuries,null),candidates=get(KEYS.candidates,SEED),reports=get(KEYS.reports,[]),activeFilter="all",lastNeed=null;
if(!Array.isArray(candidates))candidates=SEED;if(!Array.isArray(reports))reports=[];
const checkLabels=["Current team and transaction status verified","Role / alignment and scheme fit confirmed","Recent snaps and performance reviewed","Injury history and current health reviewed","Special teams / roster rules considered","At least two dated sources checked"];
const positions=p=>POS.map(v=>'<option value="'+e(v)+'"'+(v===p?' selected':'')+'>'+e(v)+'</option>').join("");
$$(".positions").forEach(el=>el.innerHTML=positions("OT"));
$("#api").value=api;
$("#reset-api").textContent="Restore default connection";
$("#setup > .sub").textContent="Live data connects automatically. Use this optional setup page only to change or troubleshoot the connection.";
function switchTab(name){$$(".tab").forEach(el=>el.hidden=el.id!==name);$$("nav [data-tab]").forEach(b=>{b.classList.toggle("selected",b.dataset.tab===name);b.setAttribute("aria-current",b.dataset.tab===name?"page":"false");});}
$$("nav [data-tab]").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
function dateText(s){const d=new Date(s);return s&&Number.isFinite(d.valueOf())?d.toLocaleString():"Date unavailable";}
function story(x){const link=url(x.link);if(!link)return "";return '<article class="card"><div class="meta">'+e(x.source||"Source")+" · "+e(dateText(x.pubDate))+'</div><h3><a class="story" href="'+e(link)+'" target="_blank" rel="noopener">'+e(x.title)+' ↗</a></h3></article>';}
const SHARP_URL="https://www.sharpfootballanalysis.com/analysis/nfl-free-agents-best-available-players/amp/";
const OFFICIAL_TX="https://www.detroitlions.com/team/transactions/";
const nameKey=s=>String(s||"").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g,"");
let tx=get("sb-scout-moves",null),agents=get("sb-scout-freeagents",null),statData=null,statAttempt=0;
let txState="",agentState="",statsState="",injuryState="",newsState="";
function latestInjuryNews(){
 const items=Array.isArray(news?.injuryItems)?news.injuryItems:(news?.items||[]).filter(x=>x.categories?.some(c=>c==="injury"||c==="injury-update"));
 return items.slice().sort((a,b)=>Date.parse(b.pubDate)-Date.parse(a.pubDate));
}
function matchingInjuryNews(player){
 const key=nameKey(player);if(key.length<5)return [];
 return latestInjuryNews().filter(x=>nameKey(x.title).includes(key)).slice(0,3);
}
function moveCard(x){return '<article class="card"><div class="meta">Official Detroit Lions · '+e(x.date)+(x.year?' / '+e(x.year):'')+'</div><p>'+e(x.description)+'</p><a href="'+OFFICIAL_TX+'" target="_blank" rel="noopener">Official transaction log ↗</a></article>';}
function renderMoves(){
 const items=Array.isArray(tx?.items)?tx.items:[],query=$("#move-filter").value.toLowerCase().trim();
 $("#move-status").textContent=(txState?txState+" · ":"")+(tx?"Retrieved "+dateText(tx.fetchedAt)+" · "+items.length+" listed moves":"Loading official transactions…");
 $("#move-list").innerHTML=items.filter(x=>!query||x.description.toLowerCase().includes(query)||x.date.includes(query)).map(moveCard).join("")||'<div class="empty">No matching official moves. Open the official source.</div>';
 $("#injury-moves").innerHTML=items.filter(x=>x.injuryRelated).slice(0,8).map(moveCard).join("")||'<div class="empty">No injury-related transactions loaded.</div>';
}
// RFC 4180-style CSV, including quoted commas and embedded newlines.
function csvRows(text){
 const rows=[];let row=[],cell="",quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(!quoted&&(c===","||c==="\n"||c==="\r")){row.push(cell);cell="";if(c!==","){if(c==="\r"&&text[i+1]==="\n")i++;if(row.some(Boolean))rows.push(row);row=[];}}else cell+=c;}
 if(cell||row.length){row.push(cell);rows.push(row);}return rows;
}
const STAT_FIELDS=["games","attempts","completions","passing_yards","passing_tds","passing_interceptions","carries","rushing_yards","rushing_tds","targets","receptions","receiving_yards","receiving_tds","def_tackles_solo","def_tackle_assists","def_tackles_for_loss","def_sacks","def_qb_hits","def_interceptions","def_pass_defended","def_fumbles_forced","fg_made","fg_att","pt_att","pt_net_yards"];
function parseStats(csv,season){
 const [h,...rows]=csvRows(csv);if(!h||!["player_id","player_display_name","position","season","season_type","games"].every(k=>h.includes(k)))throw Error("Unrecognized statistics columns");
 const ix=Object.fromEntries(h.map((k,i)=>[k,i])), players=[];
 for(const r of rows){
  if(r.length!==h.length||Number(r[ix.season])!==season||r[ix.season_type]!=="REG"||!r[ix.player_id]||!r[ix.player_display_name])continue;
  const values={};for(const field of STAT_FIELDS){const v=r[ix[field]];if(v!=null&&v.trim()!==""&&Number.isFinite(Number(v)))values[field]=Number(v);}
  players.push({id:r[ix.player_id],name:r[ix.player_display_name],position:r[ix.position],season,team:r[ix.recent_team]||"",values});
 }
 if(!players.length)throw Error("No regular season stats");return players;
}
async function loadStats(){
 const now=new Date(),season=now.getUTCFullYear()-(now.getUTCMonth()<7?1:0),years=[season,season-1];
 const results=await Promise.allSettled(years.map(async y=>{
  const r=await fetch(api+"/api/stats/"+y,{signal:AbortSignal.timeout?AbortSignal.timeout(25000):undefined});
  if(!r.ok)throw Error("Stats unavailable");const csv=await r.text();if(csv.length>3000000)throw Error("Stats too large");
  return parseStats(csv,y);
 }));
 const players=results.flatMap(r=>r.status==="fulfilled"?r.value:[]);if(!players.length)throw Error("Stats unavailable");
 return {players,season,failedSeasons:years.filter((_,i)=>results[i].status==="rejected"),fetchedAt:now.toISOString()};
}
let statIndex=new Map();
function setStats(data){statData=data;statIndex=new Map();for(const p of data.players){const k=nameKey(p.name),arr=statIndex.get(k)||[];arr.push(p);statIndex.set(k,arr);}}
function statsFor(c){
 const key=nameKey(c.name), rows=statIndex.get(key)||[];
 if(new Set(rows.map(p=>p.id)).size!==1)return [];
 return rows.filter(p=>{const pos=normPos(p.position);return positionMatches(pos,c.position)||(["DL","EDGE","LB","CB","S"].includes(c.position)&&["DL","EDGE","LB","CB","S"].includes(pos));}).sort((a,b)=>b.season-a.season).slice(0,2);
}
const METRICS={
 QB:[["games","Games"],["completions","Completions"],["attempts","Attempts"],["passing_yards","Pass yards"],["passing_tds","Pass TD"],["passing_interceptions","INT"]],
 RB:[["games","Games"],["carries","Carries"],["rushing_yards","Rush yards"],["rushing_tds","Rush TD"],["receptions","Rec"],["receiving_yards","Rec yards"]],
 WR:[["games","Games"],["targets","Targets"],["receptions","Rec"],["receiving_yards","Rec yards"],["receiving_tds","Rec TD"]],
 DEF:[["games","Games"],["def_tackles_solo","Solo tackles"],["def_tackle_assists","Tackle assists"],["def_tackles_for_loss","TFL"],["def_sacks","Sacks"],["def_qb_hits","QB hits"],["def_interceptions","INT"],["def_pass_defended","Pass defended"],["def_fumbles_forced","Forced fumbles"]],
 OL:[["games","Games in dataset"]],
 K:[["games","Games"],["fg_made","FG made"],["fg_att","FG attempts"]],P:[["games","Games"],["pt_att","Punts"],["pt_net_yards","Net punt yards"]]
};
function pfrSearch(name){return search("site:pro-football-reference.com/players/ "+name+" NFL player stats");}
function statsCard(c){
 const rows=statsFor(c), metrics=METRICS[c.position]||(["CB","S","DL","EDGE","LB"].includes(c.position)?METRICS.DEF:["TE"].includes(c.position)?METRICS.WR:["FB"].includes(c.position)?METRICS.RB:METRICS.OL);
 const manual=url(c.pfrUrl)&&/^https:\/\/(www\.)?pro-football-reference\.com\/players\//i.test(c.pfrUrl)&&c.pfrStats&&c.pfrChecked;
 const details=rows.map(r=>'<div class="stat-season"><strong>'+e(r.season)+' regular season · Last team in dataset: '+e(r.team||"Unknown")+'</strong><div class="stat-grid">'+metrics.filter(([k])=>r.values[k]!=null).map(([k,label])=>'<span><b>'+e(r.values[k])+'</b> '+e(label)+'</span>').join("")+'</div></div>').join("");
 return '<div class="stat-block">'+(details||'<p class="sub">No uniquely matched recent season stats loaded. Absence is not zero.</p>')+(rows.length?'<p class="meta">nflverse · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · retrieved '+e(dateText(statData.fetchedAt))+' · <a href="https://github.com/nflverse/nflverse-data/releases/tag/stats_player" target="_blank" rel="noopener">Data</a></p>':"")+(["OT","IOL","OL"].includes(c.position)?'<p class="sub">Games only; blocking grades and pressures allowed need separate research.</p>':"")+(manual?'<p><strong>Verified PFR notes:</strong> '+e(c.pfrStats)+'</p><p class="sub">Checked '+e(c.pfrChecked)+' · <a href="'+e(c.pfrUrl)+'" target="_blank" rel="noopener">PFR player page ↗</a></p>':"")+'<a href="'+e(pfrSearch(c.name))+'" target="_blank" rel="noopener">Find Pro Football Reference player stats ↗</a></div>';
}
function sharpLeads(){
 return (Array.isArray(agents?.players)?agents.players:[]).map(x=>({name:x.name,position:x.position,traits:"",availability:x.restricted?"Restriction noted — verify":"Listed by Sharp — verify",evidence:x.note||"Public free-agent tracker; confirm current signing eligibility and scheme fit.",source:SHARP_URL,checked:(agents.updated||"Source date unknown")+(agents.season?" ("+agents.season+" list)":""),restricted:x.restricted,sharp:true}));
}
function renderAgents(){
 const pos=$("#agent-position").value||"all",q=$("#agent-search").value.toLowerCase().trim();
 const list=sharpLeads(),visible=list.filter(c=>(pos==="all"||positionMatches(c.position,pos))&&(!q||c.name.toLowerCase().includes(q)));
 $("#agent-status").textContent=(agentState?agentState+" · ":"")+(agents?visible.length+" of "+list.length+" listed players · Sharp last update: "+(agents.updated||"not shown")+" · Retrieved "+dateText(agents.fetchedAt):"Loading Sharp free-agent tracker…");
 $("#stats-status").textContent=statsState||(statData?"Stats loaded; latest two regular seasons when available.":"Statistics loading…");
 $("#agent-list").innerHTML=visible.map(c=>candidateCard({...c,...(candidates.find(x=>nameKey(x.name)===nameKey(c.name)&&x.position===c.position)||{}),availability:c.availability})+"<div class=\"agent-action\"><button data-track=\""+e(c.name)+"\" data-track-pos=\""+e(c.position)+"\">Add to local watchlist / add PFR evidence</button></div>").join("")||'<div class="empty">No matching players loaded. Open Sharp’s tracker.</div>';
}
function saveAgentToWatch(c){
 if(!c)return;
 const form=$("#candidate");$("#candidate-details").open=true;
 const existing=candidates.find(x=>nameKey(x.name)===nameKey(c.name)&&x.position===c.position);
 const item=existing||{...c,availability:"Unverified",checked:""};
 form.reset();
 for(const [k,v] of Object.entries(item)){if(form.elements[k])form.elements[k].value=v;}
 switchTab("scout");form.elements.name.focus();form.scrollIntoView({behavior:"smooth",block:"start"});
}

function renderNews(){
 const items=Array.isArray(news?.items)?news.items:[], shown=items.filter(x=>activeFilter==="all"||(x.categories?.includes(activeFilter)||(activeFilter==="injury"&&x.categories?.includes("injury-update"))));
 $("#count").textContent=shown.length+" stories";
 $("#news-list").innerHTML=(newsState?'<div class="warning">'+e(newsState)+'</div>':"")+(news?.failedFeeds?.length?'<div class="warning">Unavailable feeds: '+e(news.failedFeeds.join(", "))+'</div>':"")+(shown.length?shown.map(story).join(""):'<div class="empty">'+(api?'No headlines in this category. Refresh or open a source below.':'Connect the Cloudflare service in Setup to load live headlines. Direct news and X links work now.')+'</div>');
 for(const [id,cat] of [["#injury-news","injury"],["#transaction-news","transaction"]]){$(id).innerHTML=(cat==="injury"&&(newsState||news?.failedFeeds?.some(c=>c.startsWith("injury")))?'<p class="warning">Injury news feed unavailable or partial; check sources directly.</p>':"")+((cat==="injury"?latestInjuryNews():items.filter(x=>x.categories?.includes(cat))).slice(0,cat==="injury"?20:8).map(story).join("")||'<div class="empty">No loaded coverage yet; consult official sources.</div>');}
}
function normPos(p){let q=String(p).toUpperCase();return ({T:"OT",OG:"IOL",G:"IOL",C:"IOL",OC:"IOL",DE:"EDGE",DT:"DL",NT:"DL",DB:"CB",FS:"S",SS:"S",SAF:"S",OLB:"LB",ILB:"LB",MLB:"LB"})[q]|| (POS.includes(q)?q:"Other");}
const positionMatches=(a,b)=>a===b||(a==="OL"&&["OT","IOL"].includes(b))||(b==="OL"&&["OT","IOL"].includes(a));
function renderInjuries(){
 const a=Array.isArray(injuries?.players)?injuries.players:[];
 $("#injury-status").textContent=(injuryState?injuryState+" · ":"")+(injuries?(injuries.message+" Retrieved "+dateText(injuries.fetchedAt)+"."):"Connect the service for automatic retrieval. Open the official injury report for current game status.");
 $("#injury-list").innerHTML=a.map((x,i)=>'<article class="card"><div class="row"><h4>'+e(x.player)+' · '+e(x.position)+'</h4><span class="status-pill '+(/OUT|QUESTIONABLE|DOUBTFUL/i.test(x.status)?"risk":"")+'">'+e(x.status)+'</span></div><p>'+e(x.injury)+'</p><p class="sub">'+e((x.practice||[]).map(p=>p.day.toUpperCase()+": "+p.value).join(" · "))+'</p><button data-scout="'+i+'">Scout a replacement</button>'+matchingInjuryNews(x.player).map(n=>'<p class="sub">Reported update · '+e(dateText(n.pubDate))+' · <a href="'+e(url(n.link)||"https://www.detroitlions.com/news/")+'" target="_blank" rel="noopener">'+e(n.title)+'</a></p>').join("")+'</article>').join("")||'<div class="empty">No parsed player rows. This does not mean there are no injuries.</div>';
}
$("#injury-list").addEventListener("click",ev=>{const i=ev.target.closest("[data-scout]")?.dataset.scout;if(i==null)return;const r=injuries.players[Number(i)];if(!r)return;const f=$("#need");f.elements.player.value=r.player;f.elements.role.value="";f.elements.position.value=normPos(r.position);f.elements.traits.value=TRAITS[normPos(r.position)]||"";f.elements.notes.value="Official listing: "+r.status+" — "+r.injury+". Confirm week and role.";showMatches({player:r.player,position:normPos(r.position),traits:f.elements.traits.value,role:f.elements.role.value||"",week:injuries.weekLabel||"",notes:f.elements.notes.value});switchTab("scout");f.elements.role.focus();});
$$("[data-filter]").forEach(b=>b.addEventListener("click",()=>{activeFilter=b.dataset.filter;$$("[data-filter]").forEach(el=>el.classList.toggle("selected",el===b));renderNews();}));
async function request(path,base=api){const r=await fetch(base+path,{cache:"no-store",signal:AbortSignal.timeout?AbortSignal.timeout(25000):undefined});if(!r.ok)throw Error("HTTP "+r.status);return r.json();}
let refreshing=false;
async function refresh(){
 if(refreshing||!api)return;
 refreshing=true;$("#refresh").disabled=true;$("#connection").textContent="Checking live sources…";
 try{
  const wantStats=!statData||Date.now()-statAttempt>1800000;
  if(wantStats)statAttempt=Date.now();
  const results=await Promise.allSettled([request("/api/news"),request("/api/injuries"),request("/api/transactions"),request("/api/free-agents"),wantStats?loadStats():Promise.resolve(statData)]);
  const value=i=>results[i].status==="fulfilled"?results[i].value:null;
  let ok=0;
  if(Array.isArray(value(0)?.items)){news=value(0);put(KEYS.news,news);newsState="";ok++;}else newsState="News refresh failed; cached headlines if available.";
  if(value(1)?.verifiedTable&&Array.isArray(value(1).players)){injuries=value(1);put(KEYS.injuries,injuries);injuryState="";ok++;}else injuryState="Official refresh failed; showing last verified report if available.";
  if(Array.isArray(value(2)?.items)){tx=value(2);put("sb-scout-moves",tx);txState="";ok++;}else txState="Official transactions unavailable; cached results if available";
  if(Array.isArray(value(3)?.players)){agents=value(3);put("sb-scout-freeagents",agents);agentState="";ok++;}else agentState="Sharp refresh unavailable; cached results if available";
  if(Array.isArray(value(4)?.players)){if(statData!==value(4))setStats(value(4));statsState=statData.failedSeasons?.length?"Some stats seasons unavailable: "+statData.failedSeasons.join(", "):"";ok++;}else statsState="Stats unavailable; use the PFR links or saved PFR notes.";
  $("#connection").textContent=ok===5?"Sources retrieved · "+dateText(new Date().toISOString()):ok?"Partial update · check source status":"Refresh incomplete · showing cached data if available";
  renderNews();renderInjuries();renderMoves();renderAgents();renderCandidates();if(lastNeed)renderMatchCards(lastNeed);
 }finally{ $("#refresh").disabled=false;refreshing=false; }
}
$("#refresh").addEventListener("click",refresh);
$("#setup-form").addEventListener("submit",async ev=>{ev.preventDefault();const field=$("#api"),status=$("#setup-status");let base;try{const u=new URL(field.value.trim());if(u.protocol!=="https:"||u.username||u.password||!u.hostname.endsWith(".workers.dev"))throw Error("Enter a public HTTPS workers.dev address.");base=u.origin;status.textContent="Testing connection…";const r=await request("/api/health",base);if(r.ok!==true||r.service!=="SilverAndBlues Lions Scout")throw Error("That URL is not the Lions Scout Worker. Check deployment.");api=base;put(KEYS.api,api);field.value=api;status.textContent="Connected. Loading headlines and injury report.";switchTab("news");await refresh();}catch(err){status.textContent="Connection failed: "+err.message;}});
$("#reset-api").addEventListener("click",()=>{api=DEFAULT_API;put(KEYS.api,api);$("#api").value=api;$("#setup-status").textContent="Default connection restored. Loading live sources.";statAttempt=0;refresh();});
function terms(s){return String(s||"").toLowerCase().split(",").map(t=>t.trim()).filter(Boolean);}
function rank(need){
 const wants=terms(need.traits),pool=new Map();
 for(const c of sharpLeads())if(!c.restricted)pool.set(nameKey(c.name)+":"+c.position,c);
 for(const c of candidates){const k=nameKey(c.name)+":"+c.position,sharp=pool.get(k);pool.set(k,sharp?{...sharp,...c,availability:c.availability==="Unverified"?sharp.availability:c.availability,sharp:true}:c);}
 const restricted=new Set(sharpLeads().filter(c=>c.restricted).map(c=>nameKey(c.name)));
 return [...pool.values()].filter(c=>positionMatches(c.position,need.position)&&c.availability!=="Under contract / unavailable"&&!restricted.has(nameKey(c.name))).map(c=>{const tags=terms(c.traits),shared=wants.filter(t=>tags.includes(t));return {...c,matches:shared,score:wants.length?shared.length/wants.length:0};}).sort((a,b)=>b.score-a.score||Number(!!b.sharp)-Number(!!a.sharp)||a.name.localeCompare(b.name));
}
function candidateCard(c,showScore=false){const link=url(c.source);return '<article class="card"><div class="row"><h4>'+e(c.name)+' · '+e(c.position)+'</h4><span class="status-pill">'+e(c.availability)+'</span></div>'+(showScore?'<p class="sub">Recorded trait overlap: '+(c.matches.length?e(c.matches.join(", ")):"None recorded")+' — not a performance grade.</p>':"")+'<p>'+e(c.evidence||"No evidence recorded")+'</p><p class="sub">Checked: '+e(c.checked||"Not verified")+' · '+(link?'<a href="'+e(link)+'" target="_blank" rel="noopener">Evidence ↗</a>':"No evidence URL")+'</p>'+statsCard(c)+recentMoveNotice(c)+'<a href="'+e(search(c.name+" NFL current roster transaction status"))+'" target="_blank" rel="noopener">Check current status ↗</a></article>';}
function recentMoveNotice(c){const key=nameKey(c.name),m=(tx?.items||[]).find(x=>key.length>5&&nameKey(x.description).includes(key));return m?'<p class="warning">Recent official Lions move mentions this player: '+e(m.date)+' · '+e(m.description)+' — verify roster status.</p>':"";}
function renderCandidates(){if(!Array.isArray(candidates))candidates=[];$("#candidate-count").textContent="("+candidates.length+")";$("#candidates").innerHTML=candidates.map((c,i)=>candidateCard(c).replace("</article>",'<div class="row"><button data-edit="'+i+'">Edit</button><button data-remove="'+i+'">Remove</button></div></article>')).join("");}
$("#candidate").addEventListener("submit",ev=>{ev.preventDefault();const d=Object.fromEntries(new FormData(ev.currentTarget));d.name=d.name.trim();if(!d.name)return;if(d.availability!=="Unverified"&&(!url(d.source)||!d.checked)){alert("Record a source URL and date before marking a status checked.");return;}if((d.pfrStats||d.pfrUrl||d.pfrChecked)&&(!d.pfrStats||!d.pfrChecked||!/^https:\/\/(www\.)?pro-football-reference\.com\/players\//i.test(d.pfrUrl)||!url(d.pfrUrl))){alert("Enter PFR stats with season, a direct PFR player link and checked date.");return;}if(d.source&&!url(d.source)){alert("Use an HTTPS source URL.");return;}const old=candidates.findIndex(c=>c.name.toLowerCase()===d.name.toLowerCase());if(old>=0)candidates[old]=d;else candidates.push(d);put(KEYS.candidates,candidates);ev.currentTarget.reset();renderCandidates();renderAgents();if(lastNeed)renderMatchCards(lastNeed);});
$("#candidates").addEventListener("click",ev=>{const edit=ev.target.closest("[data-edit]"),del=ev.target.closest("[data-remove]");if(edit){const c=candidates[+edit.dataset.edit];for(const [k,v] of Object.entries(c)){if($("#candidate").elements[k])$("#candidate").elements[k].value=v;}$("#candidate").elements.name.focus();}if(del&&confirm("Remove this candidate from your local watchlist?")){candidates.splice(+del.dataset.remove,1);put(KEYS.candidates,candidates);renderCandidates();renderAgents();if(lastNeed)renderMatchCards(lastNeed);}});
function renderMatchCards(need){const el=$("#match-cards");const matches=rank(need), count=$("#match-count");if(count)count.textContent=matches.length+" position matches (Sharp plus local watchlist). Verify fit and status; stats are not scheme grades.";if(el)el.innerHTML=matches.map(c=>candidateCard(c,true)).join("")||'<div class="empty">No position leads loaded. Check the roster sources.</div>';}
function showMatches(need){lastNeed=need;const matches=rank(need),query=need.position+" "+need.role+" "+need.traits;
 const links=[["Free agents",query+" NFL current free agent availability"],["Practice squads",query+" NFL practice squad players"],["Recent usage and scouting",query+" NFL snap counts run defense pass protection"],["Roster transactions",query+" NFL waived signed transactions"]];
 $("#matches").innerHTML='<div class="panel"><h3 style="margin:0">Research leads for '+e(need.player)+'</h3><p class="sub" id="match-count">'+matches.length+' position matches (Sharp plus local watchlist). Verify fit and status; stats are not scheme grades.</p><div class="links">'+links.map(([name,q])=>'<a href="'+e(search(q))+'" target="_blank" rel="noopener">'+e(name)+' ↗</a>').join("")+'</div></div><div id="match-cards" class="stack"></div><form id="evaluation" class="panel"><h3 style="margin:0">Save candidate evaluation</h3><label>Candidate name<input name="candidate" placeholder="Enter a researched candidate" required></label><label>Evidence links and dates<textarea name="sources" rows="3" placeholder="Source 1, checked date; Source 2, checked date"></textarea></label><label>Evaluation notes<textarea name="evaluation" rows="4" placeholder="Role fit, metrics, film observations, availability, risks"></textarea></label>'+checkLabels.map((label,i)=>'<label class="checkline" style="display:flex"><input type="checkbox" name="check'+i+'"> '+e(label)+'</label>').join("")+'<button class="primary">Save report to device</button></form>';
 renderMatchCards(need);
 $("#evaluation").addEventListener("submit",ev=>{ev.preventDefault();const evaluation=Object.fromEntries(new FormData(ev.currentTarget));const checks=checkLabels.map((label,i)=>({label,done:!!evaluation["check"+i]}));const report={id:globalThis.crypto?.randomUUID?.()||String(Date.now()),createdAt:new Date().toISOString(),need:{...need},candidate:evaluation.candidate,sources:evaluation.sources,evaluation:evaluation.evaluation,checks};reports.unshift(report);if(put(KEYS.reports,reports)){renderReports();switchTab("reports");}else reports.shift();});
}
$("#need").addEventListener("submit",ev=>{ev.preventDefault();showMatches(Object.fromEntries(new FormData(ev.currentTarget)));$("#matches").scrollIntoView({behavior:"smooth",block:"start"});});
$("#need").elements.position.addEventListener("change",ev=>{if(!$("#need").elements.traits.value)$("#need").elements.traits.value=TRAITS[ev.target.value]||"";});
function renderReports(){$("#reports-list").innerHTML=reports.map((r,i)=>'<article class="card"><h3>'+e(r.candidate)+' · '+e(r.need?.position)+'</h3><p class="meta">Saved '+e(dateText(r.createdAt))+' · '+e(r.need?.player)+'</p><p>'+e(r.evaluation)+'</p><p class="sub">Role: '+e(r.need?.role)+' · Traits: '+e(r.need?.traits)+'</p><p class="sub">Evidence: '+e(r.sources||"Not recorded")+'</p><p class="sub">'+(r.checks||[]).filter(c=>c.done).length+' / '+checkLabels.length+' checks marked complete</p><button data-delete-report="'+i+'">Delete</button></article>').join("")||'<div class="empty">No evaluations saved yet. Build one in Scout.</div>';}
$("#reports-list").addEventListener("click",ev=>{const b=ev.target.closest("[data-delete-report]");if(b&&confirm("Delete this saved evaluation?")){reports.splice(+b.dataset.deleteReport,1);put(KEYS.reports,reports);renderReports();}});
$("#export").addEventListener("click",()=>{const blob=new Blob([JSON.stringify({version:1,candidates,reports},null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="silverandblues-scout-backup.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);});
$("#import").addEventListener("change",async ev=>{try{const file=ev.target.files[0];if(!file)return;if(file.size>5e6)throw Error("Backup too large");const d=JSON.parse(await file.text());if(d.version!==1||!Array.isArray(d.candidates)||!Array.isArray(d.reports)||!d.candidates.every(c=>c&&typeof c.name==="string"&&POS.includes(c.position))||!d.reports.every(r=>r&&typeof r.candidate==="string"&&r.need&&Array.isArray(r.checks)))throw Error("Invalid backup");if(!confirm("Replace this device's candidate list and reports with the backup?"))return;candidates=d.candidates;reports=d.reports;put(KEYS.candidates,candidates);put(KEYS.reports,reports);renderCandidates();renderReports();}catch(err){alert("Import failed: "+err.message);}finally{ev.target.value="";}});
$("#agent-position").innerHTML='<option value="all">All positions</option>'+positions("").replace(" selected","");
$("#move-filter").addEventListener("input",renderMoves);
$("#agent-search").addEventListener("input",renderAgents);
$("#agent-position").addEventListener("change",renderAgents);
$("#agent-list").addEventListener("click",ev=>{const b=ev.target.closest("[data-track]");if(b)saveAgentToWatch(sharpLeads().find(c=>c.name===b.dataset.track&&c.position===b.dataset.trackPos));});
renderNews();renderInjuries();renderMoves();renderAgents();renderCandidates();renderReports();refresh();
if("serviceWorker" in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
// Refresh while the app is open. No background cron or paid service is required.
setInterval(()=>{if(document.visibilityState==="visible"&&api)refresh();},300000);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&api)refresh();});

