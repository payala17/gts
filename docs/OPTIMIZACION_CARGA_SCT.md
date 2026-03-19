# Optimización de Carga de Ediciones SNOMED CT

## Resumen Ejecutivo

Este documento describe las optimizaciones implementadas en el backend del servidor de terminología para la carga eficiente de ediciones SNOMED CT Argentina. Las mejoras permiten cargar archivos ZIP de ~500MB con millones de registros en tiempos razonables.

---

## Problema Original

La carga de una edición SNOMED CT implica procesar:
- **~500,000+ conceptos**
- **~1,500,000+ descripciones**
- **~2,000,000+ relaciones**
- Múltiples refsets (language, simple, CIE-10, associations, etc.)

Un enfoque naive con INSERTs individuales o batch pequeños resultaba en tiempos de carga de horas.

---

## Arquitectura de la Solución

### 1. Pipeline de Carga

```
ZIP Upload → Extracción Selectiva → Creación de Tablas → COPY Bulk → Vista Materializada
```

### 2. Componentes Clave

| Archivo | Responsabilidad |
|---------|-----------------|
| `sct_routes.py` | Endpoints REST y orquestación del proceso |
| `sct_repository.py` | Extracción, DDL y carga de datos |
| `sct_views.py` | Vistas materializadas e índices |

---

## Optimizaciones Implementadas

### 1. Extracción Selectiva del ZIP

**Ubicación:** `sct_repository.py` → `extract_sct_edition()`

En lugar de extraer todo el contenido del ZIP (~2GB descomprimido), se filtran únicamente:
- Archivos en carpetas `/Snapshot/` o `/Resources/`
- Solo archivos `.txt` necesarios

```python
if '/Snapshot/' in file_info.filename or '/Resources/' in file_info.filename:
    if file_info.filename.endswith('.txt'):
        # Extraer solo estos archivos
```

**Beneficio:** Reduce I/O de disco y tiempo de extracción ~70%.

---

### 2. Normalización de Nombres de Archivo

**Ubicación:** `sct_repository.py` → `get_simplified_name()`

Los archivos SCT tienen nombres largos y variables. Se mapean a nombres simplificados con sufijo de fecha:

| Nombre Original | Nombre Simplificado |
|-----------------|---------------------|
| `sct2_Concept_Snapshot_AR1000221_20251120.txt` | `concept20251120.txt` |
| `sct2_Description_Snapshot_...` | `description20251120.txt` |
| `der2_cRefset_LanguageSnapshot_...` | `refsetlang20251120.txt` |

**Beneficio:** Facilita el manejo programático y crea tablas con nombres predecibles.

---

### 3. Carga Masiva con COPY FROM STDIN

**Ubicación:** `sct_repository.py` → `load_sct_data()`

Se utiliza el comando PostgreSQL `COPY FROM STDIN` en lugar de INSERTs:

```python
copy_sql = f"""
    COPY {table_name} 
    FROM STDIN 
    WITH (FORMAT CSV, DELIMITER E'\\t', QUOTE E'\\b', ENCODING 'UTF8')
"""
cursor.copy_expert(copy_sql, f)
```

**Características:**
- Lee directamente desde el file handle de Python
- Delimitador TAB (`\t`) nativo de archivos SCT
- Quote character inválido (`\b`) para evitar problemas con comillas en términos
- Encoding UTF-8 explícito

**Beneficio:** **~100x más rápido** que INSERT batch. Carga millones de filas en segundos.

---

### 4. Conteo Aproximado con reltuples

**Ubicación:** `sct_repository.py` → `get_sct_editions()`

Para mostrar el conteo de conceptos en la UI, se usa `pg_class.reltuples` en lugar de `COUNT(*)`:

```sql
SELECT reltuples::bigint 
FROM pg_class 
WHERE relname = 'concept20251120'
```

**Beneficio:** Respuesta instantánea vs ~5 segundos con COUNT(*) en tablas de 500K+ filas.

---

### 5. Vista Materializada con Índices

**Ubicación:** `sct_views.py` → `create_concept_view()`

Se crea una vista materializada que pre-calcula el JOIN entre conceptos y sus términos preferidos:

