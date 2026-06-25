# DevPlataforma — Plano Técnico

## Stack

| Camada | Escolha | Motivo |
|--------|---------|--------|
| Linguagem | TypeScript (Node 22+) | Pedido do Renan; mesma linguagem do Studio |
| Backend | Express | Proxy seguro para o Maestro (esconde token, resolve CORS) |
| Validação | Zod | Config e artefatos |
| HTTP | Axios | Cliente do Maestro |
| Frontend (Fase 2) | React + Vite | Mesma base do `studio-app` |
| Editor visual (Fase 2) | AntV X6 | Mesmo motor de grafo do `studio-app` |
| Editor de código (Fase 2) | Monaco | Mesmo editor do `studio-app` |

## Estrutura de pastas

```
DevPlataforma/
├─ config/
│  ├─ environments.json          # configuração REAL (gitignored — tokens/senhas)
│  └─ environments.example.json  # template versionado
├─ docs/
│  ├─ CONVERSA-ARQUITETURA.md
│  └─ PLANO-TECNICO.md
├─ src/
│  ├─ config/      # schema (Zod) + loader dos ambientes
│  ├─ maestro/     # MaestroClient + auth
│  ├─ types/       # contratos espelhados do Maestro (workflow, catalog)
│  ├─ adapters/    # Adapter (interface) + WorkflowAdapter + registry
│  ├─ studio/      # serializador X6 + StudioDb (Postgres) + persistWorkflow (2 fases)
│  ├─ server/      # API Express (proxy/uniforme por adapter + persistência)
│  └─ cli/         # ferramentas (config:check, ping, catalog, workflows, inspect-db)
└─ web/            # editor dual-view React+Vite+X6+Monaco
```

## Fases

### Fase 1 — Fundação ✅ (entregue)

- [x] Configuração por ambiente (banco, rotas, auth) validada por Zod.
- [x] `MaestroClient` (catálogos, workflows, transações) + auth (token / serviceToken).
- [x] `Adapter` + `WorkflowAdapter` (validação estática do contrato WorkflowData).
- [x] Backend Express (API uniforme) + registro de adapters.
- [x] CLI: `config:check`, `ping`, `catalog`, `workflows`.

### Fase 2 — Editor dual-view (workflow) ✅ (entregue)

- [x] App web (Vite + React + Ant Design) com proxy para o backend.
- [x] Página Ambientes: edição da config (maestro/auth/banco) + salvar + ping.
- [x] Seletor de ambiente (DEV/PROD) no topo, com indicador de conexão (ping).
- [x] Página Workflows: listar, novo, editar.
- [x] Paleta de blocos a partir do catálogo (agrupada por `category`, com busca).
- [x] Canvas X6: nós, ligar arestas por portas (saída→entrada), seleção, remoção.
- [x] Formulário lateral por nó **gerado do schema** (`EntriesDescription`):
      inputs, dropdowns (`options`), boolean (switch), defaults, obrigatoriedade.
- [x] Visão Monaco do JSON sincronizada (fonte da verdade = JSON).
- [x] Painel de validação (erros/avisos do `WorkflowAdapter.validate`) + Publicar.

### Fase 2.1 — Ambientes livres ✅ (entregue)

- [x] Cadastrar/remover/renomear ambientes (sem DEV/PROD fixo), nomes livres.
- [x] Flag explícita `isProduction` por ambiente (substitui regex de nome).
- [x] Opção `maestro.insecureTLS` (HTTPS por IP / cert auto-assinado).

### Fase 2.2 — Mecanismos de dev ✅ (entregue)

- [x] Busca de workflows na listagem.
- [x] Editor de código estilo VSCode (Monaco) para parâmetros de código
      (lua/json/html/sql/js/ts/...), com expandir em tela cheia.

### Fase 3 — Persistência Opção C (banco + Maestro) ✅ (entregue)

> Descoberta: publicar no Maestro é só runtime (Redis). A fonte da verdade é o
> Postgres do Studio. Persistir = escrita dupla (banco → Maestro).

- [x] Engenharia reversa do formato visual X6 do Studio (shapes/ports/edges).
- [x] Serializador `workflowToStudioTriple` (workflow → nodes/edges/workflow fiel).
- [x] `StudioDb` (Postgres): upsert/delete nas tabelas vivas `workflowstudio` +
      `workflowdatastudio` (transação, FK, citext, uuid).
- [x] `saveWorkflow` em 2 fases (banco → Maestro) e `deleteWorkflow` (banco + Maestro).
- [x] Editor: seletor de Sistema (34) + tipo, "Salvar e publicar", "Excluir",
      carregar do banco ao editar (sistema + posições), posições do canvas.
- [x] Lista de Workflows com ação excluir.
- [x] Verificado E2E no ambiente real (criar/atualizar/deploy/deletar, baseline intacto).

### Fase 4 — Evoluções possíveis (futuro)

- [ ] Dry-run (`POST /Transaction/New`) + leitura do resultado.
- [ ] Diff entre ambientes antes de publicar.
- [ ] Versionamento git do JSON (salvar/abrir arquivos locais).
- [ ] Autocomplete/IntelliSense Lua com bindings da plataforma.
- [ ] Novos adapters: `ExecutableAdapter` (zip → `PUT /Executables/Executable`),
      `NotifierAdapter`, `ValidationAdapter`, `SystemAdapter` (ExportImportEngine).

## Notas técnicas

1. **`GET /AllExecutables`** — formato confirmado com o Maestro real (bate com
   `src/types/catalog.ts`). `executable.type`: `activity` (52), `gateway` (Comparer),
   `comment` (Info).
2. **Troca de service token** — configurável via env `SERVICE_TOKEN_EXCHANGE_PATH`
   (default `/api/v1/auth/service-token`).
3. **Banco (Postgres do Studio)** — tabelas vivas minúsculas `workflowstudio` /
   `workflowdatastudio` (as PascalCase são legado). Colunas `citext`, PK `uuid`,
   `name` UNIQUE, FK `systemstudioid` → `systemstudio`. `platformId` =
   `workflow-{maestro|consolidator}-1.0-{name minúsculo}`.
4. **Shapes (Opção C)** — `Begin`→circle-begin; `type gateway`→diamond; `type comment`→
   comment; sub-workflow→workflow-component; senão rect-component.
5. **CLI de inspeção** — `src/cli/inspect-db.ts` e `inspect-db2.ts` (somente leitura).
