import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Radio,
  Row,
  Select,
  Space,
  Switch,
  Tabs,
  Tag,
  Typography,
  App as AntApp,
} from 'antd';
import { SaveOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { Api } from '../api/client';
import { useEnv } from '../state/EnvContext';
import type { EnvironmentConfig, EnvironmentsFile } from '../types';

const { Title, Paragraph, Text } = Typography;

/** Normaliza um identificador para ser seguro em rotas (sem espaco/acento/barra). */
function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

function newEnvironment(label: string): EnvironmentConfig {
  return {
    label,
    description: '',
    isProduction: false,
    maestro: { baseUrl: 'https://', apiVersion: '1.0', insecureTLS: false },
    auth: { mode: 'token', token: '', authApiUrl: '', serviceToken: '' },
    database: {
      dialect: 'mssql',
      host: '',
      port: 1433,
      database: '',
      username: '',
      password: '',
    },
  };
}

export default function EnvironmentsPage() {
  const { config, reload, selectedEnv } = useEnv();
  const { message } = AntApp.useApp();
  const [draft, setDraft] = useState<EnvironmentsFile | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState(selectedEnv);

  useEffect(() => {
    if (config) setDraft(structuredClone(config));
  }, [config]);

  if (!draft) return null;

  const keys = Object.keys(draft.environments);

  function update(envKey: string, patch: Partial<EnvironmentConfig>) {
    setDraft((d) => {
      if (!d) return d;
      const next = structuredClone(d);
      next.environments[envKey] = { ...next.environments[envKey], ...patch };
      return next;
    });
  }

  function addEnvironment() {
    setDraft((d) => {
      if (!d) return d;
      const next = structuredClone(d);
      let key = 'ambiente';
      let i = 1;
      while (next.environments[key]) key = `ambiente_${++i}`;
      next.environments[key] = newEnvironment(`Novo ambiente ${i > 1 ? i : ''}`.trim());
      setActiveTab(key);
      return next;
    });
  }

  function removeEnvironment(envKey: string) {
    setDraft((d) => {
      if (!d) return d;
      if (Object.keys(d.environments).length <= 1) {
        message.warning('E necessario ao menos um ambiente.');
        return d;
      }
      const next = structuredClone(d);
      delete next.environments[envKey];
      const remaining = Object.keys(next.environments);
      if (next.activeEnvironment === envKey) next.activeEnvironment = remaining[0];
      if (activeTab === envKey) setActiveTab(remaining[0]);
      return next;
    });
  }

  /** Renomeia o identificador (chave) preservando a ordem das abas. */
  function renameEnvironment(oldKey: string, rawNewKey: string) {
    const newKey = slugify(rawNewKey);
    if (!newKey || newKey === oldKey) return;
    setDraft((d) => {
      if (!d) return d;
      if (d.environments[newKey]) {
        message.error(`Ja existe um ambiente com identificador "${newKey}".`);
        return d;
      }
      const next = structuredClone(d);
      const rebuilt: Record<string, EnvironmentConfig> = {};
      for (const [k, v] of Object.entries(next.environments)) {
        rebuilt[k === oldKey ? newKey : k] = v;
      }
      next.environments = rebuilt;
      if (next.activeEnvironment === oldKey) next.activeEnvironment = newKey;
      setActiveTab((t) => (t === oldKey ? newKey : t));
      return next;
    });
  }

  async function save() {
    setSaving(true);
    try {
      await Api.saveConfig(draft!);
      message.success('Configuracao salva em config/environments.json');
      await reload();
    } catch (e: any) {
      message.error(e?.response?.data?.error ?? e?.message ?? 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  async function ping(envKey: string) {
    const r = await Api.ping(envKey);
    if (r.ok) message.success(`OK: ${r.executableCount} executaveis`);
    else message.error(r.error ?? 'Falha');
  }

  return (
    <div style={{ maxWidth: 900 }}>
      <Title level={3}>Ambientes</Title>
      <Paragraph type="secondary">
        Cadastre quantos ambientes quiser, com o nome que preferir. Configure a rota do
        Maestro, a autenticacao e o banco de cada um. Os dados sao gravados em{' '}
        <code>config/environments.json</code> (fora do git).
      </Paragraph>

      <Card size="small" style={{ marginBottom: 16 }} title="Ambiente ativo (padrao ao abrir)">
        <Select
          value={draft.activeEnvironment}
          style={{ width: 320 }}
          onChange={(v) => setDraft((d) => (d ? { ...d, activeEnvironment: v } : d))}
          options={keys.map((k) => ({
            value: k,
            label: `${draft.environments[k].label} (${k})`,
          }))}
        />
      </Card>

      <Tabs
        type="editable-card"
        activeKey={activeTab}
        onChange={setActiveTab}
        onEdit={(targetKey, action) => {
          if (action === 'add') addEnvironment();
          else if (action === 'remove') removeEnvironment(targetKey as string);
        }}
        addIcon={<span>+ Adicionar ambiente</span>}
        items={keys.map((key) => {
          const env = draft.environments[key];
          return {
            key,
            closable: keys.length > 1,
            label: (
              <span>
                {env.label || key}
                {env.isProduction && <Tag color="orange" style={{ marginLeft: 6 }}>PROD</Tag>}
              </span>
            ),
            children: (
              <EnvForm
                envKey={key}
                env={env}
                onChange={(patch) => update(key, patch)}
                onRename={(newKey) => renameEnvironment(key, newKey)}
                onPing={() => ping(key)}
              />
            ),
          };
        })}
      />

      <Divider />
      <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>
        Salvar configuracao
      </Button>
    </div>
  );
}

function EnvForm({
  envKey,
  env,
  onChange,
  onRename,
  onPing,
}: {
  envKey: string;
  env: EnvironmentConfig;
  onChange: (patch: Partial<EnvironmentConfig>) => void;
  onRename: (newKey: string) => void;
  onPing: () => void;
}) {
  const [idDraft, setIdDraft] = useState(envKey);
  useEffect(() => setIdDraft(envKey), [envKey]);

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      {env.isProduction && (
        <Alert
          type="warning"
          showIcon
          message="Ambiente de producao — publicar aqui exige confirmacao reforcada."
        />
      )}

      <Card size="small" title="Identificacao">
        <Row gutter={16}>
          <Col span={10}>
            <Form.Item label="Nome" tooltip="Nome livre exibido na interface.">
              <Input
                placeholder="Ex.: Cliente X - Homologacao"
                value={env.label}
                onChange={(e) => onChange({ label: e.target.value })}
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item
              label="Identificador"
              tooltip="Usado nas rotas internas. Sem espacos/acentos. Renomeia ao sair do campo."
            >
              <Input
                value={idDraft}
                onChange={(e) => setIdDraft(e.target.value)}
                onBlur={() => onRename(idDraft)}
                onPressEnter={() => onRename(idDraft)}
              />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item label="Producao" tooltip="Exige confirmacao reforcada ao publicar.">
              <Switch
                checked={Boolean(env.isProduction)}
                onChange={(v) => onChange({ isProduction: v })}
              />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item label="Descricao" style={{ marginBottom: 0 }}>
          <Input
            value={env.description}
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </Form.Item>
      </Card>

      <Card size="small" title="Maestro (rota da API)">
        <Row gutter={16}>
          <Col span={16}>
            <Form.Item label="Base URL" required>
              <Input
                placeholder="https://servidor:porta/maestro"
                value={env.maestro.baseUrl}
                onChange={(e) =>
                  onChange({ maestro: { ...env.maestro, baseUrl: e.target.value } })
                }
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Versao da API">
              <Input
                value={env.maestro.apiVersion}
                onChange={(e) =>
                  onChange({ maestro: { ...env.maestro, apiVersion: e.target.value } })
                }
              />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item
          label="Permitir TLS inseguro (certificado auto-assinado ou por IP)"
          tooltip="Marque quando o Maestro responde HTTPS num IP sem certificado valido (ex.: https://18.x.x.x:445)."
        >
          <Switch
            checked={Boolean(env.maestro.insecureTLS)}
            onChange={(v) => onChange({ maestro: { ...env.maestro, insecureTLS: v } })}
          />
        </Form.Item>
        <Button icon={<ThunderboltOutlined />} onClick={onPing}>
          Testar conexao
        </Button>
      </Card>

      <Card size="small" title="Autenticacao">
        <Form.Item label="Modo">
          <Radio.Group
            value={env.auth.mode}
            onChange={(e) => onChange({ auth: { ...env.auth, mode: e.target.value } })}
          >
            <Radio.Button value="token">Token direto</Radio.Button>
            <Radio.Button value="serviceToken">Service token</Radio.Button>
            <Radio.Button value="none">Sem auth</Radio.Button>
          </Radio.Group>
        </Form.Item>

        {env.auth.mode === 'token' && (
          <Form.Item label="Bearer token">
            <Input.Password
              value={env.auth.token}
              onChange={(e) => onChange({ auth: { ...env.auth, token: e.target.value } })}
            />
          </Form.Item>
        )}

        {env.auth.mode === 'serviceToken' && (
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="Service token">
                <Input.Password
                  value={env.auth.serviceToken}
                  onChange={(e) =>
                    onChange({ auth: { ...env.auth, serviceToken: e.target.value } })
                  }
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="Auth API URL">
                <Input
                  placeholder="https://auth..."
                  value={env.auth.authApiUrl}
                  onChange={(e) =>
                    onChange({ auth: { ...env.auth, authApiUrl: e.target.value } })
                  }
                />
              </Form.Item>
            </Col>
          </Row>
        )}
      </Card>

      <Card size="small" title="Banco de dados (opcional)">
        <Row gutter={16}>
          <Col span={6}>
            <Form.Item label="Dialeto">
              <Select
                value={env.database?.dialect ?? 'mssql'}
                onChange={(v) => onChange({ database: { ...defaultDb(env), dialect: v } })}
                options={['mssql', 'postgres', 'mysql', 'sqlite'].map((d) => ({
                  value: d,
                  label: d,
                }))}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item label="Host">
              <Input
                value={env.database?.host}
                onChange={(e) =>
                  onChange({ database: { ...defaultDb(env), host: e.target.value } })
                }
              />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item label="Porta">
              <InputNumber
                style={{ width: '100%' }}
                value={env.database?.port}
                onChange={(v) => onChange({ database: { ...defaultDb(env), port: Number(v) } })}
              />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={16}>
          <Col span={8}>
            <Form.Item label="Database">
              <Input
                value={env.database?.database}
                onChange={(e) =>
                  onChange({ database: { ...defaultDb(env), database: e.target.value } })
                }
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Usuario">
              <Input
                value={env.database?.username}
                onChange={(e) =>
                  onChange({ database: { ...defaultDb(env), username: e.target.value } })
                }
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item label="Senha">
              <Input.Password
                value={env.database?.password}
                onChange={(e) =>
                  onChange({ database: { ...defaultDb(env), password: e.target.value } })
                }
              />
            </Form.Item>
          </Col>
        </Row>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Identificador atual: <Text code>{envKey}</Text>
        </Text>
      </Card>
    </Space>
  );
}

function defaultDb(env: EnvironmentConfig) {
  return (
    env.database ?? {
      dialect: 'mssql' as const,
      host: '',
      port: 1433,
      database: '',
      username: '',
      password: '',
    }
  );
}
