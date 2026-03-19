import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ConfigProvider } from 'antd'
import esES from 'antd/locale/es_ES'
import dayjs from 'dayjs'
import 'dayjs/locale/es'
import { AuthProvider, FHIRConnectionProvider } from './application/contexts'
import App from './App.tsx'
import './index.css'

dayjs.locale('es')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider locale={esES}>
      <BrowserRouter>
        <AuthProvider>
          <FHIRConnectionProvider>
            <App />
          </FHIRConnectionProvider>
        </AuthProvider>
      </BrowserRouter>
    </ConfigProvider>
  </StrictMode>,
)
