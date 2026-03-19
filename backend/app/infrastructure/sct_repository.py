import os
import zipfile
import re
import shutil
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import text
import logging

logger = logging.getLogger(__name__)

# Base directory for SCT editions
SCT_REPO_PATH = Path(__file__).parent.parent.parent / "sct_editions"


def ensure_sct_repo():
    """Ensure the SCT repository directory exists"""
    SCT_REPO_PATH.mkdir(parents=True, exist_ok=True)
    return SCT_REPO_PATH


def extract_date_from_filename(filename: str) -> Optional[str]:
    """Extract YYYYMMDD date from SCT filename"""
    match = re.search(r'(\d{8})', filename)
    return match.group(1) if match else None


def get_simplified_name(original_name: str, date: str) -> Optional[str]:
    """Map original SCT filename to simplified name"""
    name_lower = original_name.lower()
    
    mappings = {
        'sct2_concept_snapshot': f'concept{date}',
        'sct2_description_snapshot': f'description{date}',
        'sct2_relationship_snapshot': f'relationship{date}',
        'der2_crefset_languagesnapshot': f'refsetlang{date}',
        'der2_refset_simplesnapshot': f'refsetsimple{date}',
        'der2_iisssccrefset_extendedmapsnapshot': f'refsetcie10{date}',
        'der2_crefset_attributevaluesnapshot': f'refsetatributevalue{date}',
        'der2_crefset_associationsnapshot': f'refsetassociation{date}',
    }
    
    for pattern, simplified in mappings.items():
        if pattern in name_lower:
            return simplified
    
    return None


def extract_sct_edition(zip_path: str, edition_date: str) -> Dict[str, str]:
    """
    Extract SCT edition from ZIP, keeping only Snapshot and Resources.
    Returns dict mapping simplified names to file paths.
    """
    repo_path = ensure_sct_repo()
    edition_path = repo_path / f"edition_{edition_date}"
    
    # Clean up existing edition
    if edition_path.exists():
        shutil.rmtree(edition_path)
    edition_path.mkdir(parents=True)
    
    extracted_files = {}
    
    with zipfile.ZipFile(zip_path, 'r') as zf:
        for file_info in zf.filelist:
            # Only extract from Snapshot or Resources folders
            if '/Snapshot/' in file_info.filename or '/Resources/' in file_info.filename:
                if file_info.filename.endswith('.txt'):
                    # Extract date from filename
                    file_date = extract_date_from_filename(file_info.filename)
                    if not file_date:
                        file_date = edition_date
                    
                    # Get simplified name
                    basename = os.path.basename(file_info.filename)
                    simplified = get_simplified_name(basename, file_date)
                    
                    if simplified:
                        # Extract file
                        target_path = edition_path / f"{simplified}.txt"
                        with zf.open(file_info) as source:
                            with open(target_path, 'wb') as target:
                                target.write(source.read())
                        
                        extracted_files[simplified] = str(target_path)
                        logger.info(f"Extracted: {basename} -> {simplified}.txt")
    
    return extracted_files


