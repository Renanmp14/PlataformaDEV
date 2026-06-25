# DevPlataforma

Workbench de desenvolvimento **externo** à Plataforma SKA. Permite **montar, validar e
publicar** artefatos (a começar por **workflows**) e enviá-los **via rotas** para o
ambiente final (DEV ou PROD) — **sem rodar o Maestro localmente**.

Os blocos (executáveis), notifiers e validações são lidos do **catálogo real** do
Maestro, então a paleta está sempre em sincronia com a plataforma.

📄 Veja `docs/CONVERSA-ARQUITETURA.md` (decisões e contexto) e `docs/PLANO-TECNICO.md`
(fases e estrutura).

## Pré-requisitos

- Node 20+ (testado em Node 24).
- Acesso de rede a um Maestro WebAPI (DEV e/ou PROD) e um token válido.

## Configuração (o "local de configuração")

Toda informação própria de cada ambiente fica em **`config/environments.json`**:
rota do Maestro, autenticação e banco. Comece pelo exemplo:

```bash
cp config/environments.example.json config/environments.json
```

Edite e preencha, por ambiente:

```jsonc
{
  "activeEnvironment": "dev",
  "environments": {
    "dev": {
      "maestro":  { "baseUrl": "http://localhost:5290", "apiVersion": "1.0" },
      "auth":     { "mode": "token", "token": "SEU_TOKEN_DEV" },
      "database": { "dialect": "mssql", "host": "localhost", "port": 1433,
                    "database": "studio_dev", "username": "sa", "password": "..." }
    },
    "prod": {
      "maestro":  { "baseUrl": "https://maestro.suaempresa.com" },
      "auth":     { "mode": "serviceToken", "serviceToken": "...",
                    "authApiUrl": "https://auth.suaempresa.com" },
      "database": { "...": "..." }
    }
  }
}
```

> `config/environments.json` está no `.gitignore` — **nunca** vai pro git (tem segredos).

**Autenticação** (`auth.mode`):
- `token` — usa `auth.token` direto como Bearer.
- `serviceToken` — troca `auth.serviceToken` por um Bearer em `auth.authApiUrl`
  (mesma estratégia do `studio-replication`).
- `none` — sem auth (ambiente local aberto).

## Uso

```bash
npm install

npm run config:check               # valida a config e mostra os ambientes (segredos mascarados)
npm run ping -- --env dev          # testa conexão com o Maestro do ambiente
npm run catalog -- --env dev       # lista os executáveis disponíveis (a paleta)
npm run workflows -- --env dev     # lista os workflows do ambiente

npm run dev                        # sobe a API (backend proxy) em http://localhost:5180
```

## API do backend (Fase 1)

| Método | Rota | Função |
|--------|------|--------|
| GET | `/api/environments` | Ambientes configurados (segredos mascarados) |
| GET | `/api/environments/:env/ping` | Testa conexão com o Maestro |
| GET | `/api/kinds` | Tipos de artefato disponíveis (adapters) |
| GET | `/api/:env/:kind/catalog` | Catálogo para montar a paleta |
| GET | `/api/:env/:kind` | Lista os artefatos do ambiente |
| POST | `/api/:env/:kind/validate` | Valida um artefato localmente |
| POST | `/api/:env/:kind/publish` | Valida e publica (PUT no Maestro) |

`:kind` hoje = `workflow`. Novos "lugares de desenvolvimento" entram como novos adapters
em `src/adapters/`.

## Interface (web)

A interface roda separada do backend (Vite + React + Ant Design + AntV X6 + Monaco) e
fala com a API por proxy. Ela permite **configurar os ambientes**, **listar/editar
workflows** e o **editor com duas visões** (visual + código).

Suba os dois (em terminais separados, a partir da raiz do projeto):

```powershell
# Terminal 1 — backend (API) em http://localhost:5180
npm run dev

# Terminal 2 — interface em http://localhost:5173
npm run web:install   # so na primeira vez
npm run web:dev
```

Abra **http://localhost:5173**. Telas:

- **Ambientes** — configure rota do Maestro, autenticação e banco de cada ambiente
  (DEV/PROD) e salve direto em `config/environments.json`. Botão "Testar conexão".
- **Workflows** — lista os workflows do ambiente selecionado; "Novo" ou "Editar".
- **Editor** — paleta de blocos (do catálogo real), canvas visual (X6) com ligação por
  portas, formulário de nó gerado do schema, visão **Código** (Monaco/JSON) sincronizada,
  botões **Validar** e **Publicar** (PUT no Maestro do ambiente escolhido).

O seletor de ambiente fica no topo direito; ambientes com "prod" no nome ganham aviso.

## Estado

- **Fase 1 (fundação)** ✅ — config, cliente Maestro, adapter de workflow, backend, CLI.
- **Fase 2 (editor dual-view)** ✅ — interface web com Ambientes, Workflows e editor
  visual+código.

Próximo: ciclo de publicação avançado (dry-run, diff DEV↔PROD) e novos adapters.
Veja `docs/PLANO-TECNICO.md`.
