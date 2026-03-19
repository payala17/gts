import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from 'antd';
import { Sidebar } from './presentation/components/Sidebar';
import { TablasMaestrasPage } from './presentation/pages/TablasMaestrasPage';
import ValueSetPage from './presentation/pages/ValueSetPage';
import ConceptMapPage from './presentation/pages/ConceptMapPage';
import CodeSystemPage from './presentation/pages/CodeSystemPage';
import SolicitudesCNTPage from './presentation/pages/SolicitudesCNTPage';

const { Content } = Layout;

function App() {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sidebar />
      <Layout>
        <Content style={{ background: '#f5f5f5' }}>
          <Routes>
            <Route path="/" element={<Navigate to="/codesystem" replace />} />
            <Route path="/codesystem" element={<CodeSystemPage />} />
            <Route path="/valueset" element={<ValueSetPage />} />
            <Route path="/conceptmap" element={<ConceptMapPage />} />
            <Route path="/solicitudes-cnt" element={<SolicitudesCNTPage />} />
            <Route path="/tablas-maestras" element={<TablasMaestrasPage />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}

export default App;
