import postgres from 'postgres';
import {readFile,readdir} from 'node:fs/promises';
import calendar from '../public/temporada.json' with {type:'json'};

export const local=process.env.GITHUB_ACTIONS==='true'&&process.env.DATABASE_URL?.endsWith('@127.0.0.1:5432/ointxe');
const provision=async db=>{
  await db.unsafe('CREATE SCHEMA test_sports; SET LOCAL search_path TO test_sports');
  for(const name of ['schema','portal','management','operations']){
    await db.unsafe((await readFile('api/'+name+'.sql','utf8')).replaceAll('public.','test_sports.'));
  }
};
export async function migrate(db,first=1,last=10){
  const files=(await readdir('api/sport')).filter(f=>/^(?:0[1-9]|10)-.*\.sql$/.test(f)).sort();
  if(files.length!==10)throw Error('Migración incompleta');
  for(const f of files.slice(first-1,last)){
    await db.unsafe((await readFile('api/sport/'+f,'utf8')).replaceAll('public.','test_sports.'));
  }
}
async function seed(db){
  await db`INSERT INTO club_calendar VALUES (${calendar.season},${calendar.updated},${db.json(calendar)})`;
}

// Los esquemas sport y continuity usados por las pruebas conviven solo dentro de una transacción local.
export async function withSports(run,before=seed){
  if(!local)throw Error('Solo PostgreSQL de pruebas');
  const sql=postgres(process.env.DATABASE_URL,{max:1,prepare:false,onnotice:()=>{}});
  const done=new Error('fin');
  try{
    await sql.begin(async db=>{
      await db`SELECT pg_advisory_xact_lock(661665)`;
      await provision(db);
      await before(db);
      await migrate(db);
      const scope=new Proxy(db,{get:(target,name)=>name==='begin'?((...args)=>db.savepoint(args.at(-1))):target[name]});
      await run(scope);
      throw done;
    });
  }catch(e){if(e!==done)throw e;}
  finally{await sql.end();}
}
