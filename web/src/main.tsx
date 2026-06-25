import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ConfigProvider, App as AntApp } from 'antd';
import ptBR from 'antd/locale/pt_BR';
import 'antd/dist/reset.css';
import { EnvProvider } from './state/EnvContext';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider locale={ptBR} theme={{ token: { colorPrimary: '#1668dc' } }}>
      <AntApp>
        <EnvProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </EnvProvider>
      </AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);