def create_sct_tables(db: Session, edition_date: str):
    """Create all SCT tables for a specific edition date"""
    
    table_definitions = f"""
    -- Tabla concept
    DROP TABLE IF EXISTS concept{edition_date} CASCADE;
    CREATE TABLE concept{edition_date} (
        id BIGINT NOT NULL,
        effectiveTime INTEGER NOT NULL,
        active BOOLEAN NOT NULL,
        moduleId BIGINT NOT NULL,
        definitionStatusId BIGINT NOT NULL
    );

    -- Tabla description
    DROP TABLE IF EXISTS description{edition_date} CASCADE;
    CREATE TABLE description{edition_date} (
        id BIGINT NOT NULL,
        effectiveTime INTEGER NOT NULL,
        active BOOLEAN NOT NULL,
        moduleId BIGINT NOT NULL,
        conceptId BIGINT NOT NULL,
        languageCode VARCHAR(10) NOT NULL,
        typeId BIGINT NOT NULL,
        term TEXT NOT NULL,
        caseSignificanceId BIGINT NOT NULL
    );

    -- Tabla refsetLang
    DROP TABLE IF EXISTS refsetLang{edition_date} CASCADE;
    CREATE TABLE refsetLang{edition_date} (
        id UUID NOT NULL,
        effectiveTime INTEGER NOT NULL,
        active BOOLEAN NOT NULL,
        moduleId BIGINT NOT NULL,
        refsetId BIGINT NOT NULL,
        referencedComponentId BIGINT NOT NULL,
        acceptabilityId BIGINT NOT NULL
    );

    -- Tabla refsetSimple
    DROP TABLE IF EXISTS refsetSimple{edition_date} CASCADE;
    CREATE TABLE refsetSimple{edition_date} (
        id UUID NOT NULL,
        effectiveTime INTEGER NOT NULL,
        active BOOLEAN NOT NULL,
        moduleId BIGINT NOT NULL,
        refsetId BIGINT NOT NULL,
        referencedComponentId BIGINT NOT NULL
    );

    -- Tabla refsetCIE10
    DROP TABLE IF EXISTS refsetCIE10{edition_date} CASCADE;
    CREATE TABLE refsetCIE10{edition_date} (
        id UUID NOT NULL,
        effectiveTime INTEGER NOT NULL,
        active BOOLEAN NOT NULL,
        moduleId BIGINT NOT NULL,
        refsetId BIGINT NOT NULL,
        referencedComponentId BIGINT NOT NULL,
        mapGroup INT NOT NULL,
        mapPriority INT NOT NULL,
        mapRule VARCHAR(5) NOT NULL,
        mapAdvice TEXT NOT NULL,
        mapTarget VARCHAR(6) NOT NULL,
        correlationId BIGINT NOT NULL,
        mapCategoryId BIGINT NOT NULL
    );

    -- Tabla relationship
    DROP TABLE IF EXISTS relationship{edition_date} CASCADE;
    CREATE TABLE relationship{edition_date} (
        id BIGINT NOT NULL,
        effectiveTime INTEGER NOT NULL,
        active BOOLEAN NOT NULL,
        moduleId BIGINT NOT NULL,
        sourceId BIGINT NOT NULL,
        destinationId BIGINT NOT NULL,
        relationshipGroup INTEGER,
        typeId BIGINT NOT NULL,
        characteristicTypeId BIGINT,
        modifierId BIGINT
    );

    -- Tabla refsetAtributeValue
    DROP TABLE IF EXISTS refsetAtributeValue{edition_date} CASCADE;
    CREATE TABLE refsetAtributeValue{edition_date} (
        id UUID NOT NULL,
        effectiveTime INTEGER NOT NULL,
        active BOOLEAN NOT NULL,
        moduleId BIGINT NOT NULL,
        refsetId BIGINT NOT NULL,
        referencedComponentId BIGINT NOT NULL,
        valueId BIGINT NOT NULL
    );

    -- Tabla refsetAssociation
    DROP TABLE IF EXISTS refsetAssociation{edition_date} CASCADE;
    CREATE TABLE refsetAssociation{edition_date} (
        id UUID NOT NULL,
        effectiveTime INTEGER NOT NULL,
        active BOOLEAN NOT NULL,
        moduleId BIGINT NOT NULL,
        refsetId BIGINT NOT NULL,
        referencedComponentId BIGINT NOT NULL,
        targetComponentId BIGINT NOT NULL
    );
    """
    
    # Execute each statement separately
    for statement in table_definitions.split(';'):
        statement = statement.strip()
        if statement and not statement.startswith('--'):
            db.execute(text(statement))
    
    db.commit()
    logger.info(f"Created tables for edition {edition_date}")


