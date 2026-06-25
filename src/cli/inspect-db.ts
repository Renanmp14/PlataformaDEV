/**
 * Script de inspecao (SOMENTE LEITURA) do Postgres do Studio.
 * Le as credenciais do ambiente em config/environments.json.
 *
 *   npx tsx src/cli/inspect-db.ts [--env dev]
 *
 * Mostra: tabelas de workflow, colunas/tipos, PK/FK e uma amostra de linha.
 * Nao escreve nada.
 */
import { Client } from 'pg';
import { getEnvironment } from '../config/loadConfig.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function connect(): Promise<Client> {
  const { config } = getEnvironment(arg('env'));
  const db = config.database;
  if (!db || !db.host) throw new Error('Ambiente sem configuracao de banco.');

  const base = {
    host: db.host,
    port: db.port,
    user: db.username,
    password: db.password,
    database: db.database,
    connectionTimeoutMillis: 15000,
  };

  // tenta sem SSL; se o servidor exigir, tenta com SSL relaxado
  try {
    const c = new Client(base);
    await c.connect();
    return c;
  } catch (e: any) {
    if (/SSL|ssl/.test(e?.message ?? '')) {
      const c = new Client({ ...base, ssl: { rejectUnauthorized: false } });
      await c.connect();
      console.log('(conectado com SSL relaxado)');
      return c;
    }
    throw e;
  }
}

async function main() {
  const client = await connect();
  console.log('CONECTADO ao Postgres.\n');

  // 1) versao
  const v = await client.query('select version()');
  console.log('Versao:', v.rows[0].version.split(',')[0], '\n');

  // 2) tabelas relacionadas a workflow
  const tables = await client.query(
    `select table_schema, table_name
       from information_schema.tables
      where table_name ilike '%workflow%'
      order by table_name`,
  );
  console.log('Tabelas com "workflow":');
  for (const t of tables.rows) console.log(`  - ${t.table_schema}.${t.table_name}`);
  console.log('');

  // 3) detalhe de TODAS as tabelas de workflow encontradas (cada casing)
  for (const match of tables.rows) {
    const schema = match.table_schema;
    const real = match.table_name;
    console.log(`### ${schema}."${real}"`);

    const cols = await client.query(
      `select column_name, data_type, is_nullable, column_default
         from information_schema.columns
        where table_schema = $1 and table_name = $2
        order by ordinal_position`,
      [schema, real],
    );
    console.log('  Colunas:');
    for (const c of cols.rows) {
      console.log(
        `    - ${c.column_name} : ${c.data_type}` +
          `${c.is_nullable === 'NO' ? ' NOT NULL' : ''}` +
          `${c.column_default ? ` default ${c.column_default}` : ''}`,
      );
    }

    // PK / FK
    const keys = await client.query(
      `select tc.constraint_type, kcu.column_name,
              ccu.table_name as ref_table, ccu.column_name as ref_column
         from information_schema.table_constraints tc
         join information_schema.key_column_usage kcu
           on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
         left join information_schema.constraint_column_usage ccu
           on tc.constraint_name = ccu.constraint_name and tc.constraint_type = 'FOREIGN KEY'
        where tc.table_schema = $1 and tc.table_name = $2
          and tc.constraint_type in ('PRIMARY KEY','FOREIGN KEY','UNIQUE')`,
      [schema, real],
    );
    if (keys.rows.length) {
      console.log('  Chaves:');
      for (const k of keys.rows) {
        const ref = k.ref_table ? ` -> ${k.ref_table}.${k.ref_column}` : '';
        console.log(`    - ${k.constraint_type}: ${k.column_name}${ref}`);
      }
    }

    const count = await client.query(`select count(*)::int as n from "${schema}"."${real}"`);
    console.log(`  Linhas: ${count.rows[0].n}`);

    // amostra: linha mais recente quando houver updatedAt, senao a primeira
    const hasUpdated = cols.rows.some((c) => c.column_name === 'updatedAt');
    const order = hasUpdated ? 'order by "updatedAt" desc' : '';
    const sample = await client.query(`select * from "${schema}"."${real}" ${order} limit 1`);
    if (sample.rows[0]) {
      console.log('  Amostra (linha mais recente):');
      for (const [k, val] of Object.entries(sample.rows[0])) {
        const s = val == null ? 'null' : String(val);
        const cap = k === 'workflow' ? 700 : 120;
        console.log(`    ${k} = ${s.length > cap ? s.slice(0, cap) + '…(' + s.length + ' chars)' : s}`);
      }
    }
    console.log('');
  }

  await client.end();
  console.log('Conexao encerrada. (Nenhuma escrita foi feita.)');
}

main().catch((e) => {
  console.error('\nERRO:', e.message);
  process.exit(1);
});
