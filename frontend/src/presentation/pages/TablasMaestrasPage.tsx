import React, { useState, useEffect } from 'react';
import { Card, Typography, Tabs, Button, Upload, Space, message, Spin } from 'antd';
import { UploadOutlined, DownloadOutlined, SaveOutlined, SyncOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';
import { TableEditor } from '../components/TableEditor';
import { masterTableApi } from '../../infrastructure/api/terminologyApi';

const { Title, Text } = Typography;

export interface TableRow {
  id: string;
  description: string;
}

export const TablasMaestrasPage: React.FC = () => {
  const [hospitales, setHospitales] = useState<TableRow[]>([]);
  const [servicios, setServicios] = useState<TableRow[]>([]);
  const [activeTab, setActiveTab] = useState<string>('hospitales');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState({ hospitales: false, servicios: false });

  useEffect(() => {
    loadFromDB();
  }, []);

  const loadFromDB = async () => {
    setLoading(true);
    try {
      // Intentar cargar desde DB
      const [hospRes, servRes] = await Promise.all([
        masterTableApi.get('hospitales').catch(() => ({ data: [] })),
        masterTableApi.get('servicios').catch(() => ({ data: [] }))
      ]);
      
      const hospData = hospRes.data.map((item: { code: string; description: string }) => ({
        id: item.code,
        description: item.description
      }));
      const servData = servRes.data.map((item: { code: string; description: string }) => ({
        id: item.code,
        description: item.description
      }));

      // Si DB vacía, cargar desde archivos locales como fallback
      if (hospData.length === 0) {
        const fallback = await loadFromFile('hospitales');
        setHospitales(fallback);
        setHasChanges(prev => ({ ...prev, hospitales: fallback.length > 0 }));
      } else {
        setHospitales(hospData);
      }

      if (servData.length === 0) {
        const fallback = await loadFromFile('servicios');
        setServicios(fallback);
        setHasChanges(prev => ({ ...prev, servicios: fallback.length > 0 }));
      } else {
        setServicios(servData);
      }
    } catch (error) {
      console.error('Error cargando datos:', error);
      // Fallback a archivos locales
      setHospitales(await loadFromFile('hospitales'));
      setServicios(await loadFromFile('servicios'));
    } finally {
      setLoading(false);
    }
  };

  const loadFromFile = async (type: 'hospitales' | 'servicios'): Promise<TableRow[]> => {
    try {
      const filename = type === 'hospitales' ? '/identificador_hospitales.txt' : '/identificador_servicios.txt';
      const response = await fetch(filename);
      const text = await response.text();
      return parseTSV(text);
    } catch {
      return [];
    }
  };

  const parseTSV = (text: string): TableRow[] => {
    const lines = text.trim().split('\n');
    const data: TableRow[] = [];
    
    for (let i = 1; i < lines.length; i++) {
      const [id, description] = lines[i].split('\t');
      if (id && description) {
        data.push({ id: id.trim(), description: description.trim() });
      }
    }
    
    return data;
  };

  const handleFileUpload = (file: UploadFile, type: 'hospitales' | 'servicios') => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const parsedData = parseTSV(text);
      
      if (type === 'hospitales') {
        setHospitales(parsedData);
        setHasChanges(prev => ({ ...prev, hospitales: true }));
      } else {
        setServicios(parsedData);
        setHasChanges(prev => ({ ...prev, servicios: true }));
      }
    };
    if (file.originFileObj) {
      reader.readAsText(file.originFileObj);
    }
    return false;
  };

  const handleSaveToDB = async (type: 'hospitales' | 'servicios') => {
    setSaving(true);
    try {
      const data = type === 'hospitales' ? hospitales : servicios;
      const items = data.map(row => ({ code: row.id, description: row.description }));
      
      // Primero eliminar los existentes, luego crear nuevos
      await masterTableApi.delete(type).catch(() => {});
      await masterTableApi.bulkCreate(type, items);
      
      setHasChanges(prev => ({ ...prev, [type]: false }));
      message.success(`Tabla ${type} guardada correctamente`);
    } catch (error) {
      console.error('Error guardando:', error);
      message.error(`Error al guardar ${type}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      // Guardar hospitales
      const hospItems = hospitales.map(row => ({ code: row.id, description: row.description }));
      await masterTableApi.delete('hospitales').catch(() => {});
      await masterTableApi.bulkCreate('hospitales', hospItems);
      
      // Guardar servicios
      const servItems = servicios.map(row => ({ code: row.id, description: row.description }));
      await masterTableApi.delete('servicios').catch(() => {});
      await masterTableApi.bulkCreate('servicios', servItems);
      
      setHasChanges({ hospitales: false, servicios: false });
      message.success('Tablas guardadas correctamente');
    } catch (error) {
      console.error('Error guardando:', error);
      message.error('Error al guardar tablas');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = (type: 'hospitales' | 'servicios') => {
    const data = type === 'hospitales' ? hospitales : servicios;
    const header = type === 'hospitales' ? 'id_hospital\tdesc_hospital' : 'id_servicio\tdesc_servicio';
    const rows = data.map(row => `${row.id}\t${row.description}`).join('\n');
    const content = `${header}\n${rows}`;
    
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `identificador_${type}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleHospitalesChange = (data: TableRow[]) => {
    setHospitales(data);
    setHasChanges(prev => ({ ...prev, hospitales: true }));
  };

  const handleServiciosChange = (data: TableRow[]) => {
    setServicios(data);
    setHasChanges(prev => ({ ...prev, servicios: true }));
  };

  const tabItems = [
    {
      key: 'hospitales',
      label: `Hospitales (${hospitales.length})${hasChanges.hospitales ? ' *' : ''}`,
      children: (
        <TableEditor
          data={hospitales}
          onChange={handleHospitalesChange}
          idLabel="ID Hospital"
          descLabel="Descripción Hospital"
        />
      ),
    },
    {
      key: 'servicios',
      label: `Servicios (${servicios.length})${hasChanges.servicios ? ' *' : ''}`,
      children: (
        <TableEditor
          data={servicios}
          onChange={handleServiciosChange}
          idLabel="ID Servicio"
          descLabel="Descripción Servicio"
        />
      ),
    },
  ];

  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <Spin size="large" tip="Cargando tablas maestras..." />
      </div>
    );
  }

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#f5f5f5' }}>
      <Card style={{ borderRadius: 0 }}>
        <Title level={2} style={{ margin: 0 }}>Tablas Maestras</Title>
        <Text type="secondary">Gestione las tablas de hospitales y servicios</Text>
      </Card>

      <Card style={{ borderRadius: 0, flex: 1, display: 'flex', flexDirection: 'column' }} bodyStyle={{ flex: 1, display: 'flex', flexDirection: 'column', padding: 0 }}>
        <div style={{ padding: '16px 24px', borderBottom: '1px solid #f0f0f0', display: 'flex', justifyContent: 'space-between' }}>
          <Space>
            <Upload
              accept=".txt,.tsv"
              showUploadList={false}
              beforeUpload={() => false}
              onChange={({ file }) => handleFileUpload(file, activeTab as 'hospitales' | 'servicios')}
            >
              <Button icon={<UploadOutlined />}>Cargar archivo</Button>
            </Upload>
            <Button 
              icon={<DownloadOutlined />}
              onClick={() => handleDownload(activeTab as 'hospitales' | 'servicios')}
            >
              Descargar
            </Button>
          </Space>
          <Space>
            <Button
              icon={<SyncOutlined />}
              onClick={loadFromDB}
            >
              Recargar
            </Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={() => handleSaveToDB(activeTab as 'hospitales' | 'servicios')}
              loading={saving}
              disabled={!hasChanges[activeTab as 'hospitales' | 'servicios']}
            >
              Guardar {activeTab}
            </Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              onClick={handleSaveAll}
              loading={saving}
              disabled={!hasChanges.hospitales && !hasChanges.servicios}
            >
              Guardar todo
            </Button>
          </Space>
        </div>
        
        <div style={{ flex: 1, padding: '0 24px 24px' }}>
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={tabItems}
            style={{ height: '100%' }}
          />
        </div>
      </Card>
    </div>
  );
};
