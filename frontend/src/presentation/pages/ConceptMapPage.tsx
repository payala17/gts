import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Typography, Card, Modal, Form, Input, 
  message, Popconfirm, Tag, Select, Spin, Tooltip, Upload
} from 'antd';
import { 
  PlusOutlined, ReloadOutlined, DeleteOutlined, 
  EyeOutlined, SyncOutlined, EditOutlined, UploadOutlined
} from '@ant-design/icons';
import { conceptMapApi, valueSetApi, sctApi } from '../../infrastructure/api/terminologyApi';

const { Title, Text } = Typography;

interface ConceptMapItem {
  id: string;
  url: string;
  title?: string;
  status: string;
  mapping_count?: number;
  mapped_count?: number;
}

interface ValueSetItem {
  id: string;
  url: string;
  title?: string;
}

interface MappingElement {
  code: string;
  display?: string;
  target?: Array<{
    code: string;
    display?: string;
    equivalence: string;
  }>;
  sourceSystem?: string;
  targetSystem?: string;
  targetCount?: number;
}

interface SCTEdition {
  edition_date: string;
  title: string;
}

const ConceptMapPage: React.FC = () => {
  const [conceptMaps, setConceptMaps] = useState<ConceptMapItem[]>([]);
  const [valueSets, setValueSets] = useState<ValueSetItem[]>([]);
  const [sctEditions, setSctEditions] = useState<SCTEdition[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCM, setSelectedCM] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingElement, setEditingElement] = useState<MappingElement | null>(null);
  const [form] = Form.useForm();
  const [editForm] = Form.useForm();
  const [uploadForm] = Form.useForm();
  
  // Estados para upload Excel
  const [uploadStep, setUploadStep] = useState<'upload' | 'configure'>('upload');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [excelColumns, setExcelColumns] = useState<string[]>([]);
  const [excelPreview, setExcelPreview] = useState<Record<string, unknown>[]>([]);
  const [nameMode, setNameMode] = useState<'manual' | 'column'>('manual');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchConceptMaps();
    fetchValueSets();
    fetchSctEditions();
  }, []);

  const fetchSctEditions = async () => {
    try {
      const response = await sctApi.listEditions();
      setSctEditions(response.data);
    } catch {
      console.error('Error loading SCT editions');
    }
  };

  const fetchConceptMaps = async () => {
    setLoading(true);
    try {
      const response = await conceptMapApi.list();
      setConceptMaps(response.data);
    } catch {
      message.error('Error al cargar ConceptMaps');
    } finally {
      setLoading(false);
    }
  };

  const fetchValueSets = async () => {
    try {
      const response = await valueSetApi.list();
      setValueSets(response.data);
    } catch {
      console.error('Error loading ValueSets');
    }
  };

  const fetchDetail = async (id: string) => {
    setDetailLoading(true);
    setSelectedCM(id);
    try {
      const response = await conceptMapApi.get(id);
      setDetailData(response.data);
    } catch {
      message.error('Error al cargar detalle');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await conceptMapApi.delete(id);
      message.success('ConceptMap eliminado');
      fetchConceptMaps();
      if (selectedCM === id) {
        setSelectedCM(null);
        setDetailData(null);
      }
    } catch {
      message.error('Error al eliminar');
    }
  };

  const handleSync = async (id: string) => {
    try {
      const result = await conceptMapApi.sync(id);
      message.success(`Sincronizado: ${result.data.changes} cambios`);
      fetchDetail(id);
      fetchConceptMaps();
    } catch (error: unknown) {
      const axiosError = error as { response?: { status?: number } };
      if (axiosError.response?.status === 412) {
        message.error('Conflicto de versión. Recarga y reintenta.');
      } else {
        message.error('Error al sincronizar');
      }
    }
  };

  const handleCreateFromVS = async (values: {
    id: string;
    title: string;
    valuesetId: string;
    targetSystem?: string;
  }) => {
    try {
      await conceptMapApi.createFromValueSet({
        id: values.id,
        title: values.title,
        valueset_id: values.valuesetId,
        target_system_url: values.targetSystem || 'http://snomed.info/sct'
      });
      message.success('ConceptMap creado');
      setIsModalOpen(false);
      form.resetFields();
      fetchConceptMaps();
    } catch {
      message.error('Error al crear');
    }
  };

  const handleEditTargets = async (values: { targets: string }) => {
    if (!selectedCM || !editingElement || !detailData) return;
    
    try {
      const targets = values.targets.split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .map(line => {
          const [code, display] = line.split('|').map(s => s.trim());
          return { code, display: display || '', equivalence: 'equivalent' };
        });
      
      // Update the detail data locally and save
      const groups = (detailData.group as Array<{
        source: string;
        target: string;
        element: MappingElement[];
      }>) || [];
      
      const updatedGroups = groups.map(g => ({
        ...g,
        element: g.element.map(e => 
          e.code === editingElement.code 
            ? { ...e, target: targets }
            : e
        )
      }));
      
      await conceptMapApi.updateMappings(selectedCM, updatedGroups);
      message.success('Targets actualizados');
      setIsEditModalOpen(false);
      fetchDetail(selectedCM);
      fetchConceptMaps();
    } catch {
      message.error('Error al actualizar');
    }
  };

  const getElements = (): MappingElement[] => {
    if (!detailData) return [];
    const groups = detailData.group as Array<{
      source: string;
      target: string;
      element: MappingElement[];
    }> | undefined;
    if (!groups) return [];
    
    const elements: MappingElement[] = [];
    groups.forEach(g => {
      (g.element || []).forEach(e => {
        elements.push({
          ...e,
          sourceSystem: g.source,
          targetSystem: g.target,
          targetCount: (e.target || []).length
        });
      });
    });
    return elements;
  };

  const openEditModal = (element: MappingElement) => {
    setEditingElement(element);
    const targetsText = (element.target || [])
      .map(t => `${t.code}|${t.display || ''}`)
      .join('\n');
    editForm.setFieldsValue({ targets: targetsText });
    setIsEditModalOpen(true);
  };

  const handleAnalyzeExcel = async (file: File) => {
    try {
      const response = await valueSetApi.analyzeExcel(file);
      setUploadedFile(file);
      setExcelColumns(response.data.columns || []);
      setExcelPreview(response.data.preview || []);
      setUploadStep('configure');
    } catch {
      message.error('Error al analizar archivo Excel');
    }
    return false;
  };

  const handleCreateFromExcel = async () => {
    const formValues = uploadForm.getFieldsValue();
    
    if (nameMode === 'manual' && !formValues.conceptmapName) {
      message.warning('Ingresa un nombre para el ConceptMap');
      return;
    }
    if (nameMode === 'column' && !formValues.nameColumn) {
      message.warning('Selecciona una columna para agrupar');
      return;
    }
    if (!formValues.sourceCodeColumn || !formValues.targetCodeColumn) {
      message.warning('Selecciona las columnas de código origen y destino');
      return;
    }
    
    if (!uploadedFile) {
      message.warning('No hay archivo seleccionado');
      return;
    }

    setUploading(true);
    try {
      const config = {
        name_mode: nameMode,
        conceptmap_name: nameMode === 'manual' ? formValues.conceptmapName : undefined,
        name_column: nameMode === 'column' ? formValues.nameColumn : undefined,
        source_system: formValues.sourceSystem || 'http://example.org/local',
        source_code_column: formValues.sourceCodeColumn,
        source_display_column: formValues.sourceDisplayColumn || undefined,
        target_system: formValues.targetSystem || 'http://snomed.info/sct',
        target_code_column: formValues.targetCodeColumn,
        target_display_column: formValues.targetDisplayColumn || undefined,
        equivalence_column: formValues.equivalenceColumn || undefined
      };
      
      const result = await conceptMapApi.createFromExcel(uploadedFile, config);
      
      if (result.data.success) {
        message.success(`Se crearon ${result.data.conceptmaps_created || 1} ConceptMap(s)`);
        fetchConceptMaps();
        setIsUploadModalOpen(false);
        setUploadStep('upload');
        setUploadedFile(null);
        setExcelColumns([]);
        setExcelPreview([]);
        uploadForm.resetFields();
      }
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { detail?: string } } };
      message.error(axiosError.response?.data?.detail || 'Error al crear ConceptMap(s)');
    } finally {
      setUploading(false);
    }
  };

  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      render: (text: string) => <Text code>{text}</Text>
    },
    {
      title: 'Título',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true
    },
    {
      title: 'Estado',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={status === 'active' ? 'green' : 'orange'}>{status}</Tag>
      )
    },
    {
      title: 'Mapeos',
      key: 'mappings',
      render: (_: unknown, record: ConceptMapItem) => (
        <Space>
          <Tag color="blue">{record.mapped_count || 0}</Tag>
          <Text type="secondary">/ {record.mapping_count || 0}</Text>
        </Space>
      )
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 150,
      render: (_: unknown, record: ConceptMapItem) => (
        <Space>
          <Tooltip title="Ver detalle">
            <Button 
              type="text" 
              icon={<EyeOutlined />} 
              onClick={() => fetchDetail(record.id)}
            />
          </Tooltip>
          <Tooltip title="Sincronizar con ValueSet">
            <Button 
              type="text" 
              icon={<SyncOutlined />} 
              onClick={() => handleSync(record.id)}
            />
          </Tooltip>
          <Popconfirm
            title="¿Eliminar este ConceptMap?"
            onConfirm={() => handleDelete(record.id)}
          >
            <Button type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      )
    }
  ];

  const elementColumns = [
    {
      title: 'Código Origen',
      dataIndex: 'code',
      key: 'code',
      width: 120,
      render: (text: string) => <Text code>{text}</Text>
    },
    {
      title: 'Display',
      dataIndex: 'display',
      key: 'display',
      ellipsis: true
    },
    {
      title: 'Targets',
      dataIndex: 'targetCount',
      key: 'targetCount',
      width: 80,
      render: (count: number) => (
        <Tag color={count > 0 ? 'blue' : 'default'}>{count || 0}</Tag>
      )
    },
    {
      title: '',
      key: 'actions',
      width: 50,
      render: (_: unknown, record: MappingElement) => (
        <Button 
          type="text" 
          size="small"
          icon={<EditOutlined />} 
          onClick={() => openEditModal(record)}
        />
      )
    }
  ];

  return (
    <div style={{ padding: 24, height: '100vh', overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>ConceptMap</Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchConceptMaps}>
            Actualizar
          </Button>
          <Button onClick={() => setIsUploadModalOpen(true)} icon={<UploadOutlined />}>
            Desde XLSX
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsModalOpen(true)}>
            Desde ValueSet
          </Button>
        </Space>
      </div>

      <div style={{ display: 'flex', gap: 16 }}>
        <Card style={{ flex: 1 }}>
          <Table
            dataSource={conceptMaps}
            columns={columns}
            rowKey="id"
            loading={loading}
            size="small"
            pagination={{ pageSize: 10 }}
            onRow={(record) => ({
              onClick: () => fetchDetail(record.id),
              style: { cursor: 'pointer' }
            })}
          />
        </Card>

        {selectedCM && (
          <Card 
            title={`Mapeo: ${selectedCM}`}
            style={{ flex: 1, maxHeight: 600, overflow: 'auto' }}
            extra={
              <Space>
                <Text type="secondary">{getElements().length} elementos</Text>
                <Button 
                  size="small" 
                  icon={<SyncOutlined />}
                  onClick={() => handleSync(selectedCM)}
                >
                  Sync
                </Button>
              </Space>
            }
          >
            {detailLoading ? (
              <Spin />
            ) : (
              <Table
                dataSource={getElements()}
                columns={elementColumns}
                rowKey="code"
                size="small"
                pagination={{ pageSize: 15 }}
                expandable={{
                  expandedRowRender: (record) => (
                    <div style={{ padding: 8 }}>
                      <Text strong>Targets:</Text>
                      {(record.target || []).length === 0 ? (
                        <Text type="secondary"> Sin mapear</Text>
                      ) : (
                        <ul style={{ margin: '8px 0', paddingLeft: 20 }}>
                          {record.target?.map((t, i) => (
                            <li key={i}>
                              <Text code>{t.code}</Text>
                              {t.display && <Text type="secondary"> - {t.display}</Text>}
                              <Tag style={{ marginLeft: 8 }}>
                                {t.equivalence || 'equivalent'}
                              </Tag>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                }}
              />
            )}
          </Card>
        )}
      </div>

      {/* Modal Crear desde ValueSet */}
      <Modal
        title="Crear ConceptMap desde ValueSet"
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleCreateFromVS}
        >
          <Form.Item name="valuesetId" label="ValueSet Origen" rules={[{ required: true }]}>
            <Select placeholder="Seleccionar ValueSet">
              {valueSets.map(vs => (
                <Select.Option key={vs.id} value={vs.id}>{vs.id}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="id" label="ID del ConceptMap" rules={[{ required: true }]}>
            <Input placeholder="cm-ejemplo" />
          </Form.Item>
          <Form.Item name="title" label="Título" rules={[{ required: true }]}>
            <Input placeholder="Mapeo de ejemplo a SNOMED" />
          </Form.Item>
          <Form.Item name="targetSystem" label="Sistema Target">
            <Input placeholder="http://snomed.info/sct" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>Crear</Button>
        </Form>
      </Modal>

      {/* Modal Editar Targets */}
      <Modal
        title={`Editar Targets: ${editingElement?.code}`}
        open={isEditModalOpen}
        onCancel={() => setIsEditModalOpen(false)}
        footer={null}
      >
        <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
          Ingresa un target por línea en formato: código|display
        </Text>
        <Form
          form={editForm}
          layout="vertical"
          onFinish={handleEditTargets}
        >
          <Form.Item name="targets">
            <Input.TextArea 
              rows={6} 
              placeholder={"123456|Diagnóstico ejemplo\n789012|Otro diagnóstico"}
            />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>Guardar</Button>
        </Form>
      </Modal>

      {/* Modal Upload XLSX */}
      <Modal
        title="Crear ConceptMap desde XLSX"
        open={isUploadModalOpen}
        onCancel={() => {
          setIsUploadModalOpen(false);
          setUploadStep('upload');
          setUploadedFile(null);
          setExcelColumns([]);
          setExcelPreview([]);
          uploadForm.resetFields();
        }}
        footer={null}
        width={900}
      >
        {uploadStep === 'upload' && (
          <Upload.Dragger
            accept=".xlsx"
            beforeUpload={handleAnalyzeExcel}
            showUploadList={false}
          >
            <p className="ant-upload-drag-icon">
              <UploadOutlined style={{ fontSize: 48, color: '#1890ff' }} />
            </p>
            <p className="ant-upload-text">Arrastra un archivo .xlsx con mapeos</p>
            <p className="ant-upload-hint">
              Ejemplo: columnas id, TEXTO_BUSCADO, Best_ID, Best_Term, Relationship, grupo
            </p>
          </Upload.Dragger>
        )}

        {uploadStep === 'configure' && (
          <>
            <Card size="small" style={{ marginBottom: 16 }}>
              <Text strong>Archivo: </Text>
              <Text>{uploadedFile?.name}</Text>
              <Button type="link" size="small" onClick={() => {
                setUploadStep('upload');
                setExcelColumns([]);
                setExcelPreview([]);
                setUploadedFile(null);
              }}>Cambiar</Button>
            </Card>

            <Form form={uploadForm} layout="vertical">
              {/* Modo de nombre */}
              <Form.Item name="nameMode" label="Nombre del ConceptMap" initialValue="manual">
                <Select onChange={(v) => setNameMode(v)}>
                  <Select.Option value="manual">Nombre manual (un solo ConceptMap)</Select.Option>
                  <Select.Option value="column">Agrupar por columna (múltiples ConceptMaps)</Select.Option>
                </Select>
              </Form.Item>

              {nameMode === 'manual' ? (
                <Form.Item name="conceptmapName" label="Nombre del ConceptMap" rules={[{ required: true }]}>
                  <Input placeholder="cm-mi-mapeo" />
                </Form.Item>
              ) : (
                <Form.Item name="nameColumn" label="Columna para agrupar" rules={[{ required: true }]}>
                  <Select placeholder="Seleccionar columna">
                    {excelColumns.map(col => (
                      <Select.Option key={col} value={col}>{col}</Select.Option>
                    ))}
                  </Select>
                </Form.Item>
              )}

              {/* Source Config */}
              <Card size="small" title="Configuración Origen" style={{ marginBottom: 16 }}>
                <Form.Item name="sourceSystem" label="Sistema Origen" initialValue="http://example.org/local">
                  <Input placeholder="http://example.org/local" />
                </Form.Item>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Form.Item name="sourceCodeColumn" label="Columna Código" style={{ flex: 1 }} rules={[{ required: true }]}>
                    <Select placeholder="Columna de código origen">
                      {excelColumns.map(col => (
                        <Select.Option key={col} value={col}>{col}</Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                  <Form.Item name="sourceDisplayColumn" label="Columna Display" style={{ flex: 1 }}>
                    <Select placeholder="Columna de display origen" allowClear>
                      {excelColumns.map(col => (
                        <Select.Option key={col} value={col}>{col}</Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                </div>
              </Card>

              {/* Target Config */}
              <Card size="small" title="Configuración Destino" style={{ marginBottom: 16 }}>
                <Form.Item name="targetSystem" label="Sistema Destino" initialValue="http://snomed.info/sct">
                  <Select>
                    <Select.Option value="http://snomed.info/sct">SNOMED CT</Select.Option>
                    <Select.Option value="http://loinc.org">LOINC</Select.Option>
                    <Select.Option value="http://hl7.org/fhir/sid/icd-10">ICD-10</Select.Option>
                    {sctEditions.map(ed => (
                      <Select.Option key={ed.edition_date} value={`http://snomed.info/sct/${ed.edition_date}`}>
                        SCT Argentina {ed.edition_date}
                      </Select.Option>
                    ))}
                  </Select>
                </Form.Item>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Form.Item name="targetCodeColumn" label="Columna Código" style={{ flex: 1 }} rules={[{ required: true }]}>
                    <Select placeholder="Columna de código destino">
                      {excelColumns.map(col => (
                        <Select.Option key={col} value={col}>{col}</Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                  <Form.Item name="targetDisplayColumn" label="Columna Display" style={{ flex: 1 }}>
                    <Select placeholder="Columna de display destino" allowClear>
                      {excelColumns.map(col => (
                        <Select.Option key={col} value={col}>{col}</Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                </div>
              </Card>

              {/* Equivalence */}
              <Form.Item name="equivalenceColumn" label="Columna de Equivalencia (opcional)">
                <Select placeholder="Columna con tipo de relación" allowClear>
                  {excelColumns.map(col => (
                    <Select.Option key={col} value={col}>{col}</Select.Option>
                  ))}
                </Select>
              </Form.Item>

              {/* Preview */}
              {excelPreview.length > 0 && (
                <Card size="small" title="Vista previa (primeras 5 filas)" style={{ marginBottom: 16 }}>
                  <Table
                    dataSource={excelPreview}
                    columns={excelColumns.slice(0, 6).map(col => ({
                      title: col,
                      dataIndex: col,
                      key: col,
                      ellipsis: true,
                      width: 120
                    }))}
                    size="small"
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    rowKey={(_, idx) => String(idx)}
                  />
                </Card>
              )}

              <Button 
                type="primary" 
                block 
                onClick={handleCreateFromExcel}
                loading={uploading}
              >
                Crear ConceptMap(s)
              </Button>
            </Form>
          </>
        )}
      </Modal>
    </div>
  );
};

export default ConceptMapPage;
