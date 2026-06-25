import { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Drawer,
  Input,
  Segmented,
  Select,
  Space,
  Tag,
  Tooltip,
  Typography,
  App as AntApp,
} from 'antd';
import {
  ApartmentOutlined,
  CheckCircleOutlined,
  CloudUploadOutlined,
  CodeOutlined,
  ArrowLeftOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import { Api } from '../api/client';
import { useEnv } from '../state/EnvContext';
import Palette from '../components/Palette';
import GraphCanvas from '../components/GraphCanvas';
import NodeForm from '../components/NodeForm';
import JsonView from '../components/JsonView';
import ValidationPanel from '../components/ValidationPanel';
import type {
  ExecutableDescriptor,
  NodeData,
  ValidationResult,
  WorkflowCatalog,
  WorkflowData,
} from '../types';

const EMPTY_WF: WorkflowData = { code: 'novo_workflow', nodes: [], notifiers: [] };
type Pos = Record<string, { x: number; y: number }>;

export default function WorkflowEditorPage() {
  const { selectedEnv, isProduction } = useEnv();
  const { message, modal } = AntApp.useApp();
  const envIsProd = isProduction(selectedEnv);
  const navigate = useNavigate();
  const location = useLocation();
  const initial = (location.state as { workflow?: WorkflowData | null })?.workflow;
  const isExisting = !!initial?.code;

  const [workflow, setWorkflow] = useState<WorkflowData>(
    initial ? structuredClone(initial) : structuredClone(EMPTY_WF),
  );
  const [catalog, setCatalog] = useState<WorkflowCatalog | null>(null);
  const [systems, setSystems] = useState<{ systemStudioId: string; name: string }[]>([]);
  const [systemStudioId, setSystemStudioId] = useState<string>('');
  const [type, setType] = useState<number>(0);
  const [positions, setPositions] = useState<Pos>({});
  const [initialPositions, setInitialPositions] = useState<Pos>({});
  const [graphKey, setGraphKey] = useState(0);
  const [view, setView] = useState<'visual' | 'codigo'>('visual');
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [showValidation, setShowValidation] = useState(false);
  const [busy, setBusy] = useState(false);

  // catalogo + sistemas do ambiente
  useEffect(() => {
    if (!selectedEnv) return;
    Api.getWorkflowCatalog(selectedEnv)
      .then(setCatalog)
      .catch((e) =>
        message.warning(
          `Catalogo nao carregou (${e?.response?.data?.error ?? e.message}). Edite o JSON.`,
        ),
      );
    Api.getSystems(selectedEnv)
      .then(setSystems)
      .catch((e) =>
        message.warning(`Sistemas nao carregaram: ${e?.response?.data?.error ?? e.message}`),
      );
  }, [selectedEnv]);

  // ao editar existente: carrega do banco (fonte da verdade) p/ sistema + posicoes + visual
  useEffect(() => {
    if (!selectedEnv || !isExisting) return;
    Api.getWorkflowFromDb(selectedEnv, initial!.code)
      .then((db) => {
        if (db.systemStudioId) setSystemStudioId(db.systemStudioId);
        setType(db.type ?? 0);
        if (db.workflow) {
          try {
            setWorkflow(JSON.parse(db.workflow));
          } catch {
            /* mantem o que veio do Maestro */
          }
        }
        // posicoes a partir dos nodes do X6 salvos (label == code)
        if (db.nodes) {
          try {
            const nodes = JSON.parse(db.nodes);
            const pos: Pos = {};
            for (const n of nodes) if (n.label && n.position) pos[n.label] = n.position;
            setInitialPositions(pos);
            setPositions(pos);
          } catch {
            /* ignore */
          }
        }
        setGraphKey((k) => k + 1);
      })
      .catch(() => {
        /* nao esta no banco ainda; usa o que veio do Maestro */
      });
  }, [selectedEnv, isExisting]);

  const selected = useMemo(
    () => workflow.nodes.find((n) => n.code === selectedNode) ?? null,
    [workflow, selectedNode],
  );

  function addNode(exec: ExecutableDescriptor) {
    let code = exec.code;
    let i = 1;
    while (workflow.nodes.some((n) => n.code === code)) code = `${exec.code}_${++i}`;
    const entryBindings: Record<string, unknown> = {};
    for (const [key, d] of Object.entries(exec.entriesDescription ?? {}))
      if (d.defaultOptionValue) entryBindings[key] = d.defaultOptionValue;
    setWorkflow((wf) => ({
      ...wf,
      nodes: [...wf.nodes, { code, executable: exec.code, entryBindings, edges: [] }],
    }));
    setSelectedNode(code);
  }

  function updateNode(updated: NodeData) {
    setWorkflow((wf) => ({
      ...wf,
      nodes: wf.nodes.map((n) => (n.code === selectedNode ? updated : n)),
    }));
    if (updated.code !== selectedNode) setSelectedNode(updated.code);
  }

  function deleteNode() {
    if (!selectedNode) return;
    setWorkflow((wf) => ({
      ...wf,
      nodes: wf.nodes
        .filter((n) => n.code !== selectedNode)
        .map((n) => ({ ...n, edges: (n.edges ?? []).filter((e) => e.sourceNode !== selectedNode) })),
    }));
    setSelectedNode(null);
  }

  async function validate(): Promise<ValidationResult | null> {
    try {
      const r = await Api.validateWorkflow(selectedEnv, workflow);
      setValidation(r);
      setShowValidation(true);
      return r;
    } catch (e: any) {
      message.error(e?.response?.data?.error ?? e.message);
      return null;
    }
  }

  async function save() {
    if (!systemStudioId) {
      message.error('Selecione o sistema do workflow antes de salvar.');
      return;
    }
    const r = await validate();
    if (r && !r.valid) {
      message.error('Corrija os erros antes de salvar.');
      return;
    }
    modal.confirm({
      title: `Salvar "${workflow.code}" em ${selectedEnv}?`,
      content: envIsProd
        ? 'ATENCAO: ambiente marcado como PRODUCAO. Sera gravado no banco e publicado no Maestro.'
        : 'Sera gravado no banco (fonte da verdade) e publicado no Maestro.',
      okText: 'Salvar e publicar',
      okButtonProps: { danger: envIsProd },
      onOk: async () => {
        setBusy(true);
        try {
          const res = await Api.saveWorkflow(selectedEnv, {
            workflow,
            systemStudioId,
            type,
            caption: workflow.code,
            positions,
          });
          if (res.deployed)
            message.success(
              `Salvo no banco (${res.created ? 'criado' : 'atualizado'}) e publicado no Maestro.`,
            );
          else
            message.warning(
              `Salvo no banco, mas o deploy no Maestro falhou: ${res.deployError ?? 'erro'}`,
            );
        } catch (e: any) {
          message.error(e?.response?.data?.error ?? e.message);
        } finally {
          setBusy(false);
        }
      },
    });
  }

  function remove() {
    modal.confirm({
      title: `Excluir "${workflow.code}"?`,
      content: 'Remove do banco e do Maestro do ambiente. Esta acao nao pode ser desfeita.',
      okText: 'Excluir',
      okButtonProps: { danger: true },
      onOk: async () => {
        setBusy(true);
        try {
          const res = await Api.deleteWorkflow(selectedEnv, workflow.code, type);
          if (res.deletedFromDb) {
            message.success('Workflow excluido.');
            navigate('/workflows');
          } else {
            message.warning('Nao encontrado no banco.');
          }
        } catch (e: any) {
          message.error(e?.response?.data?.error ?? e.message);
        } finally {
          setBusy(false);
        }
      },
    });
  }

  return (
    <div style={{ height: 'calc(100vh - 64px - 48px)', display: 'flex', flexDirection: 'column' }}>
      {/* barra superior */}
      <Space style={{ justifyContent: 'space-between', width: '100%', marginBottom: 12 }} wrap>
        <Space wrap>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/workflows')} />
          <Input
            addonBefore="Codigo"
            value={workflow.code}
            onChange={(e) => setWorkflow((wf) => ({ ...wf, code: e.target.value }))}
            style={{ width: 260 }}
          />
          <Select
            showSearch
            placeholder="Sistema..."
            value={systemStudioId || undefined}
            onChange={setSystemStudioId}
            style={{ width: 220 }}
            optionFilterProp="label"
            options={systems.map((s) => ({ value: s.systemStudioId, label: s.name }))}
          />
          <Select
            value={type}
            onChange={setType}
            style={{ width: 150 }}
            options={[
              { value: 0, label: 'Maestro' },
              { value: 1, label: 'Consolidator' },
            ]}
          />
          <Tag color={envIsProd ? 'orange' : 'blue'}>{selectedEnv}</Tag>
          <Tag>{workflow.nodes.length} nos</Tag>
        </Space>
        <Space>
          <Segmented
            value={view}
            onChange={(v) => setView(v as 'visual' | 'codigo')}
            options={[
              { label: 'Visual', value: 'visual', icon: <ApartmentOutlined /> },
              { label: 'Codigo', value: 'codigo', icon: <CodeOutlined /> },
            ]}
          />
          <Button icon={<CheckCircleOutlined />} onClick={validate}>
            Validar
          </Button>
          <Tooltip title="Excluir do banco e do Maestro">
            <Button icon={<DeleteOutlined />} danger onClick={remove} loading={busy} />
          </Tooltip>
          <Button type="primary" icon={<CloudUploadOutlined />} loading={busy} onClick={save}>
            Salvar e publicar
          </Button>
        </Space>
      </Space>

      {/* corpo */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          border: '1px solid #f0f0f0',
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        {view === 'visual' && (
          <div style={{ width: 240, borderRight: '1px solid #f0f0f0', background: '#fff' }}>
            <Palette catalog={catalog} onAdd={addNode} />
          </div>
        )}

        <div style={{ flex: 1, position: 'relative', background: '#fff' }}>
          {view === 'visual' ? (
            <GraphCanvas
              key={graphKey}
              workflow={workflow}
              selectedNode={selectedNode}
              onSelectNode={setSelectedNode}
              onChange={setWorkflow}
              onPositionsChange={setPositions}
              initialPositions={initialPositions}
            />
          ) : (
            <JsonView workflow={workflow} onChange={setWorkflow} />
          )}
        </div>

        {view === 'visual' && (
          <div style={{ width: 340, borderLeft: '1px solid #f0f0f0', background: '#fff' }}>
            <NodeForm node={selected} catalog={catalog} onChange={updateNode} onDelete={deleteNode} />
          </div>
        )}
      </div>

      <Drawer
        title="Validacao"
        placement="bottom"
        height={260}
        open={showValidation}
        onClose={() => setShowValidation(false)}
        mask={false}
      >
        <ValidationPanel result={validation} />
      </Drawer>

      <Typography.Paragraph type="secondary" style={{ marginTop: 8, fontSize: 12 }}>
        Salvar grava no banco (fonte da verdade) e publica no Maestro. Selecione o sistema antes.
      </Typography.Paragraph>
    </div>
  );
}
