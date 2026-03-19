import React, { useState } from 'react';
import { Button, Space, Typography, Empty } from 'antd';
import { CopyOutlined, CheckOutlined, DownloadOutlined, FileTextOutlined } from '@ant-design/icons';
import type { LabResult } from '../../domain/types';

const { Title, Text } = Typography;

interface JsonViewerProps {
  result: LabResult | null;
}

export const JsonViewer: React.FC<JsonViewerProps> = ({ result }) => {
  const [copied, setCopied] = useState(false);

  const jsonString = result ? JSON.stringify(result, null, 2) : '';

  const handleCopy = async () => {
    if (!jsonString) return;
    
    try {
      await navigator.clipboard.writeText(jsonString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Error copying to clipboard:', err);
    }
  };

  const handleDownload = () => {
    if (!jsonString) return;

    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resultado-lab-${result?.request_id || 'export'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!result) {
    return (
      <div style={{ 
        height: '100%', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center',
        padding: '48px',
      }}>
        <Empty
          image={<FileTextOutlined style={{ fontSize: 64, color: '#9ca3af' }} />}
          description={
            <div>
              <Text style={{ color: '#9ca3af', fontSize: '18px', display: 'block' }}>
                El JSON se mostrará aquí
              </Text>
              <Text style={{ color: '#6b7280', fontSize: '14px' }}>
                Seleccione una práctica y complete los valores
              </Text>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'space-between',
        padding: '16px',
        borderBottom: '1px solid #374151',
      }}>
        <Title level={4} style={{ color: 'white', margin: 0 }}>Resultado JSON</Title>
        <Space>
          <Button
            onClick={handleCopy}
            icon={copied ? <CheckOutlined /> : <CopyOutlined />}
            style={{ background: '#374151', borderColor: '#374151', color: 'white' }}
          >
            {copied ? 'Copiado' : 'Copiar'}
          </Button>
          <Button
            onClick={handleDownload}
            icon={<DownloadOutlined />}
            style={{ background: '#374151', borderColor: '#374151', color: 'white' }}
          >
            Descargar
          </Button>
        </Space>
      </div>
      
      <div style={{ flex: 1, overflow: 'auto', padding: '16px' }}>
        <pre style={{ 
          margin: 0, 
          fontFamily: "'Courier New', monospace",
          fontSize: '13px',
          lineHeight: 1.5,
          color: '#e5e7eb',
        }}>
          <code>{jsonString}</code>
        </pre>
      </div>
    </div>
  );
};
