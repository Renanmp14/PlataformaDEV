import { Alert, Button, Divider, Empty, Form, Input, Select, Switch, Typography } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import type { DataDescriptor, NodeData, WorkflowCatalog } from '../types';
import CodeField, { codeLanguageFor } from './CodeField';

const { Text } = Typography;

/**
 * Formulario de um no, GERADO a partir do EntriesDescription do executavel.
 * Renderiza dropdown quando ha options; switch para boolean; numero/texto pelo type.
 */
export default function NodeForm({
  node,
  catalog,
  onChange,
  onDelete,
}: {
  node: NodeData | null;
  catalog: WorkflowCatalog | null;
  onChange: (node: NodeData) => void;
  onDelete: () => void;
}) {
  if (!node) {
    return (
      <div style={{ padding: 24 }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Selecione um no para editar seus parametros"
        />
      </div>
    );
  }

  const exec = catalog?.executablesByCode?.[node.executable];
  const entries = exec?.entriesDescription ?? {};

  function setBinding(key: string, value: unknown) {
    onChange({ ...node!, entryBindings: { ...node!.entryBindings, [key]: value } });
  }

  return (
    <div style={{ padding: 16, height: '100%', overflow: 'auto' }}>
      <Form layout="vertical">
        <Form.Item label="Codigo do no">
          <Input
            value={node.code}
            onChange={(e) => onChange({ ...node, code: e.target.value })}
          />
        </Form.Item>
        <Form.Item label="Executavel">
          <Input value={node.executable} disabled />
        </Form.Item>

        <Divider orientation="left" plain>
          Parametros
        </Divider>

        {!exec && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message={`Executavel "${node.executable}" nao esta no catalogo deste ambiente.`}
          />
        )}

        {Object.keys(entries).length === 0 && exec && (
          <Text type="secondary">Este bloco nao tem parametros.</Text>
        )}

        {Object.entries(entries).map(([key, desc]) => (
          <FieldRenderer
            key={key}
            name={key}
            desc={desc}
            value={node.entryBindings[key]}
            onChange={(v) => setBinding(key, v)}
          />
        ))}

        <Divider />
        <Button danger icon={<DeleteOutlined />} onClick={onDelete} block>
          Remover no
        </Button>
      </Form>
    </div>
  );
}

function FieldRenderer({
  name,
  desc,
  value,
  onChange,
}: {
  name: string;
  desc: DataDescriptor;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const label = (
    <span>
      {name}
      {!desc.nullable && <Text type="danger"> *</Text>}
    </span>
  );
  const typeName = (desc.type?.name ?? '').toLowerCase();
  const codeLang = codeLanguageFor(typeName);

  let control;
  if (codeLang) {
    control = <CodeField value={value} language={codeLang} onChange={onChange} />;
  } else if (desc.options && desc.options.length > 0) {
    control = (
      <Select
        allowClear
        value={value as string}
        placeholder={desc.defaultOptionValue || 'Selecione...'}
        onChange={onChange}
        options={desc.options.map((o) => ({ value: o.value, label: o.label }))}
      />
    );
  } else if (typeName.includes('bool')) {
    control = <Switch checked={Boolean(value)} onChange={onChange} />;
  } else if (typeName.includes('int') || typeName.includes('number') || typeName.includes('double')) {
    control = (
      <Input
        type="number"
        value={value as number}
        placeholder={desc.type?.example ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
      />
    );
  } else {
    control = (
      <Input
        value={value as string}
        placeholder={desc.type?.example ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <Form.Item
      label={label}
      help={desc.description}
      style={{ marginBottom: 16 }}
    >
      {control}
    </Form.Item>
  );
}
