import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import {
  getEnvironment,
  listEnvironments,
  loadConfig,
  readRawConfig,
  redactEnvironment,
  saveConfig,
} from '../config/loadConfig.js';
import { MaestroClient } from '../maestro/MaestroClient.js';
import { getAdapter, getAdapters } from '../adapters/registry.js';
import { saveWorkflow, deleteWorkflow, studioDbFor } from '../studio/persistWorkflow.js';

/**
 * Backend do DevPlataforma.
 *
 * Faz o papel de proxy seguro entre o editor (browser) e o Maestro:
 *  - guarda os tokens no servidor (nao expoe segredos ao browser);
 *  - resolve CORS;
 *  - oferece uma API uniforme por adapter.
 */

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const PORT = Number(process.env.PORT ?? 5180);

function clientFor(envName?: string): MaestroClient {
  const { config } = getEnvironment(envName);
  return new MaestroClient(config);
}

function asyncH(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
}

// --- Ambientes ---------------------------------------------------------------

app.get(
  '/api/environments',
  asyncH(async (_req, res) => {
    const file = loadConfig();
    res.json({
      activeEnvironment: file.activeEnvironment,
      environments: Object.fromEntries(
        Object.entries(file.environments).map(([k, v]) => [k, redactEnvironment(v)]),
      ),
    });
  }),
);

// Config completa (sem mascarar) para edicao na UI local.
app.get(
  '/api/config',
  asyncH(async (_req, res) => {
    res.json(readRawConfig());
  }),
);

// Grava a config (valida com Zod antes).
app.put(
  '/api/config',
  asyncH(async (req, res) => {
    const saved = saveConfig(req.body);
    res.json(saved);
  }),
);

app.get(
  '/api/environments/:env/ping',
  asyncH(async (req, res) => {
    const result = await clientFor(req.params.env).ping();
    res.json(result);
  }),
);

// --- Persistencia no Studio (banco) + deploy Maestro -------------------------
// IMPORTANTE: registradas ANTES das rotas genericas /api/:env/:kind para nao
// serem capturadas por elas (ex.: /api/:env/systems vira kind="systems").

// Lista os sistemas do Studio (para o seletor do editor).
app.get(
  '/api/:env/systems',
  asyncH(async (req, res) => {
    const { config } = getEnvironment(req.params.env);
    res.json(await studioDbFor(req.params.env, config).listSystems());
  }),
);

// Lista workflows direto do banco (fonte da verdade).
app.get(
  '/api/:env/workflows-db',
  asyncH(async (req, res) => {
    const { config } = getEnvironment(req.params.env);
    res.json(await studioDbFor(req.params.env, config).listWorkflows());
  }),
);

// Carrega um workflow do banco por nome (com nodes/edges/workflow originais).
app.get(
  '/api/:env/workflow-db/:name',
  asyncH(async (req, res) => {
    const { config } = getEnvironment(req.params.env);
    const wf = await studioDbFor(req.params.env, config).getWorkflowByName(req.params.name);
    if (!wf) {
      res.status(404).json({ error: 'Workflow nao encontrado no banco.' });
      return;
    }
    res.json(wf);
  }),
);

// Salva (cria/atualiza) no banco e faz deploy no Maestro (2 fases).
app.post(
  '/api/:env/workflow/save',
  asyncH(async (req, res) => {
    const { name, config } = getEnvironment(req.params.env);
    res.json(await saveWorkflow(name, config, req.body));
  }),
);

// Deleta do banco e do Maestro.
app.post(
  '/api/:env/workflow/delete',
  asyncH(async (req, res) => {
    const { name, config } = getEnvironment(req.params.env);
    const { workflowName, type } = req.body ?? {};
    if (!workflowName) {
      res.status(400).json({ error: 'Informe workflowName.' });
      return;
    }
    res.json(await deleteWorkflow(name, config, workflowName, type ?? 0));
  }),
);

// --- Tipos de artefato (adapters) --------------------------------------------

app.get('/api/kinds', (_req, res) => {
  res.json(getAdapters().map((a) => ({ kind: a.kind, label: a.label })));
});

app.get(
  '/api/:env/:kind/catalog',
  asyncH(async (req, res) => {
    const adapter = getAdapter(req.params.kind);
    const catalog = await adapter.fetchCatalog(clientFor(req.params.env));
    res.json(serializeCatalog(catalog));
  }),
);

app.get(
  '/api/:env/:kind',
  asyncH(async (req, res) => {
    const adapter = getAdapter(req.params.kind);
    const list = await adapter.list(clientFor(req.params.env));
    res.json(list);
  }),
);

app.post(
  '/api/:env/:kind/validate',
  asyncH(async (req, res) => {
    const adapter = getAdapter(req.params.kind);
    const catalog = await adapter.fetchCatalog(clientFor(req.params.env));
    res.json(adapter.validate(req.body, catalog));
  }),
);

app.post(
  '/api/:env/:kind/publish',
  asyncH(async (req, res) => {
    const adapter = getAdapter(req.params.kind);
    const client = clientFor(req.params.env);
    const catalog = await adapter.fetchCatalog(client);
    const validation = adapter.validate(req.body, catalog);
    if (!validation.valid) {
      res.status(422).json({ published: false, validation });
      return;
    }
    await adapter.publish(client, req.body);
    res.json({ published: true, validation });
  }),
);

// --- Erros -------------------------------------------------------------------

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ error: err.message });
});

/** Map nao serializa em JSON; converte catalogos para forma plana. */
function serializeCatalog(catalog: unknown): unknown {
  if (catalog && typeof catalog === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(catalog as Record<string, unknown>)) {
      if (v instanceof Map) out[k] = Object.fromEntries(v);
      else if (v instanceof Set) out[k] = Array.from(v);
      else out[k] = v;
    }
    return out;
  }
  return catalog;
}

app.listen(PORT, () => {
  console.log(`[DevPlataforma] API no ar em http://localhost:${PORT}`);
  console.log(`[DevPlataforma] Ambientes: ${listEnvironments().join(', ')}`);
});
