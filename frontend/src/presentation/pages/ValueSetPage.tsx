import React, { useState, useEffect } from 'react';
import { 
  Table, Button, Space, Typography, Card, Modal, Form, Input, 
  Upload, message, Popconfirm, Tag, Select, Spin, List, Progress, Dropdown
} from 'antd';
import { 
  PlusOutlined, UploadOutlined, ReloadOutlined, 
  DeleteOutlined, EyeOutlined, CheckCircleOutlined,
  CloseCircleOutlined, CloseOutlined, DownOutlined,
  FileExcelOutlined, ApartmentOutlined, FormOutlined,
  DownloadOutlined, EditOutlined
} from '@ant-design/icons';
import { valueSetApi, codeSystemApi, sctApi, masterTableApi } from '../../infrastructure/api/terminologyApi';

const { Title, Text } = Typography;
const { TextArea } = Input;

interface ValueSetItem {
  id: string;
  url: string;
  title?: string;
  status: string;
  concept_count?: number;
  invalid_count?: number;
}

interface CodeSystemItem {
  id: string;
  url: string;
  title?: string;
}

interface ConceptItem {
  code: string;
  display?: string;
  system?: string;
  properties?: Record<string, string[]>;
}

interface ValidationResult {
  valid_count: number;
  invalid_count: number;
  invalid_codes: string[];
}

interface SCTEdition {
  edition_date: string;
  title: string;
}

interface CSMapping {
  id: number;
  codesystemId: string;
  codeColumn: string;
  displayColumn: string;
}

interface PropertyMapping {
  id: number;
  column: string;
  name: string;
  masterTable: string;
}

interface MasterTableType {
  type: string;
}

interface InvalidCode {
  code: string;
  display: string;
  codesystem: string;
  valueset: string;
}