def load_sct_data(db: Session, edition_date: str, files: Dict[str, str]):
    """Load SCT data from files into tables using COPY FROM STDIN"""
    
    # Map of simplified names to table names
    file_table_map = {
        f'concept{edition_date}': f'concept{edition_date}',
        f'description{edition_date}': f'description{edition_date}',
        f'relationship{edition_date}': f'relationship{edition_date}',
        f'refsetlang{edition_date}': f'refsetlang{edition_date}',
        f'refsetsimple{edition_date}': f'refsetsimple{edition_date}',
        f'refsetcie10{edition_date}': f'refsetcie10{edition_date}',
        f'refsetatributevalue{edition_date}': f'refsetatributevalue{edition_date}',
        f'refsetassociation{edition_date}': f'refsetassociation{edition_date}',
    }
    
    loaded = []
    errors = []
    
    for file_key, file_path in files.items():
        table_name = file_table_map.get(file_key.lower())
        if table_name:
            try:
                # Use raw connection for COPY
                connection = db.connection().connection
                cursor = connection.cursor()
                
                # Read file and use COPY FROM STDIN
                with open(file_path, 'r', encoding='utf-8') as f:
                    # Skip header line
                    next(f)
                    
                    # Use copy_expert for COPY FROM STDIN
                    copy_sql = f"""
                        COPY {table_name} 
                        FROM STDIN 
                        WITH (FORMAT CSV, DELIMITER E'\\t', QUOTE E'\\b', ENCODING 'UTF8')
                    """
                    
                    cursor.copy_expert(copy_sql, f)
                
                connection.commit()
                
                # Get row count
                cursor.execute(f"SELECT COUNT(*) FROM {table_name}")
                count = cursor.fetchone()[0]
                
                loaded.append({"table": table_name, "rows": count})
                logger.info(f"Loaded {count} rows into {table_name}")
                
            except Exception as e:
                connection.rollback()
                errors.append({"table": table_name, "error": str(e)})
                logger.error(f"Error loading {table_name}: {e}")
    
    return {"loaded": loaded, "errors": errors}


def get_sct_editions(db: Session) -> List[Dict]:
    """Get list of loaded SCT editions"""
    editions = []
    
    # Check for concept tables
    result = db.execute(text("""
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name LIKE 'concept%'
        AND table_name ~ '^concept[0-9]{8}$'
        ORDER BY table_name DESC
    """))
    
    for row in result:
        table_name = row[0]
        edition_date = table_name.replace('concept', '')
        
        # Use reltuples for fast approximate count instead of COUNT(*)
        count_result = db.execute(text(f"""
            SELECT reltuples::bigint 
            FROM pg_class 
            WHERE relname = '{table_name}'
        """))
        concept_count = count_result.scalar() or 0
        
        editions.append({
            "id": f"sct-{edition_date}",
            "edition_date": edition_date,
            "title": f"SNOMED CT Argentina Edition {edition_date[:4]}-{edition_date[4:6]}-{edition_date[6:]}",
            "concept_count": concept_count,
            "status": "active"
        })
    
    return editions


def get_sct_concepts(db: Session, edition_date: str, search: str = None, 
                     hierarchy: str = None, limit: int = 100, offset: int = 0) -> List[Dict]:
    """
    Get concepts from an SCT edition with preferred terms.
    Supports search by term and hierarchical filtering by FSN.
    """
    
    search_clause = ""
    hierarchy_clause = ""
    
    if search:
        # Escape single quotes for SQL
        search_escaped = search.replace("'", "''")
        search_clause = f"AND d_busqueda.term ILIKE '%{search_escaped}%'"
    
    if hierarchy:
        # Escape single quotes for SQL
        hierarchy_escaped = hierarchy.replace("'", "''")
        hierarchy_clause = f"AND d_filtro.term ILIKE '%({hierarchy_escaped})%'"
    
    # If hierarchy filter is used, use the hierarchical query
    if hierarchy:
        query = f"""
            SELECT DISTINCT
                d_busqueda.conceptid,
                d_busqueda.term as termino_encontrado,
                d_filtro.term as contexto_jerarquico 
            FROM description{edition_date} d_busqueda
            JOIN description{edition_date} d_filtro ON d_busqueda.conceptid = d_filtro.conceptid 
                AND d_filtro.active = true 
            WHERE 
                d_busqueda.active = true 
                AND d_filtro.typeid = 900000000000003001
                AND d_busqueda.languagecode = 'es'
                AND d_filtro.languagecode = 'es'
                {search_clause}
                {hierarchy_clause}
            ORDER BY d_busqueda.term
            LIMIT {limit} OFFSET {offset}
        """
        
        result = db.execute(text(query))
        
        concepts = []
        for row in result:
            concepts.append({
                "id": str(row[0]),
                "code": str(row[0]),
                "display": row[1],
                "synonyms": []
            })
        
        return concepts
    else:
        # Standard query without hierarchy filter - optimized
        query = f"""
            SELECT DISTINCT 
                c.id as concept_id,
                d_pref.term as preferred_term
            FROM concept{edition_date} c
            JOIN description{edition_date} d_pref ON d_pref.conceptid = c.id
                AND d_pref.active = true
                AND d_pref.languagecode = 'es'
                AND d_pref.typeid = 900000000000013009
            LEFT JOIN refsetlang{edition_date} rl ON rl.referencedcomponentid = d_pref.id
                AND rl.active = true
                AND rl.acceptabilityid = 900000000000548007
            WHERE c.active = true
            {search_clause.replace('d_busqueda', 'd_pref') if search_clause else ''}
            ORDER BY d_pref.term
            LIMIT {limit} OFFSET {offset}
        """
        
        result = db.execute(text(query))
        
        concepts = []
        for row in result:
            concepts.append({
                "id": str(row[0]),
                "code": str(row[0]),
                "display": row[1],
                "synonyms": []
            })
        
        return concepts


