// Configura solo la infraestructura push. Nunca imprime claves privadas ni modifica datos de negocio.
// Uso local: node scripts/configure-push.mjs
// Producción autorizada: node scripts/configure-push.mjs --production --apply-migration
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import dotenv from 'dotenv';
import {Pool} from 'pg';
import * as webpush from 'web-push';

const root=fileURLToPath(new URL('../',import.meta.url));
dotenv.config({path:resolve(root,'.env'),quiet:true});
const e=process.env;
const local=['localhost','127.0.0.1','::1'].includes(e.DATABASE_HOST??'');
if(!local&&!process.argv.includes('--production'))throw new Error('La base configurada es remota. Se requiere --production para esta operación.');
const ca=[resolve(root,e.DATABASE_SSL_CA_PATH??'server/certs/prod-ca-2021.crt'),resolve(root,'server',e.DATABASE_SSL_CA_PATH??'certs/prod-ca-2021.crt')].find(existsSync);
const pool=new Pool({host:e.DATABASE_HOST,port:Number(e.DATABASE_PORT??5432),database:e.DATABASE_NAME,user:e.DATABASE_USER,password:e.DATABASE_PASSWORD,
  ssl:e.DATABASE_SSL==='disable'?false:{rejectUnauthorized:true,...(ca?{ca:readFileSync(ca,'utf8')}:{})},connectionTimeoutMillis:15000});
const db=await pool.connect();
try{
  await db.query('begin');
  const {rows:[schema]}=await db.query("select to_regclass('gatherly_private.push_config') is not null as ready");
  if(!schema.ready){
    if(!process.argv.includes('--apply-migration'))throw new Error('Primero aplica la migración 202612110001_web_push.sql.');
    await db.query(readFileSync(resolve(root,'supabase/migrations/202612110001_web_push.sql'),'utf8'));
    console.log('Migración de infraestructura push aplicada.');
  }
  const {rowCount}=await db.query('select 1 from gatherly_private.push_config where singleton');
  if(!rowCount){
    const keys=webpush.generateVAPIDKeys();
    const {rows:[privateKey]}=await db.query("select vault.create_secret($1,'gatherly-vapid-private','Clave privada Web Push de Gatherly') as id",[keys.privateKey]);
    const {rows:[dispatch]}=await db.query("select vault.create_secret($1,'gatherly-push-dispatch','Autenticación del despachador Web Push') as id",[randomBytes(32).toString('hex')]);
    await db.query(`insert into gatherly_private.push_config(singleton,vapid_public_key,vapid_private_secret_id,dispatch_secret_id,vapid_subject,dispatcher_url)
      values(true,$1,$2,$3,$4,$5)`,[keys.publicKey,privateKey.id,dispatch.id,'https://gatherly-cilg.onrender.com',local?null:'https://gatherly-web-xm0r.onrender.com/api/push/dispatch']);
    console.log('Claves Web Push creadas y guardadas en Supabase Vault.');
  }else console.log('Configuración existente conservada; no se rotaron las claves.');
  await db.query('commit');
  const {rows}=await db.query(`select (select count(*)::integer from gatherly_private.push_subscriptions) as devices,
    (select count(*)::integer from cron.job where jobname='gatherly-push-retry' and active) as retry_jobs,
    exists(select 1 from gatherly_private.push_config) as configured`);
  console.log(JSON.stringify(rows[0]));
}catch(error){await db.query('rollback');console.error('Configuración push cancelada:',error.message);process.exitCode=1;}
finally{db.release();await pool.end();}
