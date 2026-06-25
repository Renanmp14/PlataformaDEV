/**
 * Acesso direto ao Postgres do Studio (tabelas VIVAS minusculas):
 *   - workflowstudio       (metadados: name UNIQUE, caption, platformid, type, systemstudioid)
 *   - workflowdatastudio   (conteudo 1:1: nodes, edges, workflow)  FK workflowstudioid
 *   - workflowtagstudio    (tags; FK workflowstudioid) -> precisa limpar no delete
 *
 * Faz upsert por `name` e delete em transacao.
 */
import pg from 'pg';
import type { DatabaseConfig } from '../config/env.schema.js';
import type { StudioTriple } from './workflowToStudio.js';

const { Pool } = pg;

export interface SystemRow {
  systemStudioId: string;
  name: string;
}

export interface WorkflowDbRow {
  workflowStudioId: string;
  name: string;
  caption: string;
  platformId: string | null;
  type: number;
  systemStudioId: string | null;
}

export interface WorkflowDbFull extends WorkflowDbRow {
  nodes: string;
  edges: string | null;
  workflow: string | null;
}

export interface UpsertArgs {
  name: string;
  caption: string;
  type: number;
  systemStudioId: string;
  triple: StudioTriple;
}

export class StudioDb {
  private pool: pg.Pool;

  constructor(cfg: DatabaseConfig) {
    if (!cfg?.host) throw new Error('Ambiente sem configuracao de banco (database.host vazio).');
    this.pool = new Pool({
      host: cfg.host,
      port: cfg.port,
      user: cfg.username,
      password: cfg.password,
      database: cfg.database,
      max: 4,
      connectionTimeoutMillis: 15000,
    });
  }

  async listSystems(): Promise<SystemRow[]> {
    const r = await this.pool.query(
      `select systemstudioid, name from public.systemstudio order by name`,
    );
    return r.rows.map((x) => ({ systemStudioId: x.systemstudioid, name: x.name }));
  }

  async listWorkflows(): Promise<WorkflowDbRow[]> {
    const r = await this.pool.query(
      `select workflowstudioid, name, caption, platformid, type, systemstudioid
         from public.workflowstudio order by updatedat desc`,
    );
    return r.rows.map(mapRow);
  }

  async getWorkflowByName(name: string): Promise<WorkflowDbFull | null> {
    const r = await this.pool.query(
      `select w.workflowstudioid, w.name, w.caption, w.platformid, w.type, w.systemstudioid,
              d.nodes, d.edges, d.workflow
         from public.workflowstudio w
         left join public.workflowdatastudio d on d.workflowstudioid = w.workflowstudioid
        where w.name = $1 limit 1`,
      [name],
    );
    if (!r.rows[0]) return null;
    const x = r.rows[0];
    return { ...mapRow(x), nodes: x.nodes, edges: x.edges, workflow: x.workflow };
  }

  /** Insere (se novo) ou atualiza (se name existe) nas duas tabelas, em transacao. */
  async upsertWorkflow(
    args: UpsertArgs,
  ): Promise<{ workflowStudioId: string; platformId: string; created: boolean }> {
    const platformId = buildPlatformId(args.name, args.type);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const existing = await client.query(
        `select workflowstudioid from public.workflowstudio where name = $1`,
        [args.name],
      );

      let workflowStudioId: string;
      let created: boolean;

      if (existing.rows[0]) {
        workflowStudioId = existing.rows[0].workflowstudioid;
        created = false;
        await client.query(
          `update public.workflowstudio
              set caption=$2, type=$3, platformid=$4, systemstudioid=$5, updatedat=now()
            where workflowstudioid=$1`,
          [workflowStudioId, args.caption, args.type, platformId, args.systemStudioId],
        );
        const dataExists = await client.query(
          `select 1 from public.workflowdatastudio where workflowstudioid=$1`,
          [workflowStudioId],
        );
        if (dataExists.rows[0]) {
          await client.query(
            `update public.workflowdatastudio set nodes=$2, edges=$3, workflow=$4
              where workflowstudioid=$1`,
            [workflowStudioId, args.triple.nodes, args.triple.edges, args.triple.workflow],
          );
        } else {
          await client.query(
            `insert into public.workflowdatastudio (workflowstudioid, nodes, edges, workflow)
             values ($1,$2,$3,$4)`,
            [workflowStudioId, args.triple.nodes, args.triple.edges, args.triple.workflow],
          );
        }
      } else {
        const ins = await client.query(
          `insert into public.workflowstudio (name, caption, type, platformid, systemstudioid)
           values ($1,$2,$3,$4,$5) returning workflowstudioid`,
          [args.name, args.caption, args.type, platformId, args.systemStudioId],
        );
        workflowStudioId = ins.rows[0].workflowstudioid;
        created = true;
        await client.query(
          `insert into public.workflowdatastudio (workflowstudioid, nodes, edges, workflow)
           values ($1,$2,$3,$4)`,
          [workflowStudioId, args.triple.nodes, args.triple.edges, args.triple.workflow],
        );
      }

      await client.query('COMMIT');
      return { workflowStudioId, platformId, created };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  /** Remove o workflow (data + tags + metadados) em transacao. Retorna o platformId removido. */
  async deleteWorkflow(name: string): Promise<{ platformId: string | null } | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(
        `select workflowstudioid, platformid from public.workflowstudio where name=$1`,
        [name],
      );
      if (!found.rows[0]) {
        await client.query('ROLLBACK');
        return null;
      }
      const id = found.rows[0].workflowstudioid;
      const platformId = found.rows[0].platformid;
      await client.query(`delete from public.workflowtagstudio where workflowstudioid=$1`, [id]);
      await client.query(`delete from public.workflowdatastudio where workflowstudioid=$1`, [id]);
      await client.query(`delete from public.workflowstudio where workflowstudioid=$1`, [id]);
      await client.query('COMMIT');
      return { platformId };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  }

  async end(): Promise<void> {
    await this.pool.end();
  }
}

function mapRow(x: any): WorkflowDbRow {
  return {
    workflowStudioId: x.workflowstudioid,
    name: x.name,
    caption: x.caption,
    platformId: x.platformid ?? null,
    type: x.type,
    systemStudioId: x.systemstudioid ?? null,
  };
}

/** platformId no mesmo padrao do Maestro/Studio: workflow-{instancia}-1.0-{name minusculo}. */
export function buildPlatformId(name: string, type: number): string {
  const instance = type === 1 ? 'consolidator' : 'maestro';
  return `workflow-${instance}-1.0-${name.toLowerCase()}`;
}