def get_sct_concept_detail(db: Session, edition_date: str, concept_id: str) -> Optional[Dict]:
    """Get detailed information for a single concept including all descriptions"""
    
    query = f"""
        SELECT 
            d.conceptid as id_concepto, 
            d.id as id_desc, 
            d.term,
            d.typeid,
            CASE 
                WHEN rl.acceptabilityid = 900000000000548007 THEN 'preferido'
                WHEN rl.acceptabilityid = 900000000000549004 THEN 'aceptable'
            END as tipo_aceptabilidad
        FROM description{edition_date} as d
        JOIN concept{edition_date} as c ON c.id = d.conceptid
        LEFT JOIN refsetlang{edition_date} as rl ON rl.referencedcomponentid = d.id AND rl.active = true
        WHERE d.conceptid = {concept_id}
        AND d.active = true 
        AND c.active = true 
        AND d.languagecode = 'es'
        ORDER BY 
            CASE WHEN rl.acceptabilityid = 900000000000548007 THEN 0 ELSE 1 END,
            d.term
    """
    
    result = db.execute(text(query))
    rows = result.fetchall()
    
    if not rows:
        return None
    
    concept = {
        "id": concept_id,
        "code": concept_id,
        "display": None,
        "descriptions": []
    }
    
    for row in rows:
        desc = {
            "id": str(row[1]),
            "term": row[2],
            "typeId": str(row[3]),
            "acceptability": row[4] or "sin preferencia"
        }
        
        if row[4] == 'preferido' and concept["display"] is None:
            concept["display"] = row[2]
        
        concept["descriptions"].append(desc)
    
    if concept["display"] is None and concept["descriptions"]:
        concept["display"] = concept["descriptions"][0]["term"]
    
    return concept


def get_available_refsets(db: Session, edition_date: str) -> List[Dict]:
    """Get list of available simple refsets for an edition"""
    
    query = f"""
        SELECT DISTINCT 
            rs.refsetid,
            d.term as refset_name,
            COUNT(DISTINCT rs.referencedcomponentid) as member_count
        FROM refsetsimple{edition_date} as rs
        LEFT JOIN description{edition_date} as d ON d.conceptid = rs.refsetid 
            AND d.active = true AND d.languagecode = 'es'
        LEFT JOIN refsetlang{edition_date} as rl ON rl.referencedcomponentid = d.id 
            AND rl.acceptabilityid = 900000000000548007 AND rl.active = true
        WHERE rs.active = true
        GROUP BY rs.refsetid, d.term
        ORDER BY member_count DESC
        LIMIT 50
    """
    
    result = db.execute(text(query))
    
    refsets = []
    for row in result:
        refsets.append({
            "id": str(row[0]),
            "name": row[1] or f"Refset {row[0]}",
            "member_count": row[2]
        })
    
    return refsets