const ValueSetPage: React.FC = () => {
  const [valueSets, setValueSets] = useState<ValueSetItem[]>([]);
  const [codeSystems, setCodeSystems] = useState<CodeSystemItem[]>([]);
  const [sctEditions, setSctEditions] = useState<SCTEdition[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedVS, setSelectedVS] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isHierarchyModalOpen, setIsHierarchyModalOpen] = useState(false);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [form] = Form.useForm();
  const [hierarchyForm] = Form.useForm();
  const [uploadForm] = Form.useForm();
  
  // Estados para el nuevo modal de upload
  const [uploadStep, setUploadStep] = useState<'upload' | 'configure'>('upload');
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [excelColumns, setExcelColumns] = useState<string[]>([]);
  const [excelPreview, setExcelPreview] = useState<Record<string, unknown>[]>([]);
  const [nameMode, setNameMode] = useState<'manual' | 'column'>('manual');
  const [csMappings, setCsMappings] = useState<CSMapping[]>([
    { id: 1, codesystemId: '', codeColumn: '', displayColumn: '' }
  ]);
  const [propertyMappings, setPropertyMappings] = useState<PropertyMapping[]>([]);
  const [masterTableTypes, setMasterTableTypes] = useState<MasterTableType[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sourceMode, setSourceMode] = useState<'codesystem' | 'mastertable'>('codesystem');
  const [masterTableMapping, setMasterTableMapping] = useState<{
    tableType: string;
    codeColumn: string;
    displayColumn: string;
  }>({ tableType: '', codeColumn: '', displayColumn: '' });
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [invalidCodes, setInvalidCodes] = useState<InvalidCode[]>([]);
  const [detailInvalidCodes, setDetailInvalidCodes] = useState<string[]>([]);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [editCodeValue, setEditCodeValue] = useState('');
  const [codeDescriptions, setCodeDescriptions] = useState<{term: string; type: string}[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [detailPanelWidth, setDetailPanelWidth] = useState(500);
  const [isResizing, setIsResizing] = useState(false);
  const [titleEnrichment, setTitleEnrichment] = useState<{
    masterTable: string;
    displayColumn: string;
  }>({ masterTable: '', displayColumn: '' });

  useEffect(() => {
    fetchValueSets();
    fetchCodeSystems();
    fetchSctEditions();
    fetchMasterTableTypes();
  }, []);

  const fetchMasterTableTypes = async () => {
    try {
      const response = await masterTableApi.listTypes();
      setMasterTableTypes(response.data);
    } catch {
      console.error('Error loading master table types');
    }
  };

  const fetchSctEditions = async () => {
    try {
      const response = await sctApi.listEditions();
      setSctEditions(response.data);
    } catch {
      console.error('Error loading SCT editions');
    }
  };

  const fetchValueSets = async () => {
    setLoading(true);
    try {
      const response = await valueSetApi.list();
      setValueSets(response.data);
    } catch {
      message.error('Error al cargar ValueSets');
    } finally {
      setLoading(false);
    }
  };

  const fetchCodeSystems = async () => {
    try {
      const response = await codeSystemApi.list();
      setCodeSystems(response.data);
    } catch {
      console.error('Error loading CodeSystems');
    }
  };

  const fetchDetail = async (id: string) => {
    setDetailLoading(true);
    setSelectedVS(id);
    setDetailInvalidCodes([]);
    try {
      const detailResponse = await valueSetApi.get(id);
      setDetailData(detailResponse.data);
      
      // Validate codes separately to not block detail loading
      try {
        const validationResponse = await valueSetApi.validate(id);
        const invalidCodesList = (validationResponse.data.invalid_codes || []).map(
          (ic: { code: string }) => ic.code
        );
        setDetailInvalidCodes(invalidCodesList);
      } catch (validationError) {
        console.error('Error validating codes:', validationError);
      }
    } catch {
      message.error('Error al cargar detalle');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleLookupCode = async (code: string) => {
    if (!selectedVS || !code.trim()) return;
    setLookupLoading(true);
    setCodeDescriptions([]);
    try {
      const response = await valueSetApi.lookupCode(selectedVS, code.trim());
      setCodeDescriptions(response.data.descriptions || []);
      if (response.data.descriptions?.length === 0) {
        message.warning('Código no encontrado en el CodeSystem');
      }
    } catch {
      message.error('Error al buscar código');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await valueSetApi.delete(id);
      message.success('ValueSet eliminado');
      fetchValueSets();
      if (selectedVS === id) {
        setSelectedVS(null);
        setDetailData(null);
      }
    } catch {
      message.error('Error al eliminar');
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('Selecciona al menos un ValueSet');
      return;
    }
    try {
      await Promise.all(selectedRowKeys.map(id => valueSetApi.delete(id as string)));
      message.success(`${selectedRowKeys.length} ValueSet(s) eliminado(s)`);
      setSelectedRowKeys([]);
      fetchValueSets();
      if (selectedRowKeys.includes(selectedVS as string)) {
        setSelectedVS(null);
        setDetailData(null);
      }
    } catch {
      message.error('Error al eliminar');
    }
  };

  const handleDownloadExcel = async (id: string) => {
    try {
      const response = await valueSetApi.get(id);
      const vs = response.data;
      
      // Extract concepts from compose.include
      interface ConceptRow {
        code: string;
        display: string;
        [key: string]: string; // For dynamic properties
      }
      const concepts: ConceptRow[] = [];
      const allPropertyKeys = new Set<string>();
      
      const compose = vs.compose as { 
        include?: Array<{ 
          system: string; 
          concept?: Array<{ code: string; display: string; properties?: Record<string, string[]> }> 
        }> 
      };
      
      (compose?.include || []).forEach((inc) => {
        (inc.concept || []).forEach((c) => {
          const row: ConceptRow = { code: c.code, display: c.display || '' };
          // Add properties as columns
          if (c.properties) {
            Object.entries(c.properties).forEach(([key, values]) => {
              allPropertyKeys.add(key);
              row[key] = Array.isArray(values) ? values.join(', ') : String(values);
            });
          }
          concepts.push(row);
        });
      });
      
      // Build headers: code, display, then all property keys
      const headers = ['code', 'display', ...Array.from(allPropertyKeys)];
      
      // Create CSV content (Excel compatible with semicolon separator for better compatibility)
      const escapeCSV = (str: string): string => {
        if (str.includes(';') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };
      
      const csvContent = [
        headers.join(';'),
        ...concepts.map(c => headers.map(h => escapeCSV(c[h] || '')).join(';'))
      ].join('\r\n');
      
      // Add BOM for Excel UTF-8 compatibility
      const BOM = '\uFEFF';
      const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${id}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      
      message.success('ValueSet descargado');
    } catch {
      message.error('Error al descargar');
    }
  };

  const handleAnalyzeExcel = async (file: File) => {
    try {
      const result = await valueSetApi.analyzeExcel(file);
      setUploadedFile(file);
      setExcelColumns(result.data.columns || []);
      setExcelPreview(result.data.preview || []);
      setUploadStep('configure');
      // Reset mappings
      setCsMappings([{ id: 1, codesystemId: '', codeColumn: '', displayColumn: '' }]);
    } catch {
      message.error('Error al analizar archivo Excel');
    }
    return false;
  };

  const handleCreateFromExcel = async () => {
    const formValues = uploadForm.getFieldsValue();
    
    // Validate common fields
    if (nameMode === 'manual' && !formValues.valuesetName) {
      message.warning('Ingresa un nombre para el ValueSet');
      return;
    }
    if (nameMode === 'column' && !formValues.nameColumn) {
      message.warning('Selecciona una columna para agrupar');
      return;
    }
    
    // Validate based on source mode
    if (sourceMode === 'codesystem') {
      if (!csMappings.some(m => m.codesystemId && m.codeColumn)) {
        message.warning('Configura al menos un CodeSystem con su columna de código');
        return;
      }
    } else {
      // Master table mode
      if (!masterTableMapping.tableType || !masterTableMapping.codeColumn) {
        message.warning('Selecciona una tabla maestra y la columna de código');
        return;
      }
    }
    
    if (!uploadedFile) {
      message.warning('No hay archivo seleccionado');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadStatus('Preparando datos...');
    
    // Simulate progress while waiting for backend
    const progressInterval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev < 20) {
          setUploadStatus('Leyendo archivo Excel...');
          return prev + 5;
        } else if (prev < 40) {
          setUploadStatus('Validando códigos...');
          return prev + 3;
        } else if (prev < 60) {
          setUploadStatus('Consultando tablas maestras...');
          return prev + 2;
        } else if (prev < 80) {
          setUploadStatus('Procesando conceptos...');
          return prev + 1;
        } else if (prev < 95) {
          setUploadStatus('Guardando ValueSet...');
          return prev + 0.5;
        }
        return prev;
      });
    }, 200);
    
    try {
      const config = {
        name_mode: nameMode,
        valueset_name: nameMode === 'manual' ? formValues.valuesetName : undefined,
        name_column: nameMode === 'column' ? formValues.nameColumn : undefined,
        title_enrichment: nameMode === 'column' && titleEnrichment.masterTable
          ? {
              master_table: titleEnrichment.masterTable,
              display_column: titleEnrichment.displayColumn || undefined
            }
          : undefined,
        source_mode: sourceMode,
        codesystem_mappings: sourceMode === 'codesystem' 
          ? csMappings
              .filter(m => m.codesystemId && m.codeColumn)
              .map(m => ({
                codesystem_id: m.codesystemId,
                code_column: m.codeColumn,
                display_column: m.displayColumn || undefined
              }))
          : undefined,
        master_table_mapping: sourceMode === 'mastertable'
          ? {
              table_type: masterTableMapping.tableType,
              code_column: masterTableMapping.codeColumn,
              display_column: masterTableMapping.displayColumn || undefined
            }
          : undefined,
        property_mappings: propertyMappings
          .filter(p => p.column && p.name)
          .map(p => ({
            column: p.column,
            name: p.name,
            master_table: p.masterTable || undefined
          }))
      };
      
      const result = await valueSetApi.createFromExcel(uploadedFile, config);
      
      clearInterval(progressInterval);
      setUploadProgress(100);
      setUploadStatus('¡Completado!');
      
      if (result.data.success) {
        const invalidCodesData = result.data.invalid_codes || [];
        setInvalidCodes(invalidCodesData);
        
        if (invalidCodesData.length > 0) {
          message.warning(`Se crearon ${result.data.valuesets_created || 1} ValueSet(s), pero ${invalidCodesData.length} código(s) no se encontraron`);
        } else {
          message.success(`Se crearon ${result.data.valuesets_created || 1} ValueSet(s)`);
        }
        
        fetchValueSets();
        
        // Don't close modal if there are invalid codes - show them
        if (invalidCodesData.length === 0) {
          setTimeout(() => {
            setIsUploadModalOpen(false);
            // Reset state
            setUploadStep('upload');
            setUploadedFile(null);
            setExcelColumns([]);
            setExcelPreview([]);
            setValidationResult(null);
            setPropertyMappings([]);
            setUploadProgress(0);
            setUploadStatus('');
            setSourceMode('codesystem');
            setMasterTableMapping({ tableType: '', codeColumn: '', displayColumn: '' });
            setTitleEnrichment({ masterTable: '', displayColumn: '' });
            uploadForm.resetFields();
          }, 500);
        }
      } else {
        setValidationResult(result.data.validation);
      }
    } catch (error: unknown) {
      clearInterval(progressInterval);
      setUploadProgress(0);
      setUploadStatus('');
      const axiosError = error as { response?: { data?: { detail?: string } } };
      message.error(axiosError.response?.data?.detail || 'Error al crear ValueSet(s)');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateFromHierarchy = async (values: {
    id: string;
    title: string;
    codesystemId: string;
    parentCodes: string;
  }) => {
    try {
      const parentCodes = values.parentCodes.split(',').map(c => c.trim()).filter(Boolean);
      await valueSetApi.createFromHierarchy({
        id: values.id,
        title: values.title,
        codesystem_id: values.codesystemId,
        parent_codes: parentCodes
      });
      message.success('ValueSet creado desde jerarquía');
      setIsHierarchyModalOpen(false);
      hierarchyForm.resetFields();
      fetchValueSets();
    } catch {
      message.error('Error al crear ValueSet');
    }
  };

  const getConcepts = (): ConceptItem[] => {
    if (!detailData) return [];
    const compose = detailData.compose as { 
      include?: Array<{ 
        system?: string; 
        concept?: Array<{ code: string; display?: string; properties?: Record<string, string[]> }> 
      }> 
    } | undefined;
    if (!compose?.include) return [];
    const allConcepts: ConceptItem[] = [];
    compose.include.forEach(inc => {
      (inc.concept || []).forEach(c => {
        allConcepts.push({ 
          code: c.code, 
          display: c.display, 
          system: inc.system,
          properties: c.properties 
        });
      });
    });
    // Sort: invalid codes first
    return allConcepts.sort((a, b) => {
      const aInvalid = detailInvalidCodes.includes(a.code) ? 0 : 1;
      const bInvalid = detailInvalidCodes.includes(b.code) ? 0 : 1;
      return aInvalid - bInvalid;
    });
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
      title: 'Conceptos',
      dataIndex: 'concept_count',
      key: 'concept_count',
      render: (count: number, record: ValueSetItem) => {
        const invalidCount = record.invalid_count || 0;
        return (
          <Tag color={invalidCount > 0 ? 'red' : 'blue'}>
            {count || 0}
            {invalidCount > 0 && ` (${invalidCount} inv.)`}
          </Tag>
        );
      }
    },
    {
      title: 'Acciones',
      key: 'actions',
      width: 150,
      render: (_: unknown, record: ValueSetItem) => (
        <Space>
          <Button 
            type="text" 
            icon={<EyeOutlined />} 
            onClick={() => fetchDetail(record.id)}
            title="Ver detalle"
          />
          <Button 
            type="text" 
            icon={<DownloadOutlined />} 
            onClick={() => handleDownloadExcel(record.id)}
            title="Descargar Excel"
          />
          <Popconfirm
            title="¿Eliminar este ValueSet?"
            onConfirm={() => handleDelete(record.id)}
          >
            <Button type="text" danger icon={<DeleteOutlined />} title="Eliminar" />
          </Popconfirm>
        </Space>
      )
    }
  ];

  const rowSelection = {
    selectedRowKeys,
    onChange: (newSelectedRowKeys: React.Key[]) => {
      setSelectedRowKeys(newSelectedRowKeys);
    },
    preserveSelectedRowKeys: true,
  };

  return (
    <div style={{ padding: 24, height: '100vh', overflow: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>ValueSet</Title>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchValueSets}>
            Actualizar
          </Button>
          <Dropdown
            menu={{
              items: [
                {
                  key: 'manual',
                  icon: <FormOutlined />,
                  label: 'Crear manualmente',
                  onClick: () => setIsModalOpen(true)
                },
                {
                  key: 'hierarchy',
                  icon: <ApartmentOutlined />,
                  label: 'Desde jerarquía',
                  onClick: () => setIsHierarchyModalOpen(true)
                },
                {
                  key: 'xlsx',
                  icon: <FileExcelOutlined />,
                  label: 'Desde XLSX',
                  onClick: () => setIsUploadModalOpen(true)
                }
              ]
            }}
          >
            <Button type="primary" icon={<PlusOutlined />}>
              Nuevo <DownOutlined />
            </Button>
          </Dropdown>
          <Popconfirm
            title={`¿Eliminar ${selectedRowKeys.length} ValueSet(s)?`}
            onConfirm={handleDeleteSelected}
            disabled={selectedRowKeys.length === 0}
            placement="bottomRight"
            overlayStyle={{ width: 280 }}
          >
            <Button 
              danger 
              icon={<DeleteOutlined />}
              disabled={selectedRowKeys.length === 0}
              style={{ minWidth: 140, textAlign: 'left' }}
            >
              <span style={{ display: 'inline-block', minWidth: 90 }}>
                Eliminar{selectedRowKeys.length > 0 ? ` (${selectedRowKeys.length})` : ''}
              </span>
            </Button>
          </Popconfirm>
        </Space>
      </div>

      <div style={{ display: 'flex', gap: 16 }}>
        <Card style={{ flex: 1 }}>
          <Table
            rowSelection={rowSelection}
            dataSource={valueSets}
            columns={columns}
            rowKey="id"
            loading={loading}
            size="small"
            pagination={{ 
              defaultPageSize: 10,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              showTotal: (total, range) => `${range[0]}-${range[1]} de ${total}`
            }}
            onRow={(record) => ({
              onClick: () => fetchDetail(record.id),
              style: { cursor: 'pointer' }
            })}
          />
        </Card>

        {selectedVS && (
          <>
            <div
              style={{
                width: 8,
                cursor: 'col-resize',
                backgroundColor: isResizing ? '#1890ff' : '#f0f0f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 4,
                transition: 'background-color 0.2s',
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                setIsResizing(true);
                const startX = e.clientX;
                const startWidth = detailPanelWidth;
                
                const handleMouseMove = (moveEvent: MouseEvent) => {
                  const delta = startX - moveEvent.clientX;
                  const newWidth = Math.max(300, Math.min(800, startWidth + delta));
                  setDetailPanelWidth(newWidth);
                };
                
                const handleMouseUp = () => {
                  setIsResizing(false);
                  document.removeEventListener('mousemove', handleMouseMove);
                  document.removeEventListener('mouseup', handleMouseUp);
                };
                
                document.addEventListener('mousemove', handleMouseMove);
                document.addEventListener('mouseup', handleMouseUp);
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#d9d9d9')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = isResizing ? '#1890ff' : '#f0f0f0')}
            >
              <span style={{ color: '#999', fontSize: 10 }}>⋮</span>
            </div>
            <Card 
              title={`Detalle: ${selectedVS}`}
              style={{ width: detailPanelWidth, minWidth: 300, maxHeight: 600, overflow: 'auto' }}
              extra={
              <Space>
                <Tag color={detailInvalidCodes.length > 0 ? 'red' : 'blue'}>
                  {getConcepts().length} códigos
                  {detailInvalidCodes.length > 0 && ` (${detailInvalidCodes.length} inválidos)`}
                </Tag>
                <Button 
                  type="text" 
                  size="small"
                  icon={<CloseOutlined />}
                  onClick={() => { setSelectedVS(null); setDetailData(null); setDetailInvalidCodes([]); }}
                />
              </Space>
            }
          >
            {detailLoading ? (
              <Spin />
            ) : (
              <Table
                dataSource={getConcepts()}
                columns={[
                  { 
                    title: 'Código', 
                    dataIndex: 'code', 
                    key: 'code', 
                    width: 180,
                    render: (code: string) => {
                      const isInvalid = detailInvalidCodes.includes(code);
                      const isEditing = editingCode === code;
                      
                      if (isEditing) {
                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <Input
                              size="small"
                              value={editCodeValue}
                              onChange={(e) => setEditCodeValue(e.target.value)}
                              onPressEnter={() => handleLookupCode(editCodeValue)}
                              placeholder="Ingrese código SCT"
                              suffix={lookupLoading ? <Spin size="small" /> : null}
                              style={{ width: 160 }}
                              autoFocus
                            />
                            {codeDescriptions.length > 0 && (
                              <Select
                                size="small"
                                style={{ width: 400 }}
                                dropdownStyle={{ minWidth: 500 }}
                                placeholder="Seleccionar descripción"
                                onChange={async (value) => {
                                  if (!selectedVS || !editingCode) return;
                                  try {
                                    await valueSetApi.updateConcept(selectedVS, editingCode, editCodeValue, value);
                                    message.success(`Código actualizado: ${editCodeValue} - ${value}`);
                                    setEditingCode(null);
                                    setCodeDescriptions([]);
                                    // Refresh detail and list to show updated data
                                    fetchDetail(selectedVS);
                                    fetchValueSets();
                                  } catch {
                                    message.error('Error al guardar cambio');
                                  }
                                }}
                              >
                                {codeDescriptions.map((desc, idx) => (
                                  <Select.Option key={idx} value={desc.term}>
                                    <div style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
                                      <Tag color="green" style={{ marginRight: 4 }}>
                                        {desc.type}
                                      </Tag>
                                      {desc.term}
                                    </div>
                                  </Select.Option>
                                ))}
                              </Select>
                            )}
                            <Button size="small" onClick={() => { setEditingCode(null); setCodeDescriptions([]); }}>
                              Cancelar
                            </Button>
                          </div>
                        );
                      }
                      
                      return (
                        <Text style={{ color: isInvalid ? '#ff4d4f' : undefined, fontWeight: isInvalid ? 'bold' : undefined }}>
                          {code}
                        </Text>
                      );
                    }
                  },
                  { 
                    title: 'Display', 
                    dataIndex: 'display', 
                    key: 'display', 
                    ellipsis: true,
                    render: (display: string, record: ConceptItem) => (
                      <Text style={{ color: detailInvalidCodes.includes(record.code) ? '#ff4d4f' : undefined }}>
                        {display}
                      </Text>
                    )
                  },
                  { 
                    title: 'Props', 
                    key: 'props', 
                    width: 60,
                    render: (_: unknown, record: ConceptItem) => 
                      record.properties && Object.keys(record.properties).length > 0 
                        ? <Tag color="purple">{Object.keys(record.properties).length}</Tag> 
                        : null
                  },
                  {
                    title: '',
                    key: 'actions',
                    width: 40,
                    render: (_: unknown, record: ConceptItem) => (
                      <Button 
                        type="text" 
                        size="small" 
                        icon={<EditOutlined />} 
                        style={{ color: detailInvalidCodes.includes(record.code) ? '#ff4d4f' : '#1890ff' }}
                        title="Editar código"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingCode(record.code);
                          setEditCodeValue(record.code);
                          setCodeDescriptions([]);
                        }}
                      />
                    )
                  }
                ]}
                rowKey="code"
                size="small"
                pagination={{ 
                  defaultPageSize: 10,
                  showSizeChanger: true,
                  pageSizeOptions: [10, 20, 50, 100],
                  showTotal: (total, range) => `${range[0]}-${range[1]} de ${total}`
                }}
                expandable={{
                  expandedRowRender: (record: ConceptItem) => (
                    record.properties && Object.keys(record.properties).length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {Object.entries(record.properties).map(([propName, values]) => (
                          values.map((val, idx) => (
                            <Tag key={`${propName}-${idx}`} color="blue">
                              {propName}: {val}
                            </Tag>
                          ))
                        ))}
                      </div>
                    ) : null
                  ),
                  rowExpandable: (record: ConceptItem) => 
                    !!(record.properties && Object.keys(record.properties).length > 0)
                }}
              />
            )}
          </Card>
          </>
        )}
      </div>

      {/* Modal Crear Manual */}
      <Modal
        title="Nuevo ValueSet"
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        footer={null}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={async (values) => {
            const codes = values.codes.split(',').map((c: string) => c.trim()).filter(Boolean);
            try {
              await valueSetApi.create(values.id, {
                id: values.id,
                url: `http://example.org/ValueSet/${values.id}`,
                title: values.title,
                codesystem_url: values.codesystemUrl,
                concepts: codes.map((c: string) => ({ code: c }))
              });
              message.success('ValueSet creado');
              setIsModalOpen(false);
              form.resetFields();
              fetchValueSets();
            } catch {
              message.error('Error al crear');
            }
          }}
        >
          <Form.Item name="id" label="ID" rules={[{ required: true }]}>
            <Input placeholder="vs-ejemplo" />
          </Form.Item>
          <Form.Item name="title" label="Título" rules={[{ required: true }]}>
            <Input placeholder="Título del ValueSet" />
          </Form.Item>
          <Form.Item name="codesystemUrl" label="URL del CodeSystem" rules={[{ required: true }]}>
            <Select placeholder="Seleccionar CodeSystem">
              {codeSystems.map(cs => (
                <Select.Option key={cs.id} value={cs.url}>{cs.id}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="codes" label="Códigos (separados por coma)" rules={[{ required: true }]}>
            <TextArea rows={4} placeholder="12345, 67890, ..." />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>Crear</Button>
        </Form>
      </Modal>

      {/* Modal Desde Jerarquía */}
      <Modal
        title="Crear ValueSet desde Jerarquía"
        open={isHierarchyModalOpen}
        onCancel={() => setIsHierarchyModalOpen(false)}
        footer={null}
      >
        <Form
          form={hierarchyForm}
          layout="vertical"
          onFinish={handleCreateFromHierarchy}
        >
          <Form.Item name="codesystemId" label="CodeSystem" rules={[{ required: true }]}>
            <Select placeholder="Seleccionar CodeSystem">
              {codeSystems.map(cs => (
                <Select.Option key={cs.id} value={cs.id}>{cs.id}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="id" label="ID del ValueSet" rules={[{ required: true }]}>
            <Input placeholder="vs-ejemplo" />
          </Form.Item>
          <Form.Item name="title" label="Título" rules={[{ required: true }]}>
            <Input placeholder="Título del ValueSet" />
          </Form.Item>
          <Form.Item 
            name="parentCodes" 
            label="Códigos Padre (se incluirán sus descendientes)"
            rules={[{ required: true }]}
          >
            <TextArea rows={3} placeholder="10142-A, 10143-B, ..." />
          </Form.Item>
          <Button type="primary" htmlType="submit" block>Crear</Button>
        </Form>
      </Modal>

      {/* Modal Upload XLSX Mejorado */}
      <Modal
        title="Crear ValueSet desde XLSX"
        open={isUploadModalOpen}
        onCancel={() => {
          setIsUploadModalOpen(false);
          setValidationResult(null);
          setExcelColumns([]);
          setExcelPreview([]);
          setUploadedFile(null);
          setUploadStep('upload');
          uploadForm.resetFields();
        }}
        footer={null}
        width={800}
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
            <p className="ant-upload-text">Arrastra un archivo .xlsx</p>
            <p className="ant-upload-hint">
              El sistema detectará las columnas automáticamente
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
              {/* Modo de nombre del ValueSet */}
              <Form.Item 
                name="nameMode" 
                label="Nombre del ValueSet"
                initialValue="manual"
              >
                <Select onChange={(v) => setNameMode(v)}>
                  <Select.Option value="manual">Nombre manual (un solo ValueSet)</Select.Option>
                  <Select.Option value="column">Agrupar por columna (múltiples ValueSets)</Select.Option>
                </Select>
              </Form.Item>

              {nameMode === 'manual' ? (
                <Form.Item name="valuesetName" label="Nombre del ValueSet" rules={[{ required: true }]}>
                  <Input placeholder="vs-mi-valueset" />
                </Form.Item>
              ) : (
                <div style={{ display: 'flex', gap: 12 }}>
                  <Form.Item name="nameColumn" label="Columna para agrupar" rules={[{ required: true }]} style={{ flex: 1 }}>
                    <Select placeholder="Seleccionar columna">
                      {excelColumns.map(col => (
                        <Select.Option key={col} value={col}>{col}</Select.Option>
                      ))}
                    </Select>
                  </Form.Item>
                  <div style={{ flex: 1 }}>
                    <Text strong style={{ display: 'block', marginBottom: 8 }}>Tabla display título (opcional)</Text>
                    <Select
                      style={{ width: '100%' }}
                      placeholder="Seleccionar tabla"
                      allowClear
                      value={titleEnrichment.masterTable || undefined}
                      onChange={(v) => setTitleEnrichment({ ...titleEnrichment, masterTable: v || '', displayColumn: '' })}
                    >
                      <Select.Option key="__excel__" value="__excel__">Excel (archivo subido)</Select.Option>
                      {masterTableTypes.map(mt => (
                        <Select.Option key={mt.type} value={mt.type}>{mt.type}</Select.Option>
                      ))}
                    </Select>
                  </div>
                  <div style={{ flex: 1 }}>
                    <Text strong style={{ display: 'block', marginBottom: 8 }}>Campo display título (opcional)</Text>
                    <Select
                      style={{ width: '100%' }}
                      placeholder="Seleccionar campo"
                      allowClear
                      disabled={!titleEnrichment.masterTable}
                      value={titleEnrichment.displayColumn || undefined}
                      onChange={(v) => setTitleEnrichment({ ...titleEnrichment, displayColumn: v || '' })}
                    >
                      {titleEnrichment.masterTable === '__excel__' 
                        ? excelColumns.map(col => (
                            <Select.Option key={col} value={col}>{col}</Select.Option>
                          ))
                        : ['code', 'description'].map(field => (
                            <Select.Option key={field} value={field}>{field}</Select.Option>
                          ))
                      }
                    </Select>
                  </div>
                </div>
              )}

              {/* Selector de fuente: CodeSystem o Tabla Maestra */}
              <div style={{ marginBottom: 16 }}>
                <Text strong style={{ display: 'block', marginBottom: 8 }}>Fuente de datos</Text>
                <div style={{ display: 'flex', gap: 12 }}>
                  <Card
                    hoverable
                    style={{
                      flex: 1,
                      cursor: 'pointer',
                      border: sourceMode === 'codesystem' ? '2px solid #1890ff' : '1px solid #d9d9d9',
                      background: sourceMode === 'codesystem' ? '#e6f7ff' : 'white'
                    }}
                    bodyStyle={{ padding: 16, textAlign: 'center' }}
                    onClick={() => setSourceMode('codesystem')}
                  >
                    <ApartmentOutlined style={{ fontSize: 24, color: sourceMode === 'codesystem' ? '#1890ff' : '#8c8c8c' }} />
                    <div style={{ marginTop: 8, fontWeight: sourceMode === 'codesystem' ? 600 : 400 }}>
                      CodeSystem
                    </div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      SNOMED CT, LOINC, etc.
                    </Text>
                  </Card>
                  <Card
                    hoverable
                    style={{
                      flex: 1,
                      cursor: 'pointer',
                      border: sourceMode === 'mastertable' ? '2px solid #1890ff' : '1px solid #d9d9d9',
                      background: sourceMode === 'mastertable' ? '#e6f7ff' : 'white'
                    }}
                    bodyStyle={{ padding: 16, textAlign: 'center' }}
                    onClick={() => setSourceMode('mastertable')}
                  >
                    <FileExcelOutlined style={{ fontSize: 24, color: sourceMode === 'mastertable' ? '#1890ff' : '#8c8c8c' }} />
                    <div style={{ marginTop: 8, fontWeight: sourceMode === 'mastertable' ? 600 : 400 }}>
                      Tabla Maestra
                    </div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Hospitales, Servicios, etc.
                    </Text>
                  </Card>
                </div>
              </div>

              {/* CodeSystem Mappings - Solo si sourceMode === 'codesystem' */}
              {sourceMode === 'codesystem' && (
                <>
              <Card 
                size="small" 
                title="CodeSystems a validar" 
                style={{ marginBottom: 16 }}
                extra={
                  <Button 
                    type="dashed" 
                    size="small" 
                    icon={<PlusOutlined />}
                    onClick={() => setCsMappings([...csMappings, { id: Date.now(), codesystemId: '', codeColumn: '', displayColumn: '' }])}
                  >
                    Agregar
                  </Button>
                }
              >
                {csMappings.map((mapping, index) => (
                  <div key={mapping.id} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                    <Select
                      style={{ flex: 1 }}
                      placeholder="CodeSystem"
                      value={mapping.codesystemId || undefined}
                      onChange={(v) => {
                        const newMappings = [...csMappings];
                        newMappings[index].codesystemId = v;
                        setCsMappings(newMappings);
                      }}
                    >
                      {codeSystems.map(cs => (
                        <Select.Option key={cs.id} value={cs.id}>{cs.id}</Select.Option>
                      ))}
                      {sctEditions.map(ed => (
                        <Select.Option key={`sct-${ed.edition_date}`} value={`sct-${ed.edition_date}`}>
                          SCT {ed.edition_date}
                        </Select.Option>
                      ))}
                    </Select>
                    <Select
                      style={{ flex: 1 }}
                      placeholder="Columna de código"
                      value={mapping.codeColumn || undefined}
                      onChange={(v) => {
                        const newMappings = [...csMappings];
                        newMappings[index].codeColumn = v;
                        setCsMappings(newMappings);
                      }}
                    >
                      {excelColumns.map(col => (
                        <Select.Option key={col} value={col}>{col}</Select.Option>
                      ))}
                    </Select>
                    <Select
                      style={{ flex: 1 }}
                      placeholder="Columna display (opcional)"
                      allowClear
                      value={mapping.displayColumn || undefined}
                      onChange={(v) => {
                        const newMappings = [...csMappings];
                        newMappings[index].displayColumn = v || '';
                        setCsMappings(newMappings);
                      }}
                    >
                      {excelColumns.map(col => (
                        <Select.Option key={col} value={col}>{col}</Select.Option>
                      ))}
                    </Select>
                    {csMappings.length > 1 && (
                      <Button 
                        type="text" 
                        danger 
                        icon={<DeleteOutlined />}
                        onClick={() => setCsMappings(csMappings.filter((_, i) => i !== index))}
                      />
                    )}
                  </div>
                ))}
              </Card>

              {/* Property Mappings */}
              <Card 
                size="small" 
                title="Propiedades adicionales (opcional)" 
                style={{ marginBottom: 16 }}
                extra={
                  <Button 
                    type="dashed" 
                    size="small" 
                    icon={<PlusOutlined />}
                    onClick={() => setPropertyMappings([...propertyMappings, { id: Date.now(), column: '', name: '', masterTable: '' }])}
                  >
                    Agregar
                  </Button>
                }
              >
                <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                  Configura columnas como id_hosp, id_serv_esp para asociarlas a cada concepto
                </Text>
                {propertyMappings.map((prop, index) => (
                  <div key={prop.id} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                    <Select
                      style={{ flex: 1 }}
                      placeholder="Columna Excel"
                      value={prop.column || undefined}
                      onChange={(v) => {
                        const newMappings = [...propertyMappings];
                        newMappings[index].column = v;
                        if (!newMappings[index].name) newMappings[index].name = v;
                        setPropertyMappings(newMappings);
                      }}
                    >
                      {excelColumns.map(col => (
                        <Select.Option key={col} value={col}>{col}</Select.Option>
                      ))}
                    </Select>
                    <Input
                      style={{ flex: 1 }}
                      placeholder="Nombre propiedad"
                      value={prop.name}
                      onChange={(e) => {
                        const newMappings = [...propertyMappings];
                        newMappings[index].name = e.target.value;
                        setPropertyMappings(newMappings);
                      }}
                    />
                    <Select
                      style={{ flex: 1 }}
                      placeholder="Tabla maestra (opcional)"
                      allowClear
                      value={prop.masterTable || undefined}
                      onChange={(v) => {
                        const newMappings = [...propertyMappings];
                        newMappings[index].masterTable = v || '';
                        setPropertyMappings(newMappings);
                      }}
                    >
                      {masterTableTypes.map(mt => (
                        <Select.Option key={mt.type} value={mt.type}>{mt.type}</Select.Option>
                      ))}
                    </Select>
                    <Button 
                      type="text" 
                      danger 
                      icon={<DeleteOutlined />}
                      onClick={() => setPropertyMappings(propertyMappings.filter((_, i) => i !== index))}
                    />
                  </div>
                ))}
              </Card>
              </>
              )}

              {/* Master Table Mapping - Solo si sourceMode === 'mastertable' */}
              {sourceMode === 'mastertable' && (
                <Card 
                  size="small" 
                  title="Configuración de Tabla Maestra" 
                  style={{ marginBottom: 16 }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div>
                      <Text strong style={{ display: 'block', marginBottom: 4 }}>Tabla Maestra *</Text>
                      <Select
                        style={{ width: '100%' }}
                        placeholder="Seleccionar tabla maestra"
                        value={masterTableMapping.tableType || undefined}
                        onChange={(v) => setMasterTableMapping({ ...masterTableMapping, tableType: v })}
                      >
                        {masterTableTypes.map(mt => (
                          <Select.Option key={mt.type} value={mt.type}>{mt.type}</Select.Option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Text strong style={{ display: 'block', marginBottom: 4 }}>Columna de código *</Text>
                      <Select
                        style={{ width: '100%' }}
                        placeholder="Seleccionar columna con el código"
                        value={masterTableMapping.codeColumn || undefined}
                        onChange={(v) => setMasterTableMapping({ ...masterTableMapping, codeColumn: v })}
                      >
                        {excelColumns.map(col => (
                          <Select.Option key={col} value={col}>{col}</Select.Option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Text strong style={{ display: 'block', marginBottom: 4 }}>Columna display (opcional)</Text>
                      <Select
                        style={{ width: '100%' }}
                        placeholder="Seleccionar columna para display"
                        allowClear
                        value={masterTableMapping.displayColumn || undefined}
                        onChange={(v) => setMasterTableMapping({ ...masterTableMapping, displayColumn: v || '' })}
                      >
                        {excelColumns.map(col => (
                          <Select.Option key={col} value={col}>{col}</Select.Option>
                        ))}
                      </Select>
                    </div>
                  </div>
                </Card>
              )}

              {/* Preview */}
              {excelPreview.length > 0 && (
                <Card size="small" title="Vista previa (primeras 5 filas)" style={{ marginBottom: 16 }}>
                  <Table
                    dataSource={excelPreview}
                    columns={excelColumns.map(col => ({
                      title: col,
                      dataIndex: col,
                      key: col,
                      ellipsis: true,
                      width: 150
                    }))}
                    size="small"
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    rowKey={(_, idx) => String(idx)}
                  />
                </Card>
              )}

              {uploading && (
                <div style={{ marginBottom: 16 }}>
                  <Progress 
                    percent={Math.round(uploadProgress)} 
                    status={uploadProgress === 100 ? 'success' : 'active'}
                    strokeColor={{
                      '0%': '#108ee9',
                      '100%': '#87d068',
                    }}
                  />
                  <Text type="secondary" style={{ display: 'block', textAlign: 'center', marginTop: 4 }}>
                    {uploadStatus}
                  </Text>
                </div>
              )}

              <Button 
                type="primary" 
                block 
                onClick={handleCreateFromExcel}
                loading={uploading}
                disabled={uploading}
              >
                {uploading ? 'Procesando...' : 'Crear ValueSet(s)'}
              </Button>
            </Form>
          </>
        )}

        {validationResult && (
          <Card title="Resultado" style={{ marginTop: 16 }} size="small">
            <Space direction="vertical" style={{ width: '100%' }}>
              <Text>
                <CheckCircleOutlined style={{ color: 'green' }} /> 
                {' '}Válidos: {validationResult.valid_count}
              </Text>
              <Text>
                <CloseCircleOutlined style={{ color: 'red' }} /> 
                {' '}Inválidos: {validationResult.invalid_count}
              </Text>
              {validationResult.invalid_codes?.length > 0 && (
                <List
                  size="small"
                  header="Códigos no encontrados:"
                  dataSource={validationResult.invalid_codes.slice(0, 10)}
                  renderItem={code => <List.Item><Text code>{code}</Text></List.Item>}
                />
              )}
            </Space>
          </Card>
        )}

        {invalidCodes.length > 0 && (
          <Card 
            title={
              <span>
                <CloseCircleOutlined style={{ color: 'red', marginRight: 8 }} />
                Códigos no encontrados ({invalidCodes.length})
              </span>
            } 
            style={{ marginTop: 16 }} 
            size="small"
          >
            <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
              Los siguientes códigos no se encontraron en los CodeSystems especificados y no fueron incluidos en los ValueSets:
            </Text>
            <List
              size="small"
              dataSource={invalidCodes}
              pagination={invalidCodes.length > 10 ? { pageSize: 10, size: 'small' } : false}
              renderItem={item => (
                <List.Item>
                  <Space direction="vertical" size={0} style={{ width: '100%' }}>
                    <Text strong style={{ color: '#ff4d4f' }}>
                      {item.code} {item.display && `- ${item.display}`}
                    </Text>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      CodeSystem: <Text code>{item.codesystem}</Text> | ValueSet: <Text code>{item.valueset}</Text>
                    </Text>
                  </Space>
                </List.Item>
              )}
            />
            <Button 
              type="primary" 
              block 
              style={{ marginTop: 12 }}
              onClick={() => {
                setInvalidCodes([]);
                setIsUploadModalOpen(false);
                setUploadStep('upload');
                setUploadedFile(null);
                setExcelColumns([]);
                setExcelPreview([]);
                setValidationResult(null);
                setPropertyMappings([]);
                setUploadProgress(0);
                setUploadStatus('');
                setSourceMode('codesystem');
                setMasterTableMapping({ tableType: '', codeColumn: '', displayColumn: '' });
                setTitleEnrichment({ masterTable: '', displayColumn: '' });
                uploadForm.resetFields();
              }}
            >
              Cerrar
            </Button>
          </Card>
        )}
      </Modal>
    </div>
  );
};

export default ValueSetPage;
