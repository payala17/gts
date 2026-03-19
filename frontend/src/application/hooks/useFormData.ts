import { useState } from 'react';
import type { FormData, Practice, LabResult } from '../../domain/types';
import { labApi } from '../../infrastructure/api/labApi';

export const useFormData = (practice: Practice | null) => {
  const [formData, setFormData] = useState<FormData>({});
  const [result, setResult] = useState<LabResult | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateField = (loinc: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [loinc]: value,
    }));
  };

  const clearForm = () => {
    setFormData({});
    setResult(null);
    setError(null);
  };

  const generateJson = async () => {
    if (!practice) return;

    try {
      setGenerating(true);
      setError(null);
      
      const result = await labApi.generateResult(practice.id, formData);
      setResult(result);
    } catch (err) {
      setError('Error al generar el JSON');
      console.error('Error generating result:', err);
    } finally {
      setGenerating(false);
    }
  };

  return {
    formData,
    result,
    generating,
    error,
    updateField,
    clearForm,
    generateJson,
  };
};
