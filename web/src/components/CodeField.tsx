import { useState } from 'react';
import { Button, Modal, Tag, Tooltip } from 'antd';
import { ExpandOutlined, CodeOutlined } from '@ant-design/icons';
import Editor from '@monaco-editor/react';

/**
 * Mapeia o type.name do parametro (vindo do catalogo do Maestro) para a
 * linguagem do Monaco. Se retornar undefined, o campo NAO e codigo.
 */
const CODE_LANGS: Record<string, string> = {
  lua: 'lua',
  json: 'json',
  html: 'html',
  sql: 'sql',
  javascript: 'javascript',
  typescript: 'typescript',
  csharp: 'csharp',
  python: 'python',
  xml: 'xml',
  css: 'css',
  yaml: 'yaml',
};

export function codeLanguageFor(typeName?: string | null): string | undefined {
  if (!typeName) return undefined;
  return CODE_LANGS[typeName.toLowerCase()];
}

/**
 * Editor de codigo estilo VSCode (Monaco) para um parametro de no.
 * - Mostra a linguagem.
 * - Botao de expandir abre um editor em tela cheia (modal).
 * - Para JSON, tenta guardar como objeto quando valido; senao guarda texto.
 */
export default function CodeField({
  value,
  language,
  onChange,
}: {
  value: unknown;
  language: string;
  onChange: (v: unknown) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const text =
    typeof value === 'string'
      ? value
      : value == null
        ? ''
        : JSON.stringify(value, null, 2);

  function emit(next?: string) {
    const v = next ?? '';
    if (language === 'json') {
      try {
        onChange(JSON.parse(v));
        return;
      } catch {
        // JSON ainda invalido durante a digitacao: guarda como texto
      }
    }
    onChange(v);
  }

  const editorOptions = {
    minimap: { enabled: false },
    fontSize: 13,
    lineNumbers: 'on' as const,
    scrollBeyondLastLine: false,
    tabSize: 2,
    automaticLayout: true,
    wordWrap: 'on' as const,
  };

  return (
    <div
      style={{
        border: '1px solid #d9d9d9',
        borderRadius: 6,
        overflow: 'hidden',
        background: '#1e1e1e',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '4px 8px',
          background: '#252526',
        }}
      >
        <span style={{ color: '#aaa', fontSize: 12 }}>
          <CodeOutlined /> <Tag color="blue" style={{ marginInlineStart: 6 }}>{language}</Tag>
        </span>
        <Tooltip title="Abrir em tela cheia">
          <Button
            type="text"
            size="small"
            icon={<ExpandOutlined style={{ color: '#aaa' }} />}
            onClick={() => setExpanded(true)}
          />
        </Tooltip>
      </div>

      <Editor
        height={200}
        language={language}
        theme="vs-dark"
        value={text}
        onChange={emit}
        options={editorOptions}
      />

      <Modal
        open={expanded}
        onCancel={() => setExpanded(false)}
        footer={null}
        width="90vw"
        style={{ top: 20 }}
        title={
          <span>
            <CodeOutlined /> Editor de codigo <Tag color="blue">{language}</Tag>
          </span>
        }
      >
        <Editor
          height="75vh"
          language={language}
          theme="vs-dark"
          value={text}
          onChange={emit}
          options={editorOptions}
        />
      </Modal>
    </div>
  );
}
