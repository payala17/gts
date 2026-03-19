import axios from 'axios';

const API_BASE_URL = '/api/v1';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// CodeSystem API
export const codeSystemApi = {
  list: () => apiClient.get('/codesystems'),
  get: (id: string) => apiClient.get(`/codesystems/${id}`),
  create: (id: string, data: unknown) => apiClient.put(`/codesystems/${id}`, data),
  upload: (id: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post(`/codesystems/${id}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  delete: (id: string) => apiClient.delete(`/codesystems/${id}`)
};

// ValueSet API
export const valueSetApi = {
  list: () => apiClient.get('/valuesets'),
  get: (id: string) => apiClient.get(`/valuesets/${id}`),
  validate: (id: string) => apiClient.get(`/valuesets/${id}/validate`),
  lookupCode: (id: string, code: string) => apiClient.get(`/valuesets/${id}/lookup-code?code=${code}`),
  updateConcept: (vsId: string, oldCode: string, newCode: string, newDisplay: string) => 
    apiClient.patch(`/valuesets/${vsId}/concepts/${oldCode}?new_code=${encodeURIComponent(newCode)}&new_display=${encodeURIComponent(newDisplay)}`),
  create: (id: string, data: unknown) => apiClient.put(`/valuesets/${id}`, data),
  createFromHierarchy: (data: {
    id: string;
    title: string;
    codesystem_id: string;
    parent_codes: string[];
  }) => apiClient.post('/valuesets/from-hierarchy', data),
  upload: (id: string, codesystemId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post(`/valuesets/${id}/upload?codesystem_id=${codesystemId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  // Analizar Excel y devolver columnas + preview
  analyzeExcel: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post('/valuesets/analyze-excel', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  // Crear ValueSets desde Excel con configuración flexible
  createFromExcel: (file: File, config: {
    name_mode: 'manual' | 'column';
    valueset_name?: string;
    name_column?: string;
    source_mode?: 'codesystem' | 'mastertable';
    codesystem_mappings?: Array<{
      codesystem_id: string;
      code_column: string;
      display_column?: string;
    }>;
    master_table_mapping?: {
      table_type: string;
      code_column: string;
      display_column?: string;
    };
    property_mappings?: Array<{
      column: string;
      name: string;
      master_table?: string;
    }>;
  }) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('config', JSON.stringify(config));
    return apiClient.post('/valuesets/from-excel', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  sync: (id: string, data: unknown) => apiClient.patch(`/valuesets/${id}`, data),
  delete: (id: string) => apiClient.delete(`/valuesets/${id}`)
};

// ConceptMap API
export const conceptMapApi = {
  list: () => apiClient.get('/conceptmaps'),
  get: (id: string) => apiClient.get(`/conceptmaps/${id}`),
  create: (id: string, data: unknown) => apiClient.put(`/conceptmaps/${id}`, data),
  createFromValueSet: (data: {
    id: string;
    title: string;
    valueset_id: string;
    target_system_url: string;
  }) => apiClient.post('/conceptmaps/from-valueset', data),
  // Crear ConceptMap(s) desde Excel con configuración flexible
  createFromExcel: (file: File, config: {
    name_mode: 'manual' | 'column';
    conceptmap_name?: string;
    name_column?: string;
    source_system: string;
    source_code_column: string;
    source_display_column?: string;
    target_system: string;
    target_code_column: string;
    target_display_column?: string;
    equivalence_column?: string;
  }) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('config', JSON.stringify(config));
    return apiClient.post('/conceptmaps/from-excel', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  sync: (id: string) => apiClient.post(`/conceptmaps/${id}/sync`),
  updateMappings: (id: string, groups: unknown) => 
    apiClient.patch(`/conceptmaps/${id}/element/null`, { group: groups }),
  delete: (id: string) => apiClient.delete(`/conceptmaps/${id}`)
};

// Master Tables API
export const masterTableApi = {
  listTypes: () => apiClient.get('/master-tables'),
  get: (tableType: string) => apiClient.get(`/master-tables/${tableType}`),
  upload: (tableType: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post(`/master-tables/${tableType}/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  bulkCreate: (tableType: string, items: Array<{code: string; description: string}>) => 
    apiClient.post(`/master-tables/${tableType}/bulk`, { table_type: tableType, items }),
  delete: (tableType: string) => apiClient.delete(`/master-tables/${tableType}`)
};

// CNT Requests API
export const cntRequestApi = {
  list: (seed = true) => apiClient.get('/cnt-requests', { params: { seed } }),
  get: (id: number) => apiClient.get(`/cnt-requests/${id}`),
  create: (data: {
    origin: string;
    recurrence: number;
    requester: string;
    proposed_term: string;
    change_type: string;
    priority: string;
    sent_date: string;
    target_edition: string;
    status: string;
  }) => apiClient.post('/cnt-requests', data),
  update: (id: number, data: Partial<{
    origin: string;
    recurrence: number;
    requester: string;
    proposed_term: string;
    change_type: string;
    priority: string;
    sent_date: string;
    target_edition: string;
    status: string;
  }>) => apiClient.patch(`/cnt-requests/${id}`, data),
  delete: (id: number) => apiClient.delete(`/cnt-requests/${id}`)
};

// SNOMED CT API
export const sctApi = {
  listEditions: () => apiClient.get('/sct/editions'),
  uploadEdition: (file: File, onProgress?: (percent: number) => void) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post('/sct/editions/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 600000, // 10 minutes for large files
      onUploadProgress: (e) => {
        if (onProgress && e.total) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      }
    });
  },
  getProgress: (editionDate: string) => apiClient.get(`/sct/editions/${editionDate}/progress`),
  deleteEdition: (editionDate: string) => apiClient.delete(`/sct/editions/${editionDate}`),
  listConcepts: (editionDate: string, params: {
    search?: string;
    hierarchy?: string;
    limit?: number;
    offset?: number;
  }) => apiClient.get(`/sct/editions/${editionDate}/concepts`, { params }),
  getConceptDetail: (editionDate: string, conceptId: string) => 
    apiClient.get(`/sct/editions/${editionDate}/concepts/${conceptId}`),
  listRefsets: (editionDate: string) => apiClient.get(`/sct/editions/${editionDate}/refsets`)
};

export default apiClient;
