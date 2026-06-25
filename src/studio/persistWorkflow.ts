/**
 * Orquestra a persistencia de workflow em 2 fases:
 *   1) BANCO (fonte da verdade): upsert em workflowstudio + workflowdatastudio
 *      (com a tripla nodes/edges/workflow fiel ao Studio).
 *   2) MAESTRO (runtime): deploy via PUT /Workflow/Workflow.
 *
 * E o delete correspondente (banco -> Maestro).
 */
import type { EnvironmentConfig } from '../config/env.schema.js';
import { MaestroClient } from '../maestro/MaestroClient.js';
import type { WorkflowData } from '../types/workflow.js';
import type { ExecutableDescriptor } from '../types/catalog.js';
import { StudioDb, buildPlatformId } from './studioDb.js';
import { workflowToStudioTriple } from './workflowToStudio.js';

// Cache de conexoes por ambiente (a config nao muda em runtime sem reload).
const dbCache = new Map<string, StudioDb>();

export function studioDbFor(envName: string, cfg: EnvironmentConfig): StudioDb {
  let db = dbCache.get(envName);
  if (!db) {
    if (!cfg.database?.host) throw new Error('Ambiente sem banco configurado (database.host).');
    db = new StudioDb(cfg.database);
    dbCache.set(envName, db);
  }
  return db;
}

export interface SaveInput {
  workflow: WorkflowData;
  systemStudioId: string;
  type?: number; // 0 = maestro, 1 = consolidator
  caption?: string;
  positions?: Record<string, { x: number; y: number }>;
}

export interface SaveResult {
  workflowStudioId: string;
  platformId: string;
  created: boolean;
  deployed: boolean;
  deployError?: string;
}

export async function saveWorkflow(
  envName: string,
  cfg: EnvironmentConfig,
  input: SaveInput,
): Promise<SaveResult> {
  const { workflow } = input;
  const type = input.type ?? 0;
  if (!workflow.code?.trim()) throw new Error('Workflow sem "code" (nome).');
  if (!input.systemStudioId) throw new Error('Selecione o sistema (systemStudioId) do workflow.');

  // 1) catalogo do Maestro (type/icon por executavel)
  const client = new MaestroClient(cfg);
  const execs = await client.getExecutables();
  const catalog: Record<string, ExecutableDescriptor> = Object.fromEntries(
    execs.map((e) => [e.code, e]),
  );
  // executaveis que nao estao no catalogo = referencias a sub-workflows
  const subWorkflowNames = new Set(
    workflow.nodes.map((n) => n.executable).filter((ex) => !catalog[ex]),
  );

  // 2) tripla fiel ao Studio
  const triple = workflowToStudioTriple(workflow, {
    catalog,
    positions: input.positions,
    subWorkflowNames,
    type,
  });

  // 3) BANCO (fonte da verdade)
  const db = studioDbFor(envName, cfg);
  const dbRes = await db.upsertWorkflow({
    name: workflow.code,
    caption: input.caption ?? workflow.code,
    type,
    systemStudioId: input.systemStudioId,
    triple,
  });

  // 4) MAESTRO (runtime). Falha aqui nao desfaz o banco — reportamos.
  const platformId = buildPlatformId(workflow.code, type);
  let deployed = false;
  let deployError: string | undefined;
  try {
    await client.publishWorkflows([{ ...workflow, platformId }]);
    deployed = true;
  } catch (e) {
    deployError = (e as Error).message;
  }

  return { ...dbRes, deployed, deployError };
}

export async function deleteWorkflow(
  envName: string,
  cfg: EnvironmentConfig,
  name: string,
  type = 0,
): Promise<{ deletedFromDb: boolean; deletedFromMaestro: boolean; maestroError?: string }> {
  const db = studioDbFor(envName, cfg);
  const res = await db.deleteWorkflow(name);
  const deletedFromDb = res !== null;

  // remove tambem do Maestro (runtime)
  const platformId = res?.platformId ?? buildPlatformId(name, type);
  let deletedFromMaestro = false;
  let maestroError: string | undefined;
  try {
    await new MaestroClient(cfg).deleteWorkflow(platformId);
    deletedFromMaestro = true;
  } catch (e) {
    maestroError = (e as Error).message;
  }
  return { deletedFromDb, deletedFromMaestro, maestroError };
}
