import { useEffect, useMemo, useState } from 'react';
import { Button, Card, Empty, Input, Space, Table, Tag, Typography, App as AntApp } from 'antd';
import {
  PlusOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { Api } from '../api/client';
import { useEnv } from '../state/EnvContext';
import type { WorkflowData } from '../types';

const { Title, Paragraph } = Typography;

export default function WorkflowsPage() {
  const { selectedEnv } = useEnv();
  const { message, modal } = AntApp.useApp();
  const navigate = useNavigate();
  const [list, setList] = useState<WorkflowData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (w) =>
        w.code?.toLowerCase().includes(q) ||
        (w.platformId ?? '').toLowerCase().includes(q),
    );
  }, [list, search]);

  async function load() {
    if (!selectedEnv) return;
    setLoading(true);
    setError(null);
    try {
      setList(await Api.listWorkflows(selectedEnv));
    } catch (e: any) {
      setError(e?.response?.data?.error ?? e?.message ?? 'Erro ao listar workflows');
      setList([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [selectedEnv]);

  function openNew() {
    navigate('/workflows/editor', { state: { workflow: null } });
  }
  function openEdit(wf: WorkflowData) {
    navigate('/workflows/editor', { state: { workflow: wf } });
  }

  function confirmDelete(wf: WorkflowData) {
    modal.confirm({
      title: `Excluir "${wf.code}"?`,
      content: 'Remove do banco e do Maestro do ambiente. Acao irreversivel.',
      okText: 'Excluir',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await Api.deleteWorkflow(selectedEnv, wf.code);
          if (res.deletedFromDb) message.success('Workflow excluido.');
          else message.warning('Nao encontrado no banco (pode existir so no Maestro).');
          await load();
        } catch (e: any) {
          message.error(e?.response?.data?.error ?? e.message);
        }
      },
    });
  }

  return (
    <div>
      <Space
        style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }}
      >
        <Title level={3} style={{ margin: 0 }}>
          Workflows — <Tag color="blue">{selectedEnv}</Tag>
        </Title>
        <Space>
          <Input.Search
            placeholder="Pesquisar workflow..."
            allowClear
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 280 }}
          />
          <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
            Atualizar
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openNew}>
            Novo workflow
          </Button>
        </Space>
      </Space>

      {error && (
        <Card style={{ marginBottom: 16 }}>
          <Empty
            description={
              <span>
                Nao foi possivel listar os workflows.
                <br />
                <Typography.Text type="danger">{error}</Typography.Text>
                <br />
                <Paragraph type="secondary" style={{ marginTop: 8 }}>
                  Confira a rota e o token em <b>Ambientes</b>. Mesmo sem conexao, voce
                  pode clicar em <b>Novo workflow</b> para montar offline.
                </Paragraph>
              </span>
            }
          />
        </Card>
      )}

      <Table
        rowKey={(r) => r.platformId ?? r.code}
        loading={loading}
        dataSource={filtered}
        pagination={{ pageSize: 10, showTotal: (t) => `${t} workflows` }}
        columns={[
          { title: 'Codigo', dataIndex: 'code', key: 'code' },
          {
            title: 'Nos',
            key: 'nodes',
            render: (_, r) => r.nodes?.length ?? 0,
            width: 100,
          },
          {
            title: 'Platform ID',
            dataIndex: 'platformId',
            key: 'platformId',
            render: (v) => <Typography.Text code>{v ?? '-'}</Typography.Text>,
          },
          {
            title: 'Acoes',
            key: 'actions',
            width: 180,
            render: (_, r) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(r)}>
                  Editar
                </Button>
                <Button
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => confirmDelete(r)}
                />
              </Space>
            ),
          },
        ]}
      />
    </div>
  );
}
