# Sistema de Terminología PBA

## Descripción General

Sistema web integral para la gestión de terminologías clínicas y laboratorios de la Provincia de Buenos Aires. La aplicación combina capacidades de mapeo terminológico con gestión de prácticas de laboratorio, facilitando la interoperabilidad entre sistemas de salud mediante estándares internacionales como SNOMED CT, LOINC, FHIR y CIE-10.

## Funcionalidades Principales

### 1. Gestión de Terminologías FHIR
Permite crear, editar y gestionar recursos terminológicos estándar:
- **CodeSystems**: Sistemas de codificación personalizados con conceptos jerárquicos
- **ValueSets**: Conjuntos de valores agrupados desde múltiples CodeSystems
- **ConceptMaps**: Mapeos de equivalencia entre terminologías (ej: LOINC ↔ códigos locales)
- **SNOMED CT**: Carga y consulta de ediciones completas con búsqueda optimizada por vistas materializadas
- **Solicitudes CNT**: Seguimiento de cambios y solicitudes a la Clasificación Nacional de Terminología

Incluye importación masiva desde Excel/TSV y exportación a formatos FHIR JSON.

### 2. Simulador de Carga de Resultados de Laboratorio
Herramienta interactiva para simular el intercambio de información entre sistemas:
- Selección de prácticas de laboratorio desde catálogo PBA
- Carga dinámica de valores de analitos con validación por tipo de dato
- Generación en tiempo real de JSON de intercambio
- Visualización dual: formulario de entrada y JSON resultante
- Exportación y copia de resultados generados

## Stack Tecnológico

**Backend:**
- FastAPI (Python 3.10+) con arquitectura limpia en capas
- PostgreSQL con SQLAlchemy ORM
- Pandas y OpenPyXL para procesamiento de archivos
- Pydantic para validación de datos
- Uvicorn como servidor ASGI

**Frontend:**
- React 18 con TypeScript en modo estricto
- Vite como build tool
- Ant Design para componentes UI
- Axios para comunicación HTTP
- React Router para navegación

## Requerimientos para Consumo Óptimo

**Hardware mínimo:**
- CPU: 2 cores
- RAM: 4 GB (8 GB recomendado para ediciones SCT grandes)
- Disco: 10 GB libres (más espacio según ediciones SNOMED CT cargadas)

**Software:**
- Python 3.10 o superior
- Node.js 18 o superior
- PostgreSQL 13 o superior
- Sistema operativo: Windows 10+, Linux, o macOS

**Red:**
- Conexión estable para carga de ediciones SNOMED CT (archivos ZIP de varios GB)
- Puertos: 8000 (backend), 5173 (frontend desarrollo)

La aplicación implementa optimizaciones como COPY masivo de PostgreSQL, vistas materializadas y carga selectiva de archivos para garantizar rendimiento óptimo incluso con millones de conceptos terminológicos.
