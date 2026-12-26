import {readFile} from 'node:fs/promises';
import postgres from 'postgres';
import {restoreEmpty,tablesFor,unpack} from '../api/backup.mjs';
const [mode,path]=process.argv.slice(2);
try{
  if(!['--check','--restore-empty'].includes(mode)||!path||!/^[a-f0-9]{64}$/i.test(process.env.OINTXE_RECOVERY_KEY||''))throw Error();
  const copy=unpack(await readFile(path),Buffer.from(process.env.OINTXE_RECOVERY_KEY,'hex'));
  console.log('v'+copy.version,copy.date, Object.fromEntries(tablesFor(copy.version).map(t=>[t,copy.rows[t].length])));
  if(mode==='--restore-empty'){
    const url=new URL(process.env.OINTXE_RESTORE_URL);
    if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.pathname!=='/ointxe_restore'||url.search)throw Error();
    const db=postgres(url.href,{max:1,prepare:false});
    try{await restoreEmpty(db,copy);console.log('Recuperación local terminada.');}
    finally{await db.end();}
  }
}catch{
  console.error('Comprueba la copia, la clave de recuperación y el destino local vacío.');
  process.exitCode=1;
}
