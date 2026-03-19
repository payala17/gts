import axios from 'axios';
import type { Practice, LabResult } from '../../domain/types';

const apiClient = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const labApi = {
  async getPractices(searchQuery?: string): Promise<Practice[]> {
    const params = searchQuery ? { search: searchQuery } : {};
    const response = await apiClient.get<Practice[]>('/practices', { params });
    return response.data;
  },

  async getPracticeById(practiceId: string): Promise<Practice> {
    const response = await apiClient.get<Practice>(`/practices/${practiceId}`);
    return response.data;
  },

  async generateResult(practiceId: string, analyteValues: Record<string, any>): Promise<LabResult> {
    const response = await apiClient.post<LabResult>('/results', {
      practice_id: practiceId,
      analyte_values: analyteValues,
    });
    return response.data;
  },
};
