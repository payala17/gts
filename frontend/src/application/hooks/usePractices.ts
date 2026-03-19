import { useState, useEffect } from 'react';
import type { Practice } from '../../domain/types';
import { labApi } from '../../infrastructure/api/labApi';

export const usePractices = () => {
  const [practices, setPractices] = useState<Practice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchPractices = async () => {
      try {
        setLoading(true);
        const data = await labApi.getPractices();
        setPractices(data);
        setError(null);
      } catch (err) {
        setError('Error al cargar las prácticas');
        console.error('Error fetching practices:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPractices();
  }, []);

  return { practices, loading, error };
};
