# DevPlataforma — Registro Completo da Conversa e Arquitetura

> Histórico integral do design e da construção da DevPlataforma, entre o Renan e o
> assistente (Claude Code). Documento vivo, em ordem cronológica.
> Data de referência: 2026-06-24.

---

## Índice

1. [Objetivo](#1-objetivo)
2. [Entendimento da Plataforma SKA](#2-entendimento-da-plataforma-ska)
3. [A ideia: uma plataforma de desenvolvimento externa](#3-a-ideia-uma-plataforma-de-desenvolvimento-externa)
4. [A descoberta-chave: o Maestro é simétrico](#4-a-descoberta-chave-o-maestro-é-simétrico)
5. [Decisões de arquitetura](#5-decisões-de-arquitetura)
6. [Construção — Fase 1 (fundação/backend)](#6-construção--fase-1-fundaçãobackend)
7. [Construção — Fase 2 (interface)](#7-construção--fase-2-interface)
8. [Conexão real e descobertas de rede/TLS](#8-conexão-real-e-descobertas-de-redetls)
9. [Ajustes: busca e editor de código](#9-ajustes-busca-e-editor-de-código)
10. [Ambientes livres (sem DEV/PROD fixo)](#10-ambientes-livres-sem-devprod-fixo)
11. [O problema estrutural: runtime vs. fonte da verdade](#11-o-problema-estrutural-runtime-vs-fonte-da-verdade)
12. [Investigação do banco](#12-investigação-do-banco)
13. [Opção C: fidelidade visual total](#13-opção-c-fidelidade-visual-total)
14. [Persistência completa: salvar, criar e deletar](#14-persistência-completa-salvar-criar-e-deletar)
15. [Estado final e como usar](#15-estado-final-e-como-usar)

---

## 1. Objetivo

Criar uma **plataforma de desenvolvimento externa** à Plataforma SKA, focada no
desenvolvedor, que permita **montar, validar e publicar** artefatos (a começar por
**workflows**) e enviá-los **via rotas** para o ambiente final — sem precisar rodar o
Maestro localmente.

> "Ter uma aplicação externa à plataforma, com as mesmas funções, só que focada para
> o desenvolvedor. Um ambiente para desenvolver workflow, tendo os mesmos executáveis.
> Depois de desenvolver o fluxo, enviaria via rotas para o lugar final (banco, swagger
> e demais lugares)."

Requisitos confirmados ao longo da conversa:

1. **Sem Maestro local.** Só montar + validar + publicar (ver, criar, editar, subir).
2. **Editor com duas visões** (visual + código) e mecanismos que ajudem a desenvolver.
3. **Catálogo real** dos executáveis (mesmos blocos da plataforma).
4. **Extensível**: workflow é a 1ª etapa; outros "lugares de desenvolvimento" depois.
5. **Configuração por ambiente** num único lugar (banco, rotas, token).
6. **Ambientes livres** (vários, com nomes próprios — sem ficar preso a DEV/PROD).
7. **Persistência real**: salvar no banco (fonte da verdade) + deploy no Maestro.
8. **Fidelidade visual**: o workflow tem que abrir bonito no editor do Studio real.
9. **Criar e deletar** workflows, além de editar.

---

## 2. Entendimento da Plataforma SKA

A plataforma vive em `Documents/_SKAPLATAFORMA` e tem dois repositórios:

| Repo | Stack | Papel |
|------|-------|-------|
| **Orchestra** | .NET 8 (C#) | Motor de execução (Maestro) — roda os workflows |
| **Studio** | Monorepo pnpm (TypeScript) | Ferramenta de criação low-code |

### Motor de workflow (Maestro / SKA.Processor)

Um workflow é um **grafo**: `Nodes` (nós) + `Edges` (arestas) + `Context`. Cada nó
referencia um **Executable** (bloco reutilizável). Os blocos são os projetos
`Processor.Executable.*` (Begin, Calc, Comparer, Iterator, Rest, LuaScript, Notifier,
Timer, Twin, DBCRUD, Email, ...).

Cada executável declara seus parâmetros no construtor via `EntriesDescription`
(ex.: `Processor.Executable.Calc/Calc.cs`):

```csharp
EntriesDescription["OPERATION"] = new DataDescriptor {
  Code = "operation",
  Description = "Operation to compare INPUT1 to INPUT2 (+, -, /, ^).",
  Type = new TypeDescriptor(SupportedTypes.String)
};
```

E expõe metadados: `Code`, `Icon` (Tabler icons), `Label`, `Category`, `type`.

### Studio (monorepo)

- `studio-app` — UI builder React+Vite (AntV X6, Monaco, Ant Design).
- `studio-framework` — runtime/engine que executa os sistemas construídos.
- `studio-service` — ORM dinâmico (cria tabelas sob demanda, metadata-driven).
- `studio-bff`, `studio-auth-api/app`, `studio-fileService`, `studio-notification`,
  `studio-replication`.
- packages `@skaplatform/*`: grpc-clients, rest-clients, cache, client-msg-broker,
  studio-commons, eslint.

---

## 3. A ideia: uma plataforma de desenvolvimento externa

A conversa começou explorando se daria para ter uma plataforma de desenvolvimento que
roda local e, ao criar algo, espelha para a plataforma real. Refinou-se para algo mais
concreto: uma ferramenta focada no **desenvolvimento de workflows**, com os mesmos
executáveis, que depois envia o fluxo por rotas para o destino (banco, Maestro).

---

## 4. A descoberta-chave: o Maestro é simétrico

O `Maestro.WebAPI` expõe, para cada área de desenvolvimento, o tripé
**catálogo (GET) + publicação (PUT) + execução (POST)**:

```
CATÁLOGO (montar paleta)         PUBLICAR (subir)               TESTAR (sem Maestro local)
──────────────────────────       ─────────────────────────     ──────────────────────────
GET /Executables/AllExecutables  PUT /Workflow/Workflow          POST /Transaction/New
GET /Notifiers/AllNotifiers      PUT /Executables/Executable     POST /Transaction/NewAsync
GET /Validations/AllValidations  PUT /Notifiers/Notifiers        POST /Gateway/Run
                                 PUT /Validations/Validations    GET  /Transaction/{id}
```

Consequências:

- **Não precisamos reimplementar os executáveis** — o app puxa o catálogo e monta a
  paleta + os formulários de cada nó automaticamente.
- **"Validar" pode ser um dry-run real** no ambiente.
- **Publicar é um PUT.** O mesmo PUT apontando para outra URL promove o fluxo.

### Contrato do workflow (formato Maestro)

Espelha `SKA.Processor.CodeAPI/WorkflowData.cs`:

```jsonc
{
  "code": "SendEmail",
  "notifiers": ["Console"],
  "nodes": [
    { "code": "A", "executable": "SendEmail", "entryBindings": { "SUBJECT": "..." } },
    { "code": "B", "executable": "SendEmail", "entryBindings": { },
      "edges": [ { "sourceNode": "A" } ] }
  ]
}
```

Arestas suportam **condições** (`executeConditions` com `andConditions`/`orConditions`).

---

## 5. Decisões de arquitetura

1. **O JSON `WorkflowData` é a fonte da verdade do editor.** O grafo visual (X6) é uma
   projeção; as duas visões editam o mesmo modelo.
2. **Arquitetura de adapters.** A casca (config, ambientes, UI) é comum; cada "lugar de
   desenvolvimento" é um adapter (buscar catálogo, listar, validar, publicar). Workflow
   é o primeiro.
3. **Backend Node como proxy seguro.** Guarda tokens no servidor, resolve CORS.
4. **Configuração por ambiente** em `config/environments.json`.

```
┌─────────────────────────────────────────────────────────┐
│                  DEV PLATAFORMA (local)                   │
│   Casca comum: env manager · listar/editar/validar/       │
│                publicar                                    │
│   Adapters: [✓ Workflow]  [ Executable ] [ Notifier ] ... │
└─────────────────────────────────────────────────────────┘
        │ catálogo (GET)   │ publicar (PUT)   │ testar (POST)
        ▼                  ▼                  ▼
                   MAESTRO (ambiente escolhido)
```

---

## 6. Construção — Fase 1 (fundação/backend)

Stack: TypeScript (Node 22+), Express (proxy), Zod (validação), Axios.

Entregue e verificado (typecheck + boot):

- **Config por ambiente** (`config/environments.json`, validado por Zod): rota do
  Maestro, autenticação (token / serviceToken) e banco. `.gitignored`.
- **`MaestroClient`** — catálogos, workflows, execução; auth (token ou troca de
  serviceToken).
- **`Adapter` + `WorkflowAdapter`** — validação estática do contrato WorkflowData.
- **Backend Express** + **CLI** (`config:check`, `ping`, `catalog`, `workflows`).

---

## 7. Construção — Fase 2 (interface)

App web (Vite + React + Ant Design + AntV X6 + Monaco), proxy `/api` → backend.

Telas:

- **Ambientes** — edita a config (maestro/auth/banco), salva em
  `config/environments.json` (via `PUT /api/config`), testa conexão.
- **Workflows** — lista do ambiente; Novo / Editar.
- **Editor dual-view** — paleta do catálogo, canvas X6 (ligação por portas), formulário
  de nó **gerado do schema** (`EntriesDescription`), visão Monaco do JSON sincronizada,
  Validar e Publicar.

---

## 8. Conexão real e descobertas de rede/TLS

Ao apontar para o Maestro real do Renan
(`https://18.223.72.74:445/maestro/swagger/index.html`):

- A URL tem o prefixo **`/maestro`** → `baseUrl = https://18.223.72.74:445/maestro`.
- É **HTTPS na porta 445** (o swagger diz `http://`, mas o servidor é HTTPS).
- O certificado é **por IP, inválido** → o Node/axios rejeita. Foi adicionada a opção
  **`maestro.insecureTLS`** (https.Agent com `rejectUnauthorized:false`) + toggle na UI.

Resultado: **54 executáveis** e **208 workflows** carregados. O formato real do
`AllExecutables` **bate com os tipos** (`entriesDescription`/`DataDescriptor`/
`generatedDataTypes`). Categorias reais: script, integrations, operation, cycles,
digitalTwin, execution, hierarchy, entityManagement, process.

---

## 9. Ajustes: busca e editor de código

1. **Busca de workflows** na listagem (filtra por code/platformId).
2. **Editor de código estilo VSCode (Monaco)** quando o parâmetro é do tipo código.
   Detecção pelo `type.name` do catálogo: `lua` (LuaScript.SCRIPT), `json`, `html`
   (+ sql/js/ts/csharp/python/xml/css/yaml preparados). Tema escuro, syntax
   highlighting e botão de **expandir em tela cheia**. JSON guardado como objeto quando
   válido.

---

## 10. Ambientes livres (sem DEV/PROD fixo)

Removida a classificação fixa DEV/PROD. Agora:

- **Cadastrar quantos ambientes quiser**, com **nomes livres** (label) + identificador
  (slug) editável.
- **Remover** ambientes (protege o último).
- **Flag explícita `isProduction`** por ambiente (substitui o regex `/prod/i`): quando
  ligada, aba ganha tag PROD, seletor avisa, e o publish pede confirmação reforçada.
- `EnvContext` expõe `isProduction(env)`.

---

## 11. O problema estrutural: runtime vs. fonte da verdade

O Renan notou: ao publicar, a alteração ia para o **ambiente (Maestro)** mas **não para
o banco**.

Investigação confirmou: o `PUT /Workflow/Workflow` faz
`_workflowStorage.Store(...)` → `_json.Set(platformId, workflow)` no **Redis**. Isso é
só **deploy/runtime**. A **fonte da verdade é o Postgres do Studio**. O código do Studio
(`WorkflowStudioImport.ts`) mostra que salvar um workflow é uma **escrita dupla**:

```
1. BANCO (fonte da verdade)          2. MAESTRO (runtime)
   tabela WorkflowStudio       +        storeWorkflow → Redis
   tabela WorkflowDataStudio
```

A DevPlataforma fazia só a etapa 2. Decisão: implementar a etapa 1 (banco) e fazer o
publish em **2 fases** (banco → Maestro). O Renan optou por **Postgres direto** (não tem
acesso ao studio-service por HTTP).

---

## 12. Investigação do banco

> Pedido do Renan: entender e validar a escrita no banco **antes** de implementar.

Limitação do ambiente: a sandbox da sessão só faz HTTP(S) por proxy; conexões TCP cruas
(Postgres) ficavam bloqueadas. Após uma queda momentânea de conexão do Renan, o acesso
funcionou.

Banco: `postgres @ 18.218.187.125:5432`, db `Studio`.

**Descoberta crítica — tabelas duplicadas:**

| Tabela | PK | Linhas | systemId | Atualização | Veredito |
|--------|----|--------|----------|-------------|----------|
| `WorkflowStudio` (PascalCase) | int serial | 13 | ❌ | Jul/2025 | **Legado morto** |
| `workflowstudio` (lowercase) | **uuid** | **173** | ✅ FK | **Jun/2026** | **VIVA ✅** |

As tabelas vivas são as **minúsculas** (`workflowstudio` + `workflowdatastudio`):

- `workflowstudio`: `workflowstudioid` (uuid PK), `name` (**UNIQUE**), `caption`,
  `createdat`/`updatedat`, `platformid`, `type` (0=Maestro/1=Consolidator),
  `systemstudioid` (**FK → systemstudio**). Colunas texto = `citext`.
- `workflowdatastudio`: `workflowstudioid` (FK, **1:1**), `nodes`, `edges`, `workflow`.

34 sistemas em `systemstudio`. `platformId` = `workflow-{maestro|consolidator}-1.0-{name}`
(minúsculo).

**Capacidade de escrita validada** com `BEGIN`/`INSERT` nas 2 tabelas/`ROLLBACK` —
banco intacto (173 → 173).

---

## 13. Opção C: fidelidade visual total

O banco guarda **3 representações**:

| Campo | O que é | Quem produz |
|-------|---------|-------------|
| `workflow` | JSON do Maestro (o que executa) | nosso editor já gera |
| `nodes` | grafo visual X6 (posições, shapes, portas) | formato próprio do Studio |
| `edges` | arestas X6 | formato próprio do Studio |

O Renan escolheu a **Opção C** (reproduzir o `nodes`/`edges` fielmente, para abrir
perfeito no Studio).

**Engenharia reversa** (cruzando `studio-app/.../flowchart/FlowchartContent.tsx` +
amostras reais):

- `nodes`/`edges` = `graph.toJSON()` do X6.
- **Shape por papel** (confirmado no catálogo ao vivo):
  ```
  executable == 'Begin'        → circle-begin-component  (id = "Begin")
  executable.type == 'gateway' → diamond-component       (só Comparer)
  executable.type == 'comment' → comment-component       (só Info)
  nó referencia sub-workflow    → workflow-component
  senão (type 'activity')       → rect-component
  ```
- Vínculos: `node.id` ↔ `edge.source/target.cell`; `node.label` == `workflow.node.code`;
  `node.name` == executável.
- Constantes exatas: ports (4 grupos top/right/bottom/left com UUID), `rectAttr`
  (`#ECEFF4`/`#D7DCE4`), sizes por shape, cores (warning/lightPink/colorPrimary),
  ícones do catálogo.

**Serializador** `src/studio/workflowToStudio.ts` (`workflowToStudioTriple`) — converte
um WorkflowData na tripla `nodes`/`edges`/`workflow`. Verificado: shapes corretos, ids
consistentes, arestas válidas (inclusive comment sem portas), `label`==`code`.

---

## 14. Persistência completa: salvar, criar e deletar

> Aprovação do Renan: salvar no banco e depois atualizar o Maestro; e ter capacidade de
> criar fluxos novos e deletar.

**Backend:**

- `src/studio/studioDb.ts` (`StudioDb`): `listSystems`, `listWorkflows`,
  `getWorkflowByName`, `upsertWorkflow` (insert/update por `name`, em transação),
  `deleteWorkflow` (limpa tags + data + metadados), `buildPlatformId`.
- `src/studio/persistWorkflow.ts`: `saveWorkflow` (2 fases: banco → Maestro),
  `deleteWorkflow` (banco + Maestro), `studioDbFor` (cache de pool por ambiente).
- Rotas (registradas **antes** das genéricas `/api/:env/:kind` para não colidir):
  `GET /api/:env/systems`, `/api/:env/workflows-db`, `/api/:env/workflow-db/:name`,
  `POST /api/:env/workflow/save`, `/api/:env/workflow/delete`.

**Frontend:**

- Editor com **seletor de Sistema** (34 sistemas) + **tipo** (Maestro/Consolidator),
  botões **"Salvar e publicar"** e **"Excluir"**.
- Ao editar existente, **carrega do banco** (sistema + posições + workflow).
- `GraphCanvas` reporta posições (`onPositionsChange`) e aceita `initialPositions`.
- Lista de Workflows com ação **excluir**.

**Teste E2E real (criar → verificar → deletar):**

```
SALVAR   → criado no banco (uuid) + deploy Maestro (deployed:true)
BANCO    → shapes: Inicio[circle-begin] calc1[rect] compara[diamond]
MAESTRO  → encontrou
DELETAR  → removido dos dois
baseline → 173 → 173 (nada deixado pra trás)
```

---

## 15. Estado final e como usar

**Concluído:**

- Fase 1 (fundação/backend) ✅
- Fase 2 (editor dual-view) ✅
- Conexão real + TLS inseguro ✅
- Busca + editor de código VSCode ✅
- Ambientes livres + flag de produção ✅
- Persistência Opção C (salvar/criar/deletar, 2 fases, fidelidade visual) ✅ — testado E2E

**Rodar:**

```powershell
cd "C:\Users\Renan Milech Pereira\Documents\_SKAPLATAFORMA\DevPlataforma"
npm install            # backend (1a vez)
npm run web:install    # frontend (1a vez)

# Terminal 1 — backend (API) em http://localhost:5180
npm run dev
# Terminal 2 — interface em http://localhost:5173
npm run web:dev
```

**Fluxo:** Ambientes (configurar rota/token/banco) → Workflows → Novo/Editar → montar o
fluxo → escolher o Sistema → **Salvar e publicar** (grava no Postgres e faz deploy no
Maestro).

**Próximos passos possíveis:** dry-run (`Transaction/New`), diff entre ambientes,
autocomplete Lua, novos adapters (Executable, Notifier, Validation, Sistema/Telas).
Detalhes em `PLANO-TECNICO.md`.
