/**
 * CLI de apoio ao DevPlataforma.
 *
 *   npm run config:check            valida config/environments.json
 *   npm run ping -- --env dev       testa conexao com o Maestro do ambiente
 *   npm run catalog -- --env dev    lista os executaveis do ambiente
 *   npm run workflows -- --env dev  lista os workflows do ambiente
 */
import { getEnvironment, listEnvironments, loadConfig, redactEnvironment } from '../config/loadConfig.js';
import { MaestroClient } from '../maestro/MaestroClient.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const cmd = process.argv[2];
  const env = arg('env');

  switch (cmd) {
    case 'config:check': {
      const file = loadConfig();
      console.log(`OK. Ambiente ativo: ${file.activeEnvironment}`);
      console.log(`Ambientes: ${listEnvironments().join(', ')}\n`);
      for (const [name, cfg] of Object.entries(file.environments)) {
        console.log(`[${name}] ${cfg.label}`);
        console.log(JSON.stringify(redactEnvironment(cfg), null, 2));
        console.log('');
      }
      break;
    }
    case 'ping': {
      const { name, config } = getEnvironment(env);
      console.log(`Pingando Maestro do ambiente "${name}" (${config.maestro.baseUrl})...`);
      const r = await new MaestroClient(config).ping();
      if (r.ok) console.log(`OK. ${r.executableCount} executaveis disponiveis.`);
      else console.error(`FALHOU: ${r.error}`);
      process.exit(r.ok ? 0 : 1);
      break;
    }
    case 'catalog': {
      const { name, config } = getEnvironment(env);
      console.log(`Catalogo de executaveis do ambiente "${name}":\n`);
      const list = await new MaestroClient(config).getExecutables();
      for (const e of list) {
        const entries = e.entriesDescription ? Object.keys(e.entriesDescription).length : 0;
        console.log(`  - ${e.code.padEnd(20)} [${e.category}]  ${entries} parametros`);
      }
      console.log(`\nTotal: ${list.length} executaveis.`);
      break;
    }
    case 'workflows': {
      const { name, config } = getEnvironment(env);
      console.log(`Workflows do ambiente "${name}":\n`);
      const list = await new MaestroClient(config).getWorkflows();
      for (const w of list) console.log(`  - ${w.code}  (${w.nodes?.length ?? 0} nos)`);
      console.log(`\nTotal: ${list.length} workflows.`);
      break;
    }
    default:
      console.log('Comandos: config:check | ping | catalog | workflows');
      console.log('Use --env <nome> para escolher o ambiente (default: activeEnvironment).');
  }
}

main().catch((e) => {
  console.error(`\nErro: ${e.message}`);
  process.exit(1);
});
