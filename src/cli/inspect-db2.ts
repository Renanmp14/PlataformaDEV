/** Inspecao focada (SOMENTE LEITURA): tipos USER-DEFINED, sistemas, e 1:1. */
import { Client } from 'pg';
import { writeFileSync } from 'node:fs';
import { getEnvironment } from '../config/loadConfig.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const { config } = getEnvironment(arg('env'));
  const db = config.database!;
  const client = new Client({
    host: db.host,
    port: db.port,
    user: db.username,
    password: db.password,
    database: db.database,
    connectionTimeoutMillis: 15000,
  });
  await client.connect();
  console.log('CONECTADO.\n');

  // 1) tipos reais (dominios) das colunas USER-DEFINED das tabelas vivas
  const types = await client.query(
    `select c.table_name, c.column_name, c.udt_name,
            t.typtype, bt.typname as base_type
       from information_schema.columns c
       left join pg_type t on t.typname = c.udt_name
       left join pg_type bt on bt.oid = t.typbasetype
      where c.table_schema='public'
        and c.table_name in ('workflowstudio','workflowdatastudio')
      order by c.table_name, c.ordinal_position`,
  );
  console.log('=== Tipos das colunas (udt_name + base de dominio) ===');
  for (const r of types.rows) {
    console.log(
      `  ${r.table_name}.${r.column_name}: udt=${r.udt_name}` +
        `${r.typtype === 'd' ? ` (dominio -> ${r.base_type})` : ''}`,
    );
  }
  console.log('');

  // 2) relacao 1:N entre workflowstudio e workflowdatastudio
  const rel = await client.query(
    `select count(*)::int total,
            count(distinct workflowstudioid)::int distintos
       from public.workflowdatastudio`,
  );
  console.log('=== workflowdatastudio ===');
  console.log(`  linhas: ${rel.rows[0].total} | workflowstudioid distintos: ${rel.rows[0].distintos}`);
  console.log('');

  // 3) sistemas disponiveis
  const sys = await client.query(
    `select systemstudioid, name from public.systemstudio order by name`,
  );
  console.log(`=== systemstudio (${sys.rows.length}) ===`);
  for (const s of sys.rows) console.log(`  ${s.systemstudioid}  ${s.name}`);
  console.log('');

  // 4) salva 1 registro completo (workflowstudio + data) para estudar o formato
  const wf = await client.query(
    `select * from public.workflowstudio order by updatedat desc limit 1`,
  );
  const row = wf.rows[0];
  const data = await client.query(
    `select * from public.workflowdatastudio where workflowstudioid = $1 limit 1`,
    [row.workflowstudioid],
  );
  const full = { workflowstudio: row, workflowdatastudio: data.rows[0] };
  writeFileSync('./_sample-workflow.json', JSON.stringify(full, null, 2));
  console.log('=== Amostra completa salva em ./_sample-workflow.json ===');
  console.log(`  workflow: ${row.name} | system: ${row.systemstudioid} | platformId: ${row.platformid}`);
  console.log(`  nodes len: ${(data.rows[0]?.nodes ?? '').length} | edges len: ${(data.rows[0]?.edges ?? '').length} | workflow len: ${(data.rows[0]?.workflow ?? '').length}`);

  await client.end();
  console.log('\nEncerrado. (Nenhuma escrita.)');
}

main().catch((e) => {
  console.error('ERRO:', e.message);
  process.exit(1);
});
