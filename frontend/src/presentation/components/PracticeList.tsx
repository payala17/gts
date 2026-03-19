import React from 'react';
import { List, Card, Tag, Empty, Typography } from 'antd';
import type { PracticaData } from '../pages/PracticasPBAPage';

const { Text } = Typography;

interface PracticeListProps {
  practices: PracticaData[];
  selectedPractice: PracticaData | null;
  onSelect: (practice: PracticaData) => void;
}

export const PracticeList: React.FC<PracticeListProps> = ({
  practices,
  selectedPractice,
  onSelect,
}) => {
  if (practices.length === 0) {
    return (
      <Empty
        description={
          <div>
            <Text>No hay prácticas cargadas</Text>
            <br />
            <Text type="secondary">Cargue un archivo Excel para comenzar</Text>
          </div>
        }
        style={{ padding: '48px 24px' }}
      />
    );
  }

  return (
    <List
      dataSource={practices}
      renderItem={(practice, index) => (
        <Card
          key={index}
          size="small"
          hoverable
          onClick={() => onSelect(practice)}
          style={{
            marginBottom: '12px',
            border: selectedPractice === practice ? '2px solid #1890ff' : '1px solid #d9d9d9',
            background: selectedPractice === practice ? '#e6f7ff' : '#fff',
          }}
        >
          <Text strong style={{ display: 'block', marginBottom: '8px' }}>
            {practice.practica}
          </Text>
          <div>
            <Tag color="gold">Hospital: {practice.id_hosp}</Tag>
            <Tag color="purple">Servicio: {practice.id_servicio}</Tag>
            <Tag color="magenta">SCT: {practice.id_sct}</Tag>
          </div>
        </Card>
      )}
    />
  );
};
