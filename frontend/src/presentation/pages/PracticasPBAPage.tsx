import React, { useState, useMemo } from 'react';
import { Row, Col, Card, Typography, Button, Upload, Select, Space } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import * as XLSX from 'xlsx';
import type { UploadFile } from 'antd/es/upload/interface';
import { PracticeList } from '../components/PracticeList';
import { PracticeDetail } from '../components/PracticeDetail';

const { Title } = Typography;

export interface PracticaData {
  practica: string;
  id_hosp: string;
  id_servicio: string;
  id_sct: string;
  term_sct: string;
}

export const PracticasPBAPage: React.FC = () => {
  const [practicas, setPracticas] = useState<PracticaData[]>([]);
  const [selectedPractica, setSelectedPractica] = useState<PracticaData | null>(null);
  const [filters, setFilters] = useState({ servicio: '', hospital: '' });

  const uniqueServicios = useMemo(() => {
    const servicios = [...new Set(practicas.map(p => p.id_servicio))];
    return servicios.filter(Boolean);
  }, [practicas]);

  const uniqueHospitales = useMemo(() => {
    const hospitales = [...new Set(practicas.map(p => p.id_hosp))];
    return hospitales.filter(Boolean);
  }, [practicas]);

  const filteredPracticas = useMemo(() => {
    return practicas.filter(p => {
      if (filters.servicio && p.id_servicio !== filters.servicio) return false;
      if (filters.hospital && p.id_hosp !== filters.hospital) return false;
      return true;
    });
  }, [practicas, filters]);

  const handleFileUpload = (file: UploadFile) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = e.target?.result;
      const workbook = XLSX.read(data, { type: 'binary' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet) as Record<string, unknown>[];

      const parsedPracticas: PracticaData[] = jsonData.map((row) => ({
        practica: String(row['practica'] || row['Práctica'] || ''),
        id_hosp: String(row['id_hosp'] || row['id_hospital'] || ''),
        id_servicio: String(row['id_servicio'] || row['id_service'] || ''),
        id_sct: String(row['id_sct'] || ''),
        term_sct: String(row['term_sct'] || row['termino_sct'] || ''),
      }));

      setPracticas(parsedPracticas);
    };
    if (file.originFileObj) {
      reader.readAsBinaryString(file.originFileObj);
    }
    return false;
  };

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: '#f5f5f5' }}>
      <Card style={{ borderRadius: 0, marginBottom: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Title level={2} style={{ margin: 0 }}>Prácticas PBA</Title>
          <Upload
            accept=".xlsx,.xls"
            showUploadList={false}
            beforeUpload={() => false}
            onChange={({ file }) => handleFileUpload(file)}
          >
            <Button type="primary" icon={<UploadOutlined />}>
              Cargar Excel
            </Button>
          </Upload>
        </div>
      </Card>

      {practicas.length > 0 && (
        <Card size="small" style={{ borderRadius: 0, marginBottom: 0 }}>
          <Space size="middle">
            <div>
              <span style={{ marginRight: 8 }}>Servicio:</span>
              <Select
                style={{ width: 200 }}
                value={filters.servicio}
                onChange={(value) => setFilters({ ...filters, servicio: value })}
                allowClear
                placeholder="Todos"
              >
                {uniqueServicios.map(s => (
                  <Select.Option key={s} value={s}>{s}</Select.Option>
                ))}
              </Select>
            </div>
            <div>
              <span style={{ marginRight: 8 }}>Hospital:</span>
              <Select
                style={{ width: 200 }}
                value={filters.hospital}
                onChange={(value) => setFilters({ ...filters, hospital: value })}
                allowClear
                placeholder="Todos"
              >
                {uniqueHospitales.map(h => (
                  <Select.Option key={h} value={h}>{h}</Select.Option>
                ))}
              </Select>
            </div>
          </Space>
        </Card>
      )}

      <Row style={{ flex: 1, overflow: 'hidden' }}>
        <Col span={12} style={{ height: '100%', overflowY: 'auto', background: '#fff', padding: '16px' }}>
          <PracticeList
            practices={filteredPracticas}
            selectedPractice={selectedPractica}
            onSelect={setSelectedPractica}
          />
        </Col>
        <Col span={12} style={{ height: '100%', overflowY: 'auto', background: '#f5f5f5', padding: '24px' }}>
          <PracticeDetail practice={selectedPractica} />
        </Col>
      </Row>
    </div>
  );
};
