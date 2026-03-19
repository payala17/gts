import React from 'react';
import { Card, Typography, Descriptions, Empty, Tag } from 'antd';
import type { PracticaData } from '../pages/PracticasPBAPage';

const { Title } = Typography;

interface PracticeDetailProps {
  practice: PracticaData | null;
}

export const PracticeDetail: React.FC<PracticeDetailProps> = ({ practice }) => {
  if (!practice) {
    return (
      <Empty
        description="Seleccione una práctica para ver los detalles"
        style={{ 
          display: 'flex', 
          flexDirection: 'column',
          alignItems: 'center', 
          justifyContent: 'center', 
          height: '100%' 
        }}
      />
    );
  }

  return (
    <Card>
      <Title level={3} style={{ marginBottom: '24px' }}>{practice.practica}</Title>

      <Descriptions column={1} bordered>
        <Descriptions.Item label="ID Hospital">
          <Tag color="gold">{practice.id_hosp}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="ID Servicio">
          <Tag color="purple">{practice.id_servicio}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="ID SNOMED CT">
          <Tag color="magenta" style={{ fontFamily: 'monospace' }}>{practice.id_sct}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="Término SNOMED CT">
          {practice.term_sct}
        </Descriptions.Item>
      </Descriptions>
    </Card>
  );
};
