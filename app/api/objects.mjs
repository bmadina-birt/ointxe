import {createHash} from 'node:crypto';

// Neon solo conserva la referencia. La entrega de los bytes pasa por el Worker
// después de autorizar la edición o comprobar que el recurso sigue publicado.
export function reference({id,mime,size,digest},status=200){
  return Response.json({id,mime,size,digest},{status,headers:{'X-Club-Storage':'r2','Cache-Control':'private, no-store'}});
}
export async function registerObject(db,id,section,mime,bytes){
  const size=bytes.length,digest=createHash('sha256').update(bytes).digest('hex');
  await db`INSERT INTO club_objects(id,section,mime,size,digest)
    VALUES (${id},${section},${mime},${size},${digest})`;
  return reference({id,mime,size,digest},201);
}
