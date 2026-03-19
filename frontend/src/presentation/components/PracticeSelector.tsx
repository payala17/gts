import React, { useState, useMemo } from 'react';
import { AutoComplete, Typography, Card } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import type { Practice } from '../../domain/types';

const { Text } = Typography;

interface PracticeSelectorProps {
  practices: Practice[];
  onSelect: (practice: Practice) => void;
  loading?: boolean;
}

export const PracticeSelector: React.FC<PracticeSelectorProps> = ({
  practices,
  onSelect,
  loading = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPractice, setSelectedPractice] = useState<Practice | null>(null);

  const options = useMemo(() => {
    if (!searchQuery) return [];
    
    const query = searchQuery.toLowerCase();
    return practices
      .filter(p => 
        p.practice_name.toLowerCase().includes(query) ||
        p.id.includes(query)
      )
      .map(practice => ({
        value: practice.id,
        label: (
          <div>
            <div style={{ fontWeight: 500 }}>{practice.practice_name}</div>
            <Text type="secondary" style={{ fontSize: '13px' }}>
              Código: {practice.id}
            </Text>
          </div>
        ),
        practice,
      }));
  }, [practices, searchQuery]);

  const handleSelect = (_value: string, option: { practice: Practice }) => {
    setSelectedPractice(option.practice);
    onSelect(option.practice);
    setSearchQuery('');
  };

  return (
    <div style={{ marginBottom: '24px' }}>
      <Text strong style={{ display: 'block', marginBottom: '8px' }}>
        Buscar Práctica
      </Text>
      
      <AutoComplete
        style={{ width: '100%' }}
        options={options}
        onSearch={setSearchQuery}
        onSelect={handleSelect}
        placeholder="Buscar por nombre de práctica..."
        disabled={loading}
        value={searchQuery}
        suffixIcon={<SearchOutlined />}
      />

      {selectedPractice && (
        <Card 
          size="small" 
          style={{ 
            marginTop: '12px',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
          }}
        >
          <Text strong>{selectedPractice.practice_name}</Text>
          <div>
            <Text type="secondary" style={{ fontSize: '12px' }}>
              Código: {selectedPractice.id} | {selectedPractice.analytes.length} analitos
            </Text>
          </div>
        </Card>
      )}
    </div>
  );
};
