import { Badge, Empty, List, Tag, Typography } from 'antd';
import type { ValidationResult } from '../types';

export default function ValidationPanel({ result }: { result: ValidationResult | null }) {
  if (!result) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="Clique em Validar para checar o workflow"
        style={{ marginTop: 24 }}
      />
    );
  }

  const errors = result.issues.filter((i) => i.level === 'error');
  const warnings = result.issues.filter((i) => i.level === 'warning');

  return (
    <div style={{ padding: 8 }}>
      <div style={{ marginBottom: 8 }}>
        {result.valid ? (
          <Badge status="success" text="Valido para publicar" />
        ) : (
          <Badge status="error" text="Contem erros" />
        )}
        <span style={{ marginLeft: 16 }}>
          <Tag color="red">{errors.length} erros</Tag>
          <Tag color="orange">{warnings.length} avisos</Tag>
        </span>
      </div>
      {result.issues.length === 0 ? (
        <Typography.Text type="success">Nenhum problema encontrado.</Typography.Text>
      ) : (
        <List
          size="small"
          dataSource={result.issues}
          renderItem={(i) => (
            <List.Item>
              <Tag color={i.level === 'error' ? 'red' : 'orange'}>{i.level}</Tag>
              <Typography.Text code>{i.path}</Typography.Text>
              <span style={{ marginLeft: 8 }}>{i.message}</span>
            </List.Item>
          )}
        />
      )}
    </div>
  );
}
