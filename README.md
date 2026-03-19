# Sistema de Carga de Resultados de Laboratorio

Aplicación web para simular la carga de estudios de laboratorio con visualización en tiempo real del JSON de intercambio entre sistemas de información.

## 🏗️ Arquitectura

Este proyecto implementa **Clean Architecture** con separación clara de responsabilidades en capas:

### Backend (FastAPI)
```
backend/
├── app/
│   ├── domain/              # Entidades y objetos de valor
│   ├── application/         # Casos de uso
│   ├── infrastructure/      # Parser Excel, Repositorios
│   └── presentation/        # API REST, Schemas
└── data/                    # Archivo Excel con datos
```

### Frontend (React + TypeScript)
```
frontend/
├── src/
│   ├── domain/              # Tipos e interfaces
│   ├── application/         # Hooks personalizados
│   ├── infrastructure/      # Cliente API
│   ├── presentation/        # Componentes UI y páginas
│   └── shared/              # Utilidades
```

## 🚀 Tecnologías

### Backend
- **FastAPI** - Framework web moderno y rápido
- **Pandas** - Procesamiento de datos del Excel
- **Pydantic** - Validación y serialización
- **Uvicorn** - Servidor ASGI

### Frontend
- **React 19** - Biblioteca UI
- **TypeScript** - Tipado estático
- **Vite** - Build tool ultrarrápido
- **TailwindCSS** - Framework CSS utility-first
- **Axios** - Cliente HTTP
- **Lucide React** - Iconos

## 📋 Requisitos Previos

- Python 3.10+
- Node.js 18+
- npm o yarn

## ⚙️ Instalación y Configuración

### 1. Backend

```bash
# Navegar al directorio backend
cd backend

# Crear entorno virtual
python -m venv venv

# Activar entorno virtual
# Windows:
venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate

# Instalar dependencias
pip install -r requirements.txt

# Verificar que el archivo Excel esté en data/
# backend/data/PBA-Laboratorios201125-dev.xlsx
```

### 2. Frontend

```bash
# Navegar al directorio frontend
cd frontend

# Instalar dependencias
npm install

# Copiar archivo de configuración
copy .env.example .env
# O en Linux/Mac:
cp .env.example .env
```

## 🎯 Ejecución

### Iniciar Backend

```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

El backend estará disponible en:
- API: http://localhost:8000
- Documentación interactiva: http://localhost:8000/docs
- Documentación alternativa: http://localhost:8000/redoc

### Iniciar Frontend

```bash
cd frontend
npm run dev
```

El frontend estará disponible en: http://localhost:5173

## 📚 API Endpoints

### GET /api/practices
Obtiene la lista de todas las prácticas de laboratorio.

**Query Parameters:**
- `search` (opcional): Búsqueda por nombre de práctica

**Respuesta:**
```json
[
  {
    "id": "26604007",
    "practice_name": "Hemograma completo",
    "analytes": [
      {
        "loinc": "718-7",
        "name": "Dosaje de hemoglobina",
        "data_type": "Numerico",
        "unit": "g/dL"
      }
    ]
  }
]
```

### GET /api/practices/{practice_id}
Obtiene el detalle de una práctica específica.

### POST /api/results
Genera el JSON de resultado basado en los valores ingresados.

**Body:**
```json
{
  "practice_id": "26604007",
  "analyte_values": {
    "718-7": 14,
    "4544-03-01": 42
  }
}
```

**Respuesta:**
```json
{
  "request_id": "26604007",
  "practice": "Hemograma completo",
  "results": [
    {
      "loinc": "718-7",
      "analyte": "Dosaje de hemoglobina",
      "value": "14",
      "unit": "g/dL"
    }
  ]
}
```

## 🎨 Características

### Pantalla Dividida
- **Panel Izquierdo**: Formulario de selección de práctica y carga de valores
- **Panel Derecho**: Visualización del JSON generado en tiempo real

### Funcionalidades
- ✅ Búsqueda de prácticas con autocompletado
- ✅ Validación de tipos de datos (numérico, texto)
- ✅ Formulario dinámico según práctica seleccionada
- ✅ Generación de JSON en tiempo real
- ✅ Copiar JSON al portapapeles
- ✅ Descargar JSON como archivo
- ✅ Indicadores visuales de errores
- ✅ Loading states

## 🧪 Estructura de Datos

El sistema procesa un archivo Excel con la siguiente estructura:

- **Solicitud**: Fila que define una práctica (agrupador)
  - Código SNOMED (Columna B)
  - Descripción de la práctica (Columna C)

- **Respuesta**: Filas que definen analitos de la práctica
  - Código LOINC (Columna D)
  - Descripción del analito (Columna E)
  - Tipo de dato (Columna F)
  - Unidad de medición (Columna G)

## 🛠️ Desarrollo

### Principios Clean Code Aplicados

1. **Separación de Responsabilidades**: Cada capa tiene una responsabilidad única
2. **Inversión de Dependencias**: Las capas internas no dependen de las externas
3. **Single Responsibility**: Cada módulo hace una sola cosa
4. **DRY**: No repetir código
5. **Type Safety**: TypeScript strict mode en frontend, Pydantic en backend

### Patrones de Diseño

- **Repository Pattern**: Abstracción del acceso a datos
- **Use Case Pattern**: Cada operación es un caso de uso independiente
- **Dependency Injection**: FastAPI Depends
- **Custom Hooks**: Lógica reutilizable en React
- **Composition**: Componentes pequeños y componibles

## 🔍 Troubleshooting

### Backend no inicia
- Verificar que el archivo Excel esté en `backend/data/`
- Verificar que el entorno virtual esté activado
- Revisar que todas las dependencias estén instaladas

### Frontend no conecta con Backend
- Verificar que el backend esté corriendo en el puerto 8000
- Verificar la variable `VITE_API_URL` en `.env`
- Revisar la consola del navegador para errores CORS

### Errores de TypeScript
- Ejecutar `npm install` para asegurar todas las dependencias
- Verificar que la versión de TypeScript sea compatible

## 📄 Licencia

Este proyecto es un demo para fines educativos y de demostración.

## 👥 Autor

Desarrollado siguiendo las mejores prácticas de Clean Architecture y Clean Code.

---

**Última actualización**: Diciembre 2024
