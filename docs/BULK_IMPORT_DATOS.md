# Bulk import y estado de datos

## Resumen
Actualmente hay varias formas de importar datos de manera masiva (bulk) sin subir datos al repo. La opcion mas completa es usar un **dump de PostgreSQL** (pg_dump/pg_restore). Para cargas parciales existen endpoints para **SCT**, **CodeSystem**, **ValueSet**, **ConceptMap** y **Master Tables**.

Este documento explica:
- que datos se almacenan en base de datos
- que datos viven fuera de la base
- como exportar/importar en bloque
- que ajustes convienen para subir el repo "vacio" de datos

---

## 1) Datos almacenados en base de datos
Tablas principales (modelo SQLAlchemy):
- `code_systems`
- `code_system_concepts`
- `value_sets`
- `value_set_concepts`
- `concept_maps`
- `concept_map_mappings`
- `master_tables`
- `cnt_requests`

Estas tablas se crean en `backend/app/infrastructure/models.py`.

Tablas dinamicas de SNOMED CT (por cada edicion cargada):
- `concept{YYYYMMDD}`
- `description{YYYYMMDD}`
- `relationship{YYYYMMDD}`
- `refsetlang{YYYYMMDD}`
- `refsetsimple{YYYYMMDD}`
- `refsetcie10{YYYYMMDD}`
- `refsetatributevalue{YYYYMMDD}`
- `refsetassociation{YYYYMMDD}`

Vistas materializadas (por edicion):
- `mv_concept_preferred_{YYYYMMDD}`

---

## 2) Datos fuera de la base de datos
- **Practicas PBA**: se cargan desde Excel en memoria (no se guardan en DB). Se hace en el startup y depende del archivo `backend/data/PBA-Laboratorios201125-dev.xlsx`.
- **SCT editions extraidas**: se guardan como archivos en `backend/sct_editions/edition_{date}`. La base tiene las tablas, pero los archivos quedan en disco.

---

## 3) Opciones actuales de bulk import

### 3.1. Dump completo de PostgreSQL (recomendado)
- Exporta TODO el estado de la DB (incluye SCT y terminologia).
- Para reimportar, se usa pg_restore o psql.
- Ideal si queres clonar en GitHub sin datos y restaurar luego.

### 3.2. SNOMED CT (bulk desde ZIP)
Endpoint:
- `POST /api/v1/sct/editions/upload`

Carga en bloque usando COPY y crea tablas dinamicas.

### 3.3. CodeSystem (bulk desde Excel/CSV)
Endpoint:
- `POST /api/v1/codesystems/{cs_id}/upload`

### 3.4. ValueSet (bulk desde Excel/CSV)
Endpoints:
- `POST /api/v1/valuesets/{vs_id}/upload`
- `POST /api/v1/valuesets/from-excel` (configurable)

### 3.5. ConceptMap (bulk desde Excel)
Endpoint:
- `POST /api/v1/conceptmaps/from-excel`

### 3.6. Master Tables (bulk)
Endpoints:
- `POST /api/v1/master-tables/{table_type}/bulk`
- `POST /api/v1/master-tables/{table_type}/upload`

### 3.7. CNT Requests
Actualmente hay seed automatico en `GET /api/v1/cnt-requests` (si `seed=true`).
No hay endpoint de bulk import dedicado; se puede:
- usar pg_dump/restore
- o sumar un endpoint `/cnt-requests/bulk`

---

## 4) Ajustes recomendados para subir el repo "vacio"

### 4.1. Ignorar datos locales en Git
Agregar a `.gitignore`:
```
backend/data/*.xlsx
backend/sct_editions/**
backups/**
```

### 4.2. Desactivar carga automatica de practicas
Actualmente el backend carga practicas si existe el Excel. Se puede:
- eliminar el archivo del repo
- o agregar flag env (ej: `LOAD_PRACTICES=false`) para no cargar

### 4.3. Desactivar seed de CNT por defecto
En `GET /cnt-requests` el `seed` es true por defecto.
Opciones:
- cambiar default a `false`
- o leer `SEED_CNT=false` desde env

---

## 5) Flujo sugerido de export/import

### Opcion A: Dump completo
1. Crear dump antes de subir a GitHub
2. Subir repo sin data
3. En otro entorno, restaurar dump

### Opcion B: Re-importar por endpoints
1. Subir ZIP SCT con `/sct/editions/upload`
2. Cargar CodeSystem y ValueSet desde Excel
3. Cargar ConceptMap desde Excel
4. Cargar Master Tables (bulk/upload)
5. CNT Requests: seed o bulk endpoint

---

## 6) Cambios opcionales si queres automatizar bulk import
- Agregar scripts `scripts/export_db.sh` y `scripts/import_db.sh`
- Agregar endpoint `/cnt-requests/bulk`
- Agregar endpoint `GET /export` (no recomendado por seguridad en prod)

---

## Referencias de codigo
- Modelos DB: `backend/app/infrastructure/models.py`
- Seeds CNT: `backend/app/presentation/terminology_routes.py`
- Uploads bulk (CodeSystem/ValueSet/ConceptMap/MasterTable): `backend/app/presentation/terminology_routes.py`
- SCT bulk upload: `backend/app/presentation/sct_routes.py`
- Carga practicas desde Excel: `backend/app/main.py`