```sql
CREATE MATERIALIZED VIEW mv_concept_preferred_{edition_date} AS
SELECT DISTINCT ON (c.id)
    c.id as concept_id,
    d_pref.term as preferred_term,
    d_fsn.term as fsn_term
FROM concept{edition_date} c
LEFT JOIN description{edition_date} d_pref ON ...
LEFT JOIN refsetlang{edition_date} rl_pref ON ...
LEFT JOIN description{edition_date} d_fsn ON ...
WHERE c.active = true
ORDER BY c.id, rl_pref.acceptabilityid DESC NULLS LAST
```

**Índices creados:**
```sql
CREATE INDEX idx_mv_..._term ON mv_... (preferred_term);
CREATE INDEX idx_mv_..._fsn ON mv_... (fsn_term);
CREATE INDEX idx_mv_..._concept ON mv_... (concept_id);
```

**Beneficio:** Búsquedas de conceptos ~10x más rápidas al evitar JOINs en runtime.

---

### 6. Queries Optimizadas para Búsqueda

**Ubicación:** `sct_repository.py` → `get_sct_concepts()`

Dos estrategias según el tipo de búsqueda:

#### Búsqueda Simple (sin filtro jerárquico):
```sql
SELECT DISTINCT c.id, d_pref.term
FROM concept{date} c
JOIN description{date} d_pref ON d_pref.conceptid = c.id
    AND d_pref.active = true
    AND d_pref.languagecode = 'es'
    AND d_pref.typeid = 900000000000013009  -- Synonym
LEFT JOIN refsetlang{date} rl ON rl.referencedcomponentid = d_pref.id
    AND rl.acceptabilityid = 900000000000548007  -- Preferred
WHERE c.active = true
```

#### Búsqueda con Filtro Jerárquico:
```sql
SELECT DISTINCT d_busqueda.conceptid, d_busqueda.term, d_filtro.term
FROM description{date} d_busqueda
JOIN description{date} d_filtro ON d_busqueda.conceptid = d_filtro.conceptid
WHERE d_filtro.typeid = 900000000000003001  -- FSN para jerarquía
AND d_filtro.term ILIKE '%(procedimiento)%'
```

---

## Esquema de Tablas

Cada edición crea tablas con sufijo de fecha:

| Tabla | Descripción | Filas Típicas |
|-------|-------------|---------------|
| `concept{date}` | Conceptos activos/inactivos | ~500K |
| `description{date}` | Términos y sinónimos | ~1.5M |
| `relationship{date}` | Relaciones IS-A y atributos | ~2M |
| `refsetlang{date}` | Preferencia de términos | ~1M |
| `refsetsimple{date}` | Refsets simples | Variable |
| `refsetcie10{date}` | Mapeo a CIE-10 | ~100K |

---

## Flujo de Carga (Frontend → Backend)

```
1. Usuario sube ZIP via Upload.Dragger
2. Frontend llama POST /api/v1/sct/editions/upload
3. Backend:
   a. Valida archivo y extrae fecha del nombre
   b. Guarda ZIP en directorio temporal
   c. Extrae archivos selectivamente
   d. CREATE TABLE para cada tipo de archivo
   e. COPY FROM STDIN para carga masiva
   f. CREATE MATERIALIZED VIEW con índices
4. Frontend recibe respuesta con estadísticas
5. Se actualiza lista de ediciones
```

---

## Métricas de Rendimiento

| Operación | Antes | Después |
|-----------|-------|---------|
| Carga completa edición | ~2-4 horas | ~5-10 minutos |
| Listado de ediciones | ~5s | <100ms |
| Búsqueda de conceptos | ~3s | <500ms |
| Detalle de concepto | ~1s | <200ms |

---

## Consideraciones de Mantenimiento

### Actualizar Vista Materializada
```python
from app.infrastructure.sct_views import refresh_concept_view
refresh_concept_view(db, "20251120")
```

### Eliminar Edición
El endpoint `DELETE /api/v1/sct/editions/{date}` elimina:
1. Vista materializada
2. Todas las tablas asociadas (CASCADE)

---

## Conclusiones

Las optimizaciones clave fueron:
1. **COPY FROM STDIN** - Eliminó el cuello de botella de INSERT
2. **Vistas Materializadas** - Pre-calculan JOINs costosos
3. **reltuples** - Conteos instantáneos sin scan
4. **Extracción Selectiva** - Reduce I/O innecesario

El resultado es un sistema capaz de cargar y consultar ediciones SNOMED CT completas en tiempos aceptables para uso en producción.
