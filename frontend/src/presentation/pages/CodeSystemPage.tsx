import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Typography, Card, Modal, 
  Upload, message, Popconfirm, Tag, Input,
  Spin, Progress, Drawer, List, Divider
} from 'antd';
import { 
  UploadOutlined, ReloadOutlined, DeleteOutlined, 
  EyeOutlined, SearchOutlined, CloudUploadOutlined
} from '@ant-design/icons';
import { sctApi } from '../../infrastructure/api/terminologyApi';

const { Title, Text } = Typography;
const { Search } = Input;

interface SCTEdition {
  id: string;
  edition_date: string;
  title: string;
  concept_count: number;
  status: string;
}

interface SCTConcept {
  id: string;
  code: string;
  display: string;
  synonyms?: string[];
}

interface ConceptDetail {
  id: string;
  code: string;
  display: string;
  descriptions: Array<{
    id: string;
    term: string;
    typeId: string;
    acceptability: string;
  }>;
}


const CodeSystemPage: React.FC = () => {
  const [editions, setEditions] = useState<SCTEdition[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedEdition, setSelectedEdition] = useState<string | null>(null);
  const [concepts, setConcepts] = useState<SCTConcept[]>([]);
  const [conceptsLoading, setConceptsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [hierarchyFilter, setHierarchyFilter] = useState('');
  
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedConcept, setSelectedConcept] = useState<ConceptDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    fetchEditions();
  }, []);

  useEffect(() => {
    if (selectedEdition) {
      fetchConcepts();
    }
  }, [selectedEdition]);

  const fetchEditions = async () => {
    setLoading(true);
    try {
      const response = await sctApi.listEditions();
      console.log('Editions response:', response.data);
      setEditions(response.data);
      if (response.data.length > 0 && !selectedEdition) {
        setSelectedEdition(response.data[0].edition_date);
      }
    } catch (error) {
      console.error('Error loading editions:', error);
      message.error('Error al cargar ediciones SCT');
    } finally {
      setLoading(false);
    }
  };


  const fetchConcepts = async (search?: string, hierarchy?: string) => {
    if (!selectedEdition) return;
    setConceptsLoading(true);
    try {
      const response = await sctApi.listConcepts(selectedEdition, {
        search: search || searchTerm || undefined,
        hierarchy: hierarchy || hierarchyFilter || undefined,
        limit: 100
      });
      console.log('Concepts response:', response.data);
      setConcepts(response.data.concepts);
    } catch (error) {
      console.error('Error loading concepts:', error);
      message.error('Error al cargar conceptos');
    } finally {
      setConceptsLoading(false);
    }
  };

  const handleSearch = (value: string) => {
    setSearchTerm(value);
    fetchConcepts(value, hierarchyFilter);
  };

  const handleHierarchyChange = (value: string) => {
    setHierarchyFilter(value);
    fetchConcepts(searchTerm, value);
  };

  const fetchConceptDetail = async (conceptId: string) => {
    if (!selectedEdition) return;
    setDetailLoading(true);
    setIsDetailOpen(true);
    try {
      const response = await sctApi.getConceptDetail(selectedEdition, conceptId);
      setSelectedConcept(response.data);
    } catch {
      message.error('Error al cargar detalle del concepto');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleUpload = async (file: File) => {
    setIsUploading(true);
    setUploadProgress(0);
    setUploadStatus('Subiendo archivo...');
    
    try {
      const response = await sctApi.uploadEdition(file, (percent) => {
        setUploadProgress(percent);
        if (percent === 100) {
          setUploadStatus('Procesando edición SCT...');
        }
      });
      
      if (response.data.success) {
        message.success(`Edición ${response.data.edition_date} cargada correctamente`);
        setIsUploadModalOpen(false);
        fetchEditions();
        setSelectedEdition(response.data.edition_date);
      }
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { detail?: string } } };
      message.error(axiosError.response?.data?.detail || 'Error al procesar edición');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
      setUploadStatus('');
    }
    
    return false;
  };

  const handleDeleteEdition = async (editionDate: string) => {
    try {
      await sctApi.deleteEdition(editionDate);
      message.success('Edición eliminada');
      fetchEditions();
      if (selectedEdition === editionDate) {
        setSelectedEdition(null);
        setConcepts([]);
      }
    } catch {
      message.error('Error al eliminar edición');
    }
  };

  const editionColumns = [
    {
      title: 'Edición',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
      render: (text: string, record: SCTEdition) => (
        <div>
          <Text strong>{text}</Text>
          <br />
          <Text type="secondary" style={{ fontSize: 12 }}>{record.edition_date}</Text>
        </div>
      )
    },
    {
      title: 'Conceptos',
      dataIndex: 'concept_count',
      key: 'concept_count',
      width: 100,
      render: (count: number) => (
        <Tag color="blue">{count?.toLocaleString() || 0}</Tag>
      )
    },
    {
      title: '',
      key: 'actions',
      width: 80,
      render: (_: unknown, record: SCTEdition) => (
        <Popconfirm
          title="¿Eliminar esta edición?"
          description="Se eliminarán todas las tablas asociadas"
          onConfirm={() => handleDeleteEdition(record.edition_date)}
        >
          <Button type="text" danger icon={<DeleteOutlined />} size="small" />
        </Popconfirm>
      )
    }
  ];

  const conceptColumns = [
    {
      title: 'SCT ID',
      dataIndex: 'code',
      key: 'code',
      width: 150,
      render: (text: string) => <Text code>{text}</Text>
    },
    {
      title: 'Término Preferido',
      dataIndex: 'display',
      key: 'display',
      ellipsis: true
    },
    {
      title: 'Sinónimos',
      dataIndex: 'synonyms',
      key: 'synonyms',
      width: 80,
      render: (synonyms: string[]) => (
        <Tag>{synonyms?.length || 0}</Tag>
      )
    },
    {
      title: '',
      key: 'actions',
      width: 50,
      render: (_: unknown, record: SCTConcept) => (
        <Button 
          type="text" 
          icon={<EyeOutlined />} 
          onClick={() => fetchConceptDetail(record.code)}
        />
      )
    }
  ];

  return (
    <div style={{ padding: 24, height: '100vh', overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>CodeSystem - SNOMED CT</Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchEditions}>
            Actualizar
          </Button>
          <Button 
            type="primary" 
            icon={<CloudUploadOutlined />} 
            onClick={() => setIsUploadModalOpen(true)}
          >
            Subir Edición SCT
          </Button>
        </Space>
      </div>

      <div style={{ display: 'flex', gap: 16 }}>
        {/* Left Panel - Editions List */}
        <Card 
          title="Ediciones Cargadas" 
          style={{ width: 350 }}
          size="small"
        >
          <Table
            dataSource={editions}
            columns={editionColumns}
            rowKey="edition_date"
            loading={loading}
            size="small"
            pagination={false}
            onRow={(record) => ({
              onClick: () => setSelectedEdition(record.edition_date),
              style: { 
                cursor: 'pointer',
                background: selectedEdition === record.edition_date ? '#e6f7ff' : undefined
              }
            })}
          />
        </Card>

        {/* Right Panel - Concepts Browser */}
        <Card 
          title={selectedEdition ? `Conceptos - Edición ${selectedEdition}` : 'Selecciona una edición'}
          style={{ flex: 1 }}
          extra={
            selectedEdition && (
              <Text type="secondary">{concepts.length} conceptos mostrados</Text>
            )
          }
        >
          {selectedEdition ? (
            <>
              <Space style={{ marginBottom: 16, width: '100%' }} wrap>
                <Search
                  placeholder="Buscar por término..."
                  allowClear
                  onSearch={handleSearch}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ width: 300 }}
                  enterButton={<SearchOutlined />}
                />
                <Input
                  placeholder="Filtro jerárquico (ej: procedimiento, trastorno)..."
                  allowClear
                  value={hierarchyFilter}
                  onChange={(e) => handleHierarchyChange(e.target.value)}
                  style={{ width: 350 }}
                  prefix={<SearchOutlined />}
                />
              </Space>
              
              <Table
                dataSource={concepts}
                columns={conceptColumns}
                rowKey="code"
                loading={conceptsLoading}
                size="small"
                pagination={{ pageSize: 15, showSizeChanger: false }}
                scroll={{ y: 400 }}
              />
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: 40 }}>
              <Text type="secondary">
                Selecciona una edición de la lista o sube una nueva edición SCT
              </Text>
            </div>
          )}
        </Card>
      </div>

      {/* Upload Modal */}
      <Modal
        title="Subir Edición SNOMED CT"
        open={isUploadModalOpen}
        onCancel={() => !isUploading && setIsUploadModalOpen(false)}
        footer={null}
        closable={!isUploading}
        maskClosable={!isUploading}
        width={500}
      >
        {isUploading ? (
          <div style={{ textAlign: 'center', padding: 20 }}>
            <Spin size="large" />
            <Progress 
              percent={uploadProgress} 
              status="active" 
              style={{ marginTop: 16 }}
            />
            <Text style={{ display: 'block', marginTop: 8 }}>{uploadStatus}</Text>
            <Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
              Este proceso puede tardar varios minutos...
            </Text>
          </div>
        ) : (
          <>
            <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
              Sube un archivo .zip con la edición de SNOMED CT Argentina. 
              El sistema extraerá automáticamente los archivos Snapshot necesarios.
            </Text>
            <Upload.Dragger
              accept=".zip"
              beforeUpload={handleUpload}
              showUploadList={false}
            >
              <p className="ant-upload-drag-icon">
                <UploadOutlined style={{ fontSize: 48, color: '#1890ff' }} />
              </p>
              <p className="ant-upload-text">
                Click o arrastra el archivo ZIP aquí
              </p>
              <p className="ant-upload-hint">
                Ejemplo: SnomedCT_ArgentinaEdition_20251120.zip
              </p>
            </Upload.Dragger>
          </>
        )}
      </Modal>

      {/* Concept Detail Drawer */}
      <Drawer
        title={selectedConcept ? `Concepto: ${selectedConcept.code}` : 'Detalle del Concepto'}
        placement="right"
        width={500}
        open={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedConcept(null);
        }}
      >
        {detailLoading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <Spin size="large" />
          </div>
        ) : selectedConcept ? (
          <div>
            <Card size="small" style={{ marginBottom: 16 }}>
              <Text strong>SCT ID: </Text>
              <Text code copyable>{selectedConcept.code}</Text>
            </Card>
            
            <Card size="small" title="Término Preferido" style={{ marginBottom: 16 }}>
              <Text style={{ fontSize: 16 }}>{selectedConcept.display}</Text>
            </Card>
            
            <Divider>Todas las Descripciones</Divider>
            
            <List
              dataSource={selectedConcept.descriptions}
              renderItem={(desc) => (
                <List.Item>
                  <List.Item.Meta
                    title={
                      <Space>
                        <Text>{desc.term}</Text>
                        <Tag color={desc.acceptability === 'preferido' ? 'green' : 'default'}>
                          {desc.acceptability}
                        </Tag>
                      </Space>
                    }
                    description={
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        ID: {desc.id}
                      </Text>
                    }
                  />
                </List.Item>
              )}
            />
          </div>
        ) : null}
      </Drawer>
    </div>
  );
};

export default CodeSystemPage;
