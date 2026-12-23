/* Opponent Scout: nflverse CSVs -> descriptive matchup report and transparent score projection. */
(function(root){
"use strict";
const API="https://lions-draft-board.mattdahm05.workers.dev/api/opponent";
const STORE="sb-opponent-report-v1";
const TEAM_NAMES={ARI:"Arizona Cardinals",ATL:"Atlanta Falcons",BAL:"Baltimore Ravens",BUF:"Buffalo Bills",CAR:"Carolina Panthers",CHI:"Chicago Bears",CIN:"Cincinnati Bengals",CLE:"Cleveland Browns",DAL:"Dallas Cowboys",DEN:"Denver Broncos",DET:"Detroit Lions",GB:"Green Bay Packers",HOU:"Houston Texans",IND:"Indianapolis Colts",JAX:"Jacksonville Jaguars",KC:"Kansas City Chiefs",LA:"Los Angeles Rams",LAR:"Los Angeles Rams",LAC:"Los Angeles Chargers",LV:"Las Vegas Raiders",MIA:"Miami Dolphins",MIN:"Minnesota Vikings",NE:"New England Patriots",NO:"New Orleans Saints",NYG:"New York Giants",NYJ:"New York Jets",PHI:"Philadelphia Eagles",PIT:"Pittsburgh Steelers",SEA:"Seattle Seahawks",SF:"San Francisco 49ers",TB:"Tampa Bay Buccaneers",TEN:"Tennessee Titans",WAS:"Washington Commanders"};
const name=t=>TEAM_NAMES[t]||t;
const num=v=>v===null||v===undefined||String(v).trim()===""||String(v).toUpperCase()==="NA"?null:Number.isFinite(Number(v))?Number(v):null;
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sum=(a,key)=>a.every(x=>num(x[key])!==null)?a.reduce((s,x)=>s+num(x[key]),0):null;
const val=(x,places=1)=>x===null||x===undefined||!Number.isFinite(x)?"—":x.toFixed(places);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function parseCSV(text,required){
 if(typeof text!=="string"||text.length>12000000)throw Error("Invalid or oversized CSV");
 const rows=[];let row=[],cell="",quoted=false,header=null;
 function push(){row.push(cell);cell="";if(row.some(x=>x!=="")){if(!header){header=row.map(x=>x.trim());for(const k of required)if(!header.includes(k))throw Error("Source is missing "+k);}else if(row.length===header.length){const obj={};for(const k of required)obj[k]=row[header.indexOf(k)];rows.push(obj);}else throw Error("Malformed CSV row");}row=[];}
 text=text.replace(/^\uFEFF/,"");
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;continue;}if(c==='"'&&cell===""){quoted=true;continue;}if(c===","){row.push(cell);cell="";continue;}if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;push();continue;}cell+=c;}
 if(quoted)throw Error("Incomplete CSV");if(row.length||cell)push();if(!header)throw Error("Empty CSV");return rows;
}
const SCHEDULE=["game_id","season","game_type","week","gameday","gametime","away_team","away_score","home_team","home_score","location","stadium"];
const TEAM=["season","team","game_id","opponent_team","attempts","passing_yards","sacks_suffered","sack_yards_lost","passing_interceptions","carries","rushing_yards","passing_tds","rushing_tds","fumbles_lost_total","def_sacks","def_qb_hits"];
const PLAYER=["player_id","player_display_name","position","season","recent_team","games","attempts","passing_yards","passing_tds","passing_interceptions","carries","rushing_yards","rushing_tds","receptions","targets","receiving_yards","receiving_tds","def_sacks","def_qb_hits","def_tackles_solo","def_tackle_assists","def_tackles_for_loss","def_interceptions","def_pass_defended"];
const ROSTER=["season","team","position","status","full_name","gsis_id","week"];
function eastern(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now).map(x=>[x.type,x.value]));
 return {date:p.year+"-"+p.month+"-"+p.day,time:p.hour+":"+p.minute};
}
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d||"")&&!Number.isNaN(Date.parse(d));
const validTime=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||"");
function future(g,now){const x=eastern(now);return validDate(g.gameday)&&(g.gameday>x.date||(g.gameday===x.date&&(!validTime(g.gametime)||g.gametime>=x.time)));}
const completed=g=>num(g.home_score)!==null&&num(g.away_score)!==null;
const realGame=g=>TEAM_NAMES[g.home_team]&&TEAM_NAMES[g.away_team]&&g.home_team!==g.away_team&&validDate(g.gameday);
function nextGame(schedule,now=new Date()){
 if(!schedule.length||!schedule.some(g=>g.home_team==="DET"||g.away_team==="DET"))throw Error("Schedule did not contain Detroit games");
 return schedule.filter(g=>realGame(g)&&(g.home_team==="DET"||g.away_team==="DET")&&!completed(g)&&future(g,now)).sort((a,b)=>(a.gameday+" "+(validTime(a.gametime)?a.gametime:"23:59")).localeCompare(b.gameday+" "+(validTime(b.gametime)?b.gametime:"23:59")))[0]||null;
}
function completedBefore(schedule,game,now){return schedule.filter(g=>realGame(g)&&g.season===game.season&&g.game_type!=="PRE"&&completed(g)&&!future(g,now)&&g.gameday<=game.gameday&&g.game_id!==game.game_id);}
function scoreSummary(games,t){
 const list=games.filter(g=>g.home_team===t||g.away_team===t).sort((a,b)=>(a.gameday+a.gametime).localeCompare(b.gameday+b.gametime)).map(g=>({game:g,for:num(g.home_team===t?g.home_score:g.away_score),against:num(g.home_team===t?g.away_score:g.home_score)}));
 const w=list.filter(g=>g.for>g.against).length,l=list.filter(g=>g.for<g.against).length,tie=list.length-w-l,last=list.slice(-4);
 return {games:list.length,w,l,tie,ppg:mean(list.map(g=>g.for)),pa:mean(list.map(g=>g.against)),recentFor:mean(last.map(g=>g.for)),recentAgainst:mean(last.map(g=>g.against)),recentGames:last.length,lastDate:list.at(-1)?.game.gameday||null};
}
function pairedStats(teamRows,games,t){
 const by=new Map(teamRows.map(r=>[r.game_id+"|"+r.team,r]));
 const matches=games.filter(g=>g.home_team===t||g.away_team===t).map(g=>{const opp=g.home_team===t?g.away_team:g.home_team;return {a:by.get(g.game_id+"|"+t),b:by.get(g.game_id+"|"+opp),date:g.gameday};}).filter(x=>x.a&&x.b&&x.a.opponent_team===x.b.team&&x.b.opponent_team===x.a.team);
 const a=matches.map(x=>x.a), b=matches.map(x=>x.b), n=a.length;
 const total=(rows,k)=>sum(rows,k), avg=(rows,k)=>n&&total(rows,k)!==null?total(rows,k)/n:null;
 const safeAdd=(...xs)=>xs.some(x=>x===null)?null:xs.reduce((s,x)=>s+x,0);
 const pass=rows=>safeAdd(avg(rows,"passing_yards"),avg(rows,"sack_yards_lost"));
 const run=rows=>avg(rows,"rushing_yards");
 const rate=(top,bottom)=>top!==null&&bottom!==null&&bottom>0?top/bottom*100:null;
 const plays=rows=>safeAdd(total(rows,"attempts"),total(rows,"sacks_suffered"),total(rows,"carries"));
 const passPlays=rows=>safeAdd(total(rows,"attempts"),total(rows,"sacks_suffered"));
 return {games:n,latest:matches.map(x=>x.date).sort().at(-1)||null,pass:pass(a),rush:run(a),yards:safeAdd(pass(a),run(a)),runShare:n?rate(total(a,"carries"),plays(a)):null,passAllowed:pass(b),rushAllowed:run(b),yardsAllowed:safeAdd(pass(b),run(b)),sackRate:n?rate(total(a,"def_sacks"),passPlays(b)):null,sacks:avg(a,"def_sacks"),hits:avg(a,"def_qb_hits"),takeaways:safeAdd(avg(b,"passing_interceptions"),avg(b,"fumbles_lost_total")),giveaways:safeAdd(avg(a,"passing_interceptions"),avg(a,"fumbles_lost_total"))};
}
function ranks(teams,key,t,lower){const candidates=Object.entries(teams).filter(([_,v])=>v.games>0&&Number.isFinite(v[key]));const value=teams[t]?.[key];return Number.isFinite(value)&&candidates.length?{rank:1+candidates.filter(([_,v])=>lower?v[key]<value:v[key]>value).length,total:candidates.length}:null;}
function rankText(r){return r? "#"+r.rank+" of "+r.total:"—";}
function predict(det,opp,game){
 if(det.games<3||opp.games<3)return null;
 // Blend season scoring / concession with last-four scoring / concession.
 // Add 1.5 projected points of total margin to the actual home side, except neutral venues.
 let d=.7*(det.ppg+opp.pa)/2+.3*(det.recentFor+opp.recentAgainst)/2;
 let o=.7*(opp.ppg+det.pa)/2+.3*(opp.recentFor+det.recentAgainst)/2;
 if(game.location==="Home"){const h=game.home_team==="DET"?1:-1;d+=h*.75;o-=h*.75;}
 const edge=d-o, magnitude=Math.abs(edge);
 return {det:Math.max(0,Math.round(d)),opp:Math.max(0,Math.round(o)),edge,lean:magnitude<1?"Toss-up":edge>0?"DET":game.home_team==="DET"?game.away_team:game.home_team,strength:magnitude<1?"Too close to call":magnitude<3?"Slight lean":magnitude<7?"Moderate lean":"Clear lean"};
}
function leaders(players,rosters,t){
 const current=new Map();
 if(rosters.length){for(const r of rosters){if(!r.gsis_id)continue;const old=current.get(r.gsis_id);if(!old||Number(r.week)>Number(old.week)||(Number(r.week)===Number(old.week)&&r.status==="ACT"))current.set(r.gsis_id,r);}}
 const rosterCoverage=rosters.some(r=>r.team===t&&r.status==="ACT");
 const group=players.filter(p=>{
   if(!p.player_id)return false;
   const r=current.get(p.player_id);
   return rosterCoverage?Boolean(r&&r.team===t&&["ACT","RES","INA","DEV"].includes(r.status)):p.recent_team===t;
 }).map(p=>({...p,status:rosterCoverage?current.get(p.player_id)?.status:"Unknown",originalTeam:p.recent_team}));
 const active=group.filter(p=>p.status==="ACT"||p.status==="Unknown"),used=new Set(),out=[];
 const roles=[
  {role:"Quarterback",key:"attempts",n:1,details:p=>p.passing_yards+" pass yds · "+p.passing_tds+" TD · "+p.passing_interceptions+" INT"},
  {role:"Rushing threat",key:"rushing_yards",n:1,details:p=>p.rushing_yards+" rush yds · "+p.carries+" carries · "+p.rushing_tds+" TD"},
  {role:"Receiving threat",key:"receiving_yards",n:2,details:p=>p.receptions+" rec · "+p.receiving_yards+" yds · "+p.receiving_tds+" TD"},
  {role:"Pass rush",key:"def_sacks",n:2,details:p=>p.def_sacks+" sacks · "+p.def_qb_hits+" QB hits"},
  {role:"Tackling / run support",key:"def_tackles_solo",n:1,details:p=>p.def_tackles_solo+" solo tackles · "+p.def_tackles_for_loss+" TFL"},
  {role:"Coverage production",key:"def_interceptions",n:1,details:p=>p.def_interceptions+" INT · "+p.def_pass_defended+" passes defended"}
 ];
 for(const r of roles){const candidates=active.filter(p=>!used.has(p.player_id)&&(num(p[r.key])||0)>0).sort((a,b)=>Number(b[r.key])-Number(a[r.key])).slice(0,r.n);
  for(const p of candidates){used.add(p.player_id);out.push({name:p.player_display_name,position:p.position,role:r.role,stats:r.details(p),status:p.status,games:p.games,originalTeam:p.originalTeam});}}
 const reserve=[],seen=new Set();
 for(const r of roles){const top=group.filter(p=>(num(p[r.key])||0)>0).sort((a,b)=>Number(b[r.key])-Number(a[r.key]))[0];if(top&&["RES","INA","DEV"].includes(top.status)&&!seen.has(top.player_id)){seen.add(top.player_id);reserve.push({name:top.player_display_name,position:top.position,status:top.status,role:r.role,stats:r.details(top)});}}
 return {players:out,reserve,rosterCoverage};
}
function buildReport(schedule,g,teamRows,players,rosters,now=new Date()){
 teamRows=teamRows.filter(p=>p.season===g.season);players=players.filter(p=>p.season===g.season);rosters=rosters.filter(p=>p.season===g.season);
 const games=completedBefore(schedule,g,now), opp=g.home_team==="DET"?g.away_team:g.home_team;
 const detScore=scoreSummary(games,"DET"),oppScore=scoreSummary(games,opp);
 const all={};for(const t of new Set(games.flatMap(x=>[x.home_team,x.away_team])))all[t]=pairedStats(teamRows,games,t);
 const det=all.DET||pairedStats([],[],"DET"),other=all[opp]||pairedStats([],[],opp);
 const metrics={};for(const [k,lower] of [["yards",false],["pass",false],["rush",false],["yardsAllowed",true],["passAllowed",true],["rushAllowed",true],["sackRate",false]])metrics[k]={det:ranks(all,k,"DET",lower),opp:ranks(all,k,opp,lower)};
 return {game:g,opp,detScore,oppScore,det,other,metrics,leagueRunShare:mean(Object.values(all).map(x=>x.runShare).filter(Number.isFinite)),prediction:predict(detScore,oppScore,g),leaders:leaders(players,rosters,opp)};
}
if(typeof module!=="undefined"&&module.exports){module.exports={parseCSV,SCHEDULE,TEAM,PLAYER,ROSTER,nextGame,buildReport,pairedStats,leaders,predict,eastern,future};return;}
const by=id=>document.getElementById(id);if(!by("opponent-content"))return;
let busy=false, attempted=0;
function setStatus(s){by("opponent-status").textContent=s;}
function dateLabel(g){const date=new Date(g.gameday+"T12:00:00");const day=date.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"});if(!validTime(g.gametime))return day+" · Kickoff TBD";const [h,m]=g.gametime.split(":").map(Number);return day+" · "+(h%12||12)+":"+String(m).padStart(2,"0")+" "+(h<12?"AM":"PM")+" ET";}
function rec(s){return s.w+"–"+s.l+(s.tie?"–"+s.tie:"");}
function metric(label,value){return '<div><b>'+esc(value)+'</b><small>'+esc(label)+'</small></div>';}
function offense(r){
 const x=r.other;if(!x.games)return "<p>Current-season team statistics are not yet available.</p>";
 const delta=x.runShare!==null&&r.leagueRunShare!==null?x.runShare-r.leagueRunShare:null;
 const style=delta===null?"Play distribution unavailable":delta>=4?"Run-heavy relative to the league":delta<=-4?"Pass-heavy relative to the league":"Close to the league-average run/pass mix";
 const gap=Number.isFinite(x.pass)&&Number.isFinite(x.rush)?(x.pass>=x.rush?"More yardage is generated through the passing game.":"More yardage is generated on the ground."):"";
 return '<p><strong>'+esc(style)+'</strong>. '+esc(gap)+'</p><p>Detroit should prepare for the opponent’s observed run/pass mix. '+(x.giveaways!==null?'Ball security: '+esc(val(x.giveaways))+' giveaways per game.':'')+'</p><div class="opponent-kpis">'+metric("Rush share of recorded plays",x.runShare===null?"—":val(x.runShare)+"%")+metric("Net pass yards / game",val(x.pass)+" · "+rankText(r.metrics.pass.opp))+metric("Rush yards / game",val(x.rush)+" · "+rankText(r.metrics.rush.opp))+metric("Scoring / game",val(r.oppScore.ppg))+'</div>';
}
function defense(r){
 const x=r.other;if(!x.games)return "<p>Current-season team statistics are not yet available.</p>";
 const pr=r.metrics.passAllowed.opp,rr=r.metrics.rushAllowed.opp;
 const lean=pr&&rr&&Math.abs(pr.rank-rr.rank)>=5?(pr.rank<rr.rank?"Pass defense ranks better than run defense by yards allowed; investigate running lanes.":"Run defense ranks better than pass defense by yards allowed; investigate passing opportunities."):"Run/pass yards allowed ranks do not show a clear relative strength.";
 const sack=x.sacks!==null?"The defense averages "+val(x.sacks)+" sacks and "+val(x.hits)+" QB hits per game, a production-based pressure indicator.":"Pass-rush production is unavailable.";
 return '<p><strong>'+esc(lean)+'</strong></p><p>'+esc(sack)+'</p><div class="opponent-kpis">'+metric("Net pass yards allowed / game",val(x.passAllowed)+" · "+rankText(pr))+metric("Rush yards allowed / game",val(x.rushAllowed)+" · "+rankText(rr))+metric("Defensive sack rate",x.sackRate===null?"—":val(x.sackRate)+"% · "+rankText(r.metrics.sackRate.opp))+metric("Takeaways / game",val(x.takeaways))+'</div>';
}
function matchupKeys(r){
 const det=r.det,opp=r.other,m=r.metrics,keys=[];
 if(det.games&&opp.games){
   const runGap=m.rush.det&&m.rushAllowed.opp?m.rushAllowed.opp.rank-m.rush.det.rank:null;
   const passGap=m.pass.det&&m.passAllowed.opp?m.passAllowed.opp.rank-m.pass.det.rank:null;
   if(runGap!==null&&passGap!==null){
     if(runGap>passGap+3)keys.push("Test the ground game first: Detroit rushes for "+val(det.rush)+" yards per game ("+rankText(m.rush.det)+"), while "+name(r.opp)+" allows "+val(opp.rushAllowed)+" ("+rankText(m.rushAllowed.opp)+").");
     else if(passGap>runGap+3)keys.push("Explore passing matchups: Detroit nets "+val(det.pass)+" pass yards per game ("+rankText(m.pass.det)+"), while "+name(r.opp)+" allows "+val(opp.passAllowed)+" ("+rankText(m.passAllowed.opp)+").");
     else keys.push("Stay balanced on offense: the rank comparison does not strongly favor one Detroit attack path.");
   }
   if(opp.runShare!==null&&r.leagueRunShare!==null){
      const runLean=opp.runShare>=r.leagueRunShare;
      keys.push((runLean?"Prepare for the run game":"Prepare for the pass game")+": opponent rush share is "+val(opp.runShare)+"% (league mean "+val(r.leagueRunShare)+"%). Detroit allows "+val(runLean?det.rushAllowed:det.passAllowed)+(runLean?" rush":" net pass")+" yards per game.");
   }
   if(opp.sackRate!==null&&opp.takeaways!==null)keys.push("Protect the football and quarterback: opponent defenses have produced "+val(opp.sackRate)+"% sack rate and "+val(opp.takeaways)+" takeaways per game. Verify protection and ball-security matchups on film.");
 }
 if(!keys.length)return "<p>Team data are not sufficient to generate matchup keys.</p>";
 return "<ul>"+keys.map(k=>"<li>"+esc(k)+"</li>").join("")+"</ul>";
}
function render(r,warning=""){
 const o=by("opponent-content");
 if(!r){o.innerHTML='<div class="empty">No next match yet scheduled</div>';return;}
 const g=r.game, opp=r.opp, d=r.detScore, a=r.oppScore, x=r.other;
 const prediction=r.prediction;
 const matchLabel=g.home_team==="DET"?name(opp)+" at Detroit Lions":"Detroit Lions at "+name(opp);
 const weekLabel=g.game_type==="REG"?"Week "+g.week:({WC:"Wild Card",DIV:"Divisional",CON:"Conference Championship",SB:"Super Bowl",PRE:"Preseason"}[g.game_type]||g.game_type);
 const score=prediction?'<div class="opponent-score"><div><span>DET</span><b>'+prediction.det+'</b></div><span>–</span><div><span>'+esc(opp)+'</span><b>'+prediction.opp+'</b></div></div><p><strong>'+esc(prediction.lean==="Toss-up"?"Toss-up":name(prediction.lean)+" expected to win")+'</strong> · '+esc(prediction.strength)+'</p><p class="sub">Projected margin: '+esc(val(Math.abs(prediction.edge)))+' points'+(prediction.lean==="Toss-up"?"":" toward "+esc(name(prediction.lean)))+'. Not a betting line or certainty.</p>':'<p>Prediction unavailable: both teams need at least three completed games in this season.</p>';
 const method='<details><summary>How the prediction is calculated</summary><p class="sub">70% season scoring matchup (mean of own points scored and opponent points allowed), 30% last-four-games scoring matchup, plus a 1.5-point total home-field margin for a non-neutral game. Scores are rounded; the lean uses the unrounded margin. Under 1 point = toss-up, under 3 = slight, under 7 = moderate, otherwise clear. Not adjusted for injuries, opponent strength or weather; not a calibrated probability.</p></details>';
 const tr=(label,v1,v2)=>'<tr><th scope="row">'+esc(label)+'</th><td>'+esc(v1)+'</td><td>'+esc(v2)+'</td></tr>';
 const table='<table class="opponent-numbers"><thead><tr><th>Metric</th><th>DET</th><th>'+esc(opp)+'</th></tr></thead><tbody>'+tr("Record",rec(d),rec(a))+tr("Points / game",val(d.ppg),val(a.ppg))+tr("Points allowed / game",val(d.pa),val(a.pa))+tr("Last 4 points / game",val(d.recentFor),val(a.recentFor))+tr("Last 4 points allowed / game",val(d.recentAgainst),val(a.recentAgainst))+tr("Net offense yds / game",val(r.det.yards),val(x.yards))+tr("Net defense yds allowed / game",val(r.det.yardsAllowed),val(x.yardsAllowed))+tr("Team-stat games",r.det.games,x.games)+'</tbody></table>';
 const all=r.leaders.players;
 function player(p){return '<div class="opponent-player"><strong>'+esc(p.name)+' <span class="sub">· '+esc(p.position)+'</span></strong><p>'+esc(p.role)+' · '+esc(p.stats)+'</p><p class="sub">'+esc(p.games)+" games · "+esc(p.status==="ACT"?"Active roster (not game-day confirmation)":"Roster availability unverified")+'</p></div>';}
 const offensive=all.filter(p=>["Quarterback","Rushing threat","Receiving threat"].includes(p.role));
 const defensive=all.filter(p=>!offensive.includes(p));
 const reserves=r.leaders.reserve;
 o.innerHTML='<div class="opponent-hero"><p>'+esc(weekLabel)+" · "+esc(g.season)+' season</p><h3>'+esc(matchLabel)+'</h3><p>'+esc(dateLabel(g))+' · '+esc(g.stadium||"Venue TBD")+'</p></div>'+
 (warning?'<p class="sub" role="status">'+esc(warning)+'</p>':"")+
 '<div class="opponent-grid"><article class="card opponent-card"><h3>Updated winner expectation</h3>'+score+method+'</article><article class="card opponent-card"><h3>Matchup at a glance</h3>'+table+'</article></div>'+
 '<h3>Opponent approach</h3><div class="opponent-grid"><article class="card opponent-card"><h4>Offense</h4>'+offense(r)+'</article><article class="card opponent-card"><h4>Defense</h4>'+defense(r)+'</article></div>'+
 '<p class="sub">Team metrics use '+esc(r.det.games)+' Detroit and '+esc(x.games)+' opponent games with paired team-stat rows; opponent last included '+esc(x.latest||"not available")+'. Yards allowed use opposing offense; pass yards are net of sacks (signed sack yards). Ranks compare available NFL teams from nflverse, not PFN power rankings or FTN DVOA. Rush share includes scrambles; statistical tendencies are not verified play calls, coverage shells or blitz rates.</p>'+
 '<article class="card opponent-card"><h3>Keys for Detroit</h3>'+matchupKeys(r)+'</article><h3>Key opponent players</h3><div class="opponent-grid"><article class="card opponent-card"><h4>Offensive threats</h4>'+(offensive.length?offensive.map(player).join(""):"<p>No verified current-season player statistics available.</p>")+'</article><article class="card opponent-card"><h4>Defensive threats</h4>'+(defensive.length?defensive.map(player).join(""):"<p>No verified current-season player statistics available.</p>")+'</article></div>'+
 (reserves.length?'<article class="card opponent-card"><h4>Availability watch — production leaders not marked active</h4>'+reserves.map(p=>'<div class="opponent-player"><strong>'+esc(p.name)+' · '+esc(p.status)+'</strong><p>'+esc(p.role)+" · "+esc(p.stats)+'</p></div>').join("")+'<p class="sub">RES = reserve, INA = inactive, DEV = developmental/practice squad. Verify the actual injury and game status separately.</p></article>':"")+
 '<p class="sub">Players selected by season production; season totals can include prior clubs. '+(r.leaders.rosterCoverage?"Current roster snapshot used to screen players.":"Roster unavailable; names based on most recent team, not confirmed current availability.")+' No snap/film grades are inferred.</p>';
}
async function getCSV(path,fields){
 const c=new AbortController(), timer=setTimeout(()=>c.abort(),25000);
 try{const res=await fetch(API+path,{cache:"no-store",signal:c.signal,credentials:"omit"});if(!res.ok)throw Error("HTTP "+res.status);if(!(res.headers.get("content-type")||"").includes("text/csv"))throw Error("Unexpected response");return parseCSV(await res.text(),fields);}finally{clearTimeout(timer);}
}
function readCache(){try{return JSON.parse(localStorage.getItem(STORE)||"null");}catch{return null;}}
function saveCache(value){try{localStorage.setItem(STORE,JSON.stringify(value));}catch{}}
async function refresh(){
 if(busy)return;busy=true;attempted=Date.now();by("opponent-refresh").disabled=true;setStatus("Checking next scheduled matchup…");
 let verifiedGame=null;
 try{
  const schedule=await getCSV("/schedule",SCHEDULE),now=new Date(),g=nextGame(schedule,now);verifiedGame=g;
  if(!g){saveCache(null);render(null);setStatus("Schedule checked "+now.toLocaleString()+".");return;}
  setStatus("Next matchup found. Checking current team and player stats…");
  // Show the newly verified game rather than an old report if any individual stats feed fails.
  const files=await Promise.allSettled([getCSV("/team/"+g.season,TEAM),getCSV("/player/"+g.season,PLAYER),getCSV("/roster/"+g.season,ROSTER)]);
  const [team,players,roster]=files.map(x=>x.status==="fulfilled"?x.value:[]);
  const missing=files.map((x,i)=>x.status==="rejected"?["team stats","player stats","roster"][i]:null).filter(Boolean);
  const report=buildReport(schedule,g,team,players,roster,now);
  const warning=missing.length?"Partial update: unavailable "+missing.join(", ")+". Available fields shown; missing values not estimated.":"";
  saveCache({report,warning,checkedAt:now.toISOString()});render(report,warning);setStatus("Schedule / sources checked "+now.toLocaleString()+" · Stats through last available completed games.");
 }catch(e){
  const old=readCache(),r=old?.report;
  if(r&&future(r.game,new Date())&&(!verifiedGame||verifiedGame.game_id===r.game.game_id)){render(r,"Last saved report; live refresh failed. Verify current schedule and availability.");setStatus("Refresh unavailable · saved "+new Date(old.checkedAt).toLocaleString()+".");}
  else{by("opponent-content").innerHTML='<div class="empty">Unable to verify the next matchup. Try Refresh report or check the official schedule.</div>';setStatus("Source unavailable: "+(e.message||"Network error"));}
 }finally{busy=false;by("opponent-refresh").disabled=false;}
}
by("opponent-refresh").addEventListener("click",refresh);
document.querySelector('nav [data-tab="opponent"]')?.addEventListener("click",()=>{if(Date.now()-attempted>=10*60*1000)refresh();});
const cached=readCache();if(cached?.report&&future(cached.report.game,new Date())){render(cached.report,"Saved report — open the tab to refresh.");setStatus("Last saved "+new Date(cached.checkedAt).toLocaleString()+".");}
})(typeof window!=="undefined"?window:globalThis);
