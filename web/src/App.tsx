import { Layout, Menu, Spin } from 'antd';
import {
  ApiOutlined,
  DeploymentUnitOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useEnv } from './state/EnvContext';
import EnvSelector from './components/EnvSelector';
import EnvironmentsPage from './pages/EnvironmentsPage';
import WorkflowsPage from './pages/WorkflowsPage';
import WorkflowEditorPage from './pages/WorkflowEditorPage';

const { Header, Sider, Content } = Layout;

export default function App() {
  const { loading } = useEnv();
  const location = useLocation();
  const selectedKey = '/' + (location.pathname.split('/')[1] || 'environments');

  return (
    <Layout style={{ height: '100vh' }}>
      <Sider theme="dark" width={220}>
        <div
          style={{
            color: '#fff',
            padding: '16px 20px',
            fontWeight: 700,
            fontSize: 16,
            letterSpacing: 0.5,
          }}
        >
          DevPlataforma
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          items={[
            {
              key: '/environments',
              icon: <SettingOutlined />,
              label: <Link to="/environments">Ambientes</Link>,
            },
            {
              key: '/workflows',
              icon: <DeploymentUnitOutlined />,
              label: <Link to="/workflows">Workflows</Link>,
            },
          ]}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingInline: 24,
            borderBottom: '1px solid #f0f0f0',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#555' }}>
            <ApiOutlined /> Workbench de desenvolvimento — Plataforma SKA
          </span>
          <EnvSelector />
        </Header>
        <Content style={{ padding: 24, overflow: 'auto' }}>
          {loading ? (
            <Spin size="large" style={{ display: 'block', marginTop: 80 }} />
          ) : (
            <Routes>
              <Route path="/" element={<Navigate to="/environments" replace />} />
              <Route path="/environments" element={<EnvironmentsPage />} />
              <Route path="/workflows" element={<WorkflowsPage />} />
              <Route path="/workflows/editor" element={<WorkflowEditorPage />} />
              <Route path="*" element={<Navigate to="/environments" replace />} />
            </Routes>
          )}
        </Content>
      </Layout>
    </Layout>
  );
}
