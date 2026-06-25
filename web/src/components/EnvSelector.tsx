import { useState } from 'react';
import { Badge, Button, Select, Space, Tooltip, App as AntApp } from 'antd';
import { ThunderboltOutlined } from '@ant-design/icons';
import { useEnv } from '../state/EnvContext';
import { Api } from '../api/client';

export default function EnvSelector() {
  const { config, selectedEnv, setSelectedEnv, isProduction } = useEnv();
  const { message } = AntApp.useApp();
  const [pinging, setPinging] = useState(false);
  const [status, setStatus] = useState<'success' | 'error' | 'default'>('default');

  if (!config) return null;

  const isProd = isProduction(selectedEnv);

  async function testConnection() {
    setPinging(true);
    try {
      const r = await Api.ping(selectedEnv);
      if (r.ok) {
        setStatus('success');
        message.success(`Conectado: ${r.executableCount} executaveis disponiveis`);
      } else {
        setStatus('error');
        message.error(r.error ?? 'Falha na conexao');
      }
    } catch (e: any) {
      setStatus('error');
      message.error(e?.message ?? 'Falha na conexao');
    } finally {
      setPinging(false);
    }
  }

  return (
    <Space>
      <Badge status={status} />
      <Select
        value={selectedEnv}
        onChange={(v) => {
          setSelectedEnv(v);
          setStatus('default');
        }}
        style={{ width: 200 }}
        status={isProd ? 'warning' : undefined}
        options={Object.entries(config.environments).map(([key, env]) => ({
          value: key,
          label: `${env.label} (${key})`,
        }))}
      />
      {isProd && (
        <Tooltip title="Voce esta apontando para PRODUCAO">
          <span style={{ color: '#fa8c16', fontWeight: 600 }}>PROD</span>
        </Tooltip>
      )}
      <Button
        icon={<ThunderboltOutlined />}
        loading={pinging}
        onClick={testConnection}
      >
        Testar
      </Button>
    </Space>
  );
}
