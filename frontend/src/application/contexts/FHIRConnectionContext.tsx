import React, { createContext, useContext, useState, useCallback } from 'react';

interface FHIRServer {
  url: string;
  name: string;
  version?: string;
}

interface FHIRConnectionContextType {
  server: FHIRServer | null;
  isConnected: boolean;
  isConnecting: boolean;
  connect: (serverUrl: string) => Promise<void>;
  disconnect: () => void;
  error: string | null;
}

const FHIRConnectionContext = createContext<FHIRConnectionContextType | undefined>(undefined);

interface FHIRConnectionProviderProps {
  children: React.ReactNode;
}

export const FHIRConnectionProvider: React.FC<FHIRConnectionProviderProps> = ({ children }) => {
  const [server, setServer] = useState<FHIRServer | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(async (serverUrl: string) => {
    setIsConnecting(true);
    setError(null);
    try {
      // TODO: Implementar verificación real de conexión FHIR
      // Por ahora, simulamos una conexión exitosa
      const mockServer: FHIRServer = {
        url: serverUrl,
        name: 'FHIR Server',
        version: 'R4',
      };
      setServer(mockServer);
    } catch (err) {
      setError('Error al conectar con el servidor FHIR');
      throw err;
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setServer(null);
    setError(null);
  }, []);

  const value: FHIRConnectionContextType = {
    server,
    isConnected: !!server,
    isConnecting,
    connect,
    disconnect,
    error,
  };

  return (
    <FHIRConnectionContext.Provider value={value}>
      {children}
    </FHIRConnectionContext.Provider>
  );
};

export const useFHIRConnection = (): FHIRConnectionContextType => {
  const context = useContext(FHIRConnectionContext);
  if (context === undefined) {
    throw new Error('useFHIRConnection debe ser usado dentro de un FHIRConnectionProvider');
  }
  return context;
};

export default FHIRConnectionContext;
