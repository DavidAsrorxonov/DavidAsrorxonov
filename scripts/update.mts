import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

type Repo = { id: number; name: string; private: boolean; fork: boolean; language: string | null; stargazers_count: number; forks_count: number; created_at: string };
type Profile = { login: string; public_repos: number; created_at: string };
type Day = { date: string; contributionCount: number };
const root = fileURLToPath(new URL('../', import.meta.url));
const login = 'DavidAsrorxonov';
const token = process.env.GITHUB_TOKEN;
const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'profile-dashboard', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
async function api<T>(path: string): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`GitHub API ${response.status}: ${path}`);
  return await response.json() as T;
}
const args = process.argv.slice(2);
const local = args.length === 2;
if (args.length && !local) throw new Error('Usage: node --experimental-strip-types scripts/update.mts [profile.json repos.json]');
const profile: Profile = local ? JSON.parse(await readFile(args[0], 'utf8')) : await api(`/users/${login}`);
let raw: Repo[] = [];
if (local) raw = JSON.parse(await readFile(args[1], 'utf8'));
else {
  for (let page = 1; ; page++) {
    const batch = await api<Repo[]>(`/users/${login}/repos?type=owner&sort=full_name&direction=asc&per_page=100&page=${page}`);
    raw.push(...batch);
    if (batch.length < 100) break;
  }
}
const repos = [...new Map(raw.filter(r => r.private === false).map(r => [r.id, r])).values()];
if (profile.login !== login || repos.length !== profile.public_repos) throw new Error(`Unexpected profile or incomplete repository snapshot (${repos.length}/${profile.public_repos}). Retry rather than publishing partial metrics.`);
let days: Day[] = [];
let contributionTotal: number | null = null;
if (!local && token) {
  try {
    const response = await fetch('https://api.github.com/graphql', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ query: `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`, variables: { login } })
    });
    const json = await response.json() as any;
    const cal = json.data?.user?.contributionsCollection?.contributionCalendar;
    if (!response.ok || json.errors?.length || !cal) throw new Error('Contribution calendar unavailable');
    days = cal.weeks.flatMap((w: {contributionDays:Day[]}) => w.contributionDays);
    contributionTotal = cal.totalContributions;
  } catch (error) { console.warn('Contribution fetch failed; retaining previous contribution assets if present.', String(error)); }
}
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
const themes = {
  dark: { bg:'#0d1117', panel:'#161b22', border:'#30363d', text:'#f0f6fc', muted:'#8b949e', accent:'#58a6ff', green:'#3fb950', grid:'#21262d', heat:['#21262d','#0e4429','#006d32','#26a641','#39d353'] },
  light: { bg:'#ffffff', panel:'#f6f8fa', border:'#d0d7de', text:'#1f2328', muted:'#59636e', accent:'#0969da', green:'#1a7f37', grid:'#eaeef2', heat:['#ebedf0','#9be9a8','#40c463','#30a14e','#216e39'] }
};
type Theme = typeof themes.dark;
const T = (x:number,y:number,s:unknown,c:string,size=14,weight=400,anchor='start') => `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${esc(s)}</text>`;
const R = (x:number,y:number,w:number,h:number,fill:string,stroke='none',rx=8) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}"/>`;
const wrap = (w:number,h:number,label:string,body:string,t:Theme) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><g font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif">${R(.5,.5,w-1,h-1,t.bg,t.border,12)}${body}</g></svg>\n`;
const colors: Record<string,string> = { TypeScript:'#3178c6', JavaScript:'#d4b829', CSS:'#a855f7', Rust:'#b77950', Swift:'#f05138', Shell:'#65a30d', HTML:'#e34c26' };
const counts = new Map<string,number>();
for (const r of repos) counts.set(r.language ?? 'Unspecified',(counts.get(r.language ?? 'Unspecified') ?? 0)+1);
const lang = [...counts.entries()].filter(([k])=>k!=='Unspecified').sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
const top = lang.slice(0,5);
const other = lang.slice(5).reduce((s,r)=>s+r[1],0);
const slices = [...top, ...(other ? [['Other languages',other] as [string,number]] : []), ...((counts.get('Unspecified')??0)>0 ? [['Unspecified',counts.get('Unspecified')!] as [string,number]] : [])];
const stars = repos.reduce((s,r)=>s+r.stargazers_count,0);
const own = repos.filter(r=>!r.fork).length;
const monthly = new Map<string,number>();
for (const r of repos) { const k=r.created_at.slice(0,7); monthly.set(k,(monthly.get(k)??0)+1); }
const first = [...monthly.keys()].sort()[0];
const last = [...monthly.keys()].sort().at(-1)!;
const months: { key:string; count:number; cumulative:number }[]=[];
let total=0;
for(let d=new Date(`${first}-01T00:00:00Z`);d.toISOString().slice(0,7)<=last;d.setUTCMonth(d.getUTCMonth()+1)) { const key=d.toISOString().slice(0,7); const count=monthly.get(key)??0; total+=count; months.push({key,count,cumulative:total}); }
const assets=resolve(root,'assets'); await mkdir(assets,{recursive:true});
for (const [mode,t] of Object.entries(themes)) {
  const put = async (name:string,w:number,h:number,label:string,body:string) => writeFile(resolve(assets,`${name}-${mode}.svg`),wrap(w,h,label,body,t));
  const metrics = [[String(repos.length),'Public repositories'],[String(own),'Non-fork repositories'],[String(stars),'Repository stars'],[profile.created_at.slice(0,4),'GitHub member since']];
  await put('overview',840,164,metrics.map(m=>`${m[1]}: ${m[0]}`).join('; '),T(24,30,'DEVELOPER OVERVIEW',t.muted,12,600)+T(816,30,'PUBLIC GITHUB DATA',t.muted,11,500,'end')+metrics.map(([v,k],i)=>{const x=20+i*202;return R(x,48,194,94,t.panel,t.border)+T(x+14,88,v,t.text,32,700)+T(x+14,120,k,t.muted,12,500);}).join(''));
  let offset=0; const circumference=2*Math.PI*73;
  const donut=slices.map(([k,v])=>{const len=v/repos.length*circumference;const s=`<circle cx="144" cy="157" r="73" fill="none" stroke="${colors[k]??(k==='Unspecified'?t.grid:t.muted)}" stroke-width="27" stroke-dasharray="${Math.max(0,len-2)} ${circumference-Math.max(0,len-2)}" stroke-dashoffset="${-offset}" transform="rotate(-90 144 157)"/>`;offset+=len;return s;}).join('');
  await put('languages',840,290,`Primary repository language: ${slices.map(([k,v])=>`${k} ${v}`).join(', ')}`,T(24,30,'LANGUAGE DISTRIBUTION',t.text,16,600)+T(24,51,'Primary language per public repository, including forks',t.muted,12)+donut+T(144,155,repos.length,t.text,29,700,'middle')+T(144,174,'repositories',t.muted,12,400,'middle')+slices.map(([k,v],i)=>{const y=79+i*27;return R(265,y-10,10,10,colors[k]??(k==='Unspecified'?t.grid:t.muted),'none',2)+T(283,y,k,t.text,13,500)+R(425,y-10,300,10,t.grid,'none',3)+R(425,y-10,300*v/repos.length,10,colors[k]??t.muted,'none',3)+T(813,y,`${v}  ·  ${(v/repos.length*100).toFixed(1)}%`,t.muted,12,500,'end');}).join('')+T(24,269,'Repository counts, not lines of code or proficiency.',t.muted,11));
  const x=(i:number)=>52+i*760/Math.max(1,months.length-1); const max=Math.max(20,Math.ceil(total/20)*20); const y=(v:number)=>228-v/max*156;
  const points=months.map((m,i)=>`${x(i).toFixed(2)},${y(m.cumulative).toFixed(2)}`).join(' ');
  const axes=Array.from({length:5},(_,i)=>{const val=max*i/4;return `<line x1="52" y1="${y(val)}" x2="812" y2="${y(val)}" stroke="${t.grid}"/>`+T(42,y(val)+4,Math.round(val),t.muted,10,400,'end');}).join('');
  const labels=months.map((m,i)=> (i===0||m.key.endsWith('-01')||i===months.length-1) ? T(x(i),251,m.key,t.muted,10,400,i===0?'start':i===months.length-1?'end':'middle'):'').join('');
  await put('growth',840,286,`Cumulative creation of currently public repositories, ${first} to ${last}, ${total} repositories`,T(24,30,'REPOSITORY GROWTH',t.text,16,600)+T(24,51,'Cumulative creation dates of repositories currently public',t.muted,12)+axes+`<polygon points="52,228 ${points} 812,228" fill="${t.accent}" opacity=".10"/><polyline points="${points}" fill="none" stroke="${t.accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="812" cy="${y(total)}" r="4" fill="${t.accent}"/>`+T(810,y(total)-10,total,t.accent,13,700,'end')+labels+T(24,273,'Not a historical count of deleted, transferred, or private repositories.',t.muted,11));
  const recent=months.slice(-12); const peak=Math.max(1,...recent.map(m=>m.count));
  await put('activity',840,230,'Monthly creation of currently public repositories: '+recent.map(m=>`${m.key}: ${m.count}`).join(', '),T(24,30,'REPOSITORY CREATION ACTIVITY',t.text,16,600)+T(24,51,'Most recent 12 months through the latest repository creation',t.muted,12)+recent.map((m,i)=>{const xx=39+i*65;const hh=113*m.count/peak;return R(xx,178-hh,38,hh,t.accent,'none',4)+T(xx+19,170-hh,m.count,t.text,11,600,'middle')+T(xx+19,195,m.key.slice(2),t.muted,10,400,'middle');}).join('')+T(24,217,'New repositories only; does not measure commits or coding frequency.',t.muted,11));
  if (days.length && contributionTotal!==null) {
    const start=new Date(days[0].date+'T00:00:00Z'); start.setUTCDate(start.getUTCDate()-start.getUTCDay());
    const maxCount=Math.max(1,...days.map(d=>d.contributionCount));
    const blocks=days.map(d=>{const date=new Date(d.date+'T00:00:00Z');const diff=Math.round((+date-+start)/86400000);const level=d.contributionCount===0?0:Math.min(4,Math.ceil(4*d.contributionCount/maxCount));return `<rect x="${41+Math.floor(diff/7)*14}" y="${71+date.getUTCDay()*14}" width="11" height="11" rx="2" fill="${t.heat[level]}"><title>${esc(d.date)}: ${d.contributionCount}</title></rect>`;}).join('');
    await put('contributions',840,209,`${contributionTotal} GitHub-visible contributions in the returned calendar period`,T(24,30,'CONTRIBUTION ACTIVITY',t.text,16,600)+T(24,51,`${contributionTotal.toLocaleString('en-US')} GitHub-visible contributions · ${days[0].date} to ${days.at(-1)!.date}`,t.muted,12)+blocks+T(24,188,'GitHub calendar visibility settings apply.',t.muted,11)+T(683,188,'Less',t.muted,10)+t.heat.map((c,i)=>R(713+i*14,178,11,11,c,'none',2)).join('')+T(788,188,'More',t.muted,10));
  } else {
    const path=resolve(assets,`contributions-${mode}.svg`);
    let exists=false;try{await readFile(path);exists=true;}catch{}
    if(!exists) await put('contributions',840,120,'Contribution calendar not yet available',T(24,30,'CONTRIBUTION ACTIVITY',t.text,16,600)+T(24,59,'Calendar data is not included in the repository snapshot.',t.muted,13)+T(24,83,'See the live contribution calendar on the GitHub profile.',t.accent,13,500));
  }
}
console.log(`Generated dashboard assets from ${repos.length} public repositories (${stars} stars).`);
