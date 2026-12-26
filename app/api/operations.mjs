import {club} from './sport.mjs';
const names=['gisaski','basketbasko','feb'];
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=25000;
export function summary(data){
  if(!data||typeof data!=='object')return null;
  if(['start','error'].includes(data.phase))return {phase:data.phase};
  if(data.phase!=='done'||!valid(data.saved))return null;
  let all=0;
  const sources={};
  for(const name of names){
    const {total,unavailable,retried,recovered}=data.sources?.[name]||{};
    if(![total,unavailable,retried,recovered].every(valid)||recovered>retried||retried>total||
       recovered+unavailable>total||retried-recovered>unavailable)return null;
    sources[name]={total,unavailable,retried,recovered};
    all+=total-unavailable;
  }
  return data.saved<=all?{phase:'done',sources,saved:data.saved}:null;
}

export async function registerRun(sql,claims,payload){
  const run=String(claims.run_id),attempt=Number(claims.run_attempt);
  const data=summary(payload);
  if(!data||!/^[1-9]\d{0,17}$/.test(run)||!Number.isSafeInteger(attempt)||attempt<1||attempt>9999)return false;
  if(data.phase==='start'){
    await sql`INSERT INTO continuity.imports(run_id,attempt,phase) VALUES (${run},${attempt},'start')
      ON CONFLICT DO NOTHING`;
    return true;
  }
  const changed=await sql`UPDATE continuity.imports SET finished_at=now(),phase=${data.phase},
    sources=${data.sources?sql.json(data.sources):null},saved=${data.saved??null}
    WHERE run_id=${run} AND attempt=${attempt} AND phase='start' RETURNING run_id`;
  if(changed.length)return true;
  const [existing]=await sql`SELECT phase FROM continuity.imports WHERE run_id=${run} AND attempt=${attempt}`;
  return existing?.phase===data.phase;
}

// Diagnóstico para Dirección. No devuelve nombres, enlaces de actas ni identificadores personales.
export async function operations(sql,season){
  const [status]=await sql`SELECT c.updated_at AS calendar,
    count(*)::int AS played,count(r.game_id)::int AS reports,
    count(*) FILTER(WHERE r.game_id IS NULL AND s.status IN ('scan','photo'))::int AS paper,
    max(s.checked_at) AS checked
    FROM sport.games g JOIN sport.team_games t USING(club_id,season,game_id)
    JOIN sport.seasons c USING(club_id,season)
    LEFT JOIN sport.reports r USING(club_id,season,game_id,team_id)
    LEFT JOIN sport.sheet_checks s USING(club_id,season,game_id,team_id)
    WHERE g.club_id=${club} AND g.season=${season} AND g.home_points IS NOT NULL GROUP BY c.updated_at`;
  const [last]=await sql`SELECT phase,started_at AS started,finished_at AS finished,sources,saved
    FROM continuity.imports ORDER BY started_at DESC LIMIT 1`;
  return {season,status:status||null,last:last||null};
}
