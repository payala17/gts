import React from 'react';
import { Form, Input, Button, Typography, Divider, Space } from 'antd';
import type { Practice, FormData } from '../../domain/types';
import { validateNumeric, isNumericDataType } from '../../shared/utils/validators';

const { Title, Text } = Typography;

interface AnalyteFormProps {
  practice: Practice;
  formData: FormData;
  onFieldChange: (loinc: string, value: string) => void;
  onGenerate: () => void;
  generating?: boolean;
}

export const AnalyteForm: React.FC<AnalyteFormProps> = ({
  practice,
  formData,
  onFieldChange,
  onGenerate,
  generating = false,
}) => {
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const handleChange = (loinc: string, value: string, dataType: string) => {
    if (isNumericDataType(dataType) && value && !validateNumeric(value)) {
      setErrors(prev => ({ ...prev, [loinc]: 'Debe ser un valor numérico' }));
    } else {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[loinc];
        return newErrors;
      });
    }
    onFieldChange(loinc, value);
  };

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <div>
      <div style={{ marginBottom: '16px' }}>
        <Title level={4} style={{ margin: 0 }}>Ingreso de Resultados</Title>
        <Text type="secondary">
          Complete los valores para cada analito
        </Text>
      </div>
      <Divider style={{ margin: '16px 0' }} />

      <Form layout="vertical">
        {practice.analytes.map((analyte) => (
          <Form.Item
            key={analyte.loinc}
            label={
              <Space>
                <span>{analyte.name}</span>
                <Text type="secondary" style={{ fontSize: '12px' }}>
                  ({analyte.loinc})
                </Text>
              </Space>
            }
            validateStatus={errors[analyte.loinc] ? 'error' : ''}
            help={errors[analyte.loinc]}
          >
            <Input
              value={formData[analyte.loinc] || ''}
              onChange={(e) => handleChange(analyte.loinc, e.target.value, analyte.data_type)}
              placeholder={isNumericDataType(analyte.data_type) ? 'Valor numérico' : 'Ingrese valor'}
              suffix={analyte.unit ? <Text type="secondary">{analyte.unit}</Text> : null}
            />
          </Form.Item>
        ))}
      </Form>

      <Divider style={{ margin: '16px 0' }} />
      
      <Button
        type="primary"
        onClick={onGenerate}
        disabled={hasErrors}
        loading={generating}
        block
      >
        {generating ? 'Generando...' : 'Generar JSON'}
      </Button>
    </div>
  );
};
