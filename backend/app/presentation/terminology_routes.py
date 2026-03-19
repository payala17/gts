from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, Form
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
import pandas as pd
import io

from app.infrastructure.database import get_db
from app.infrastructure.terminology_repository import (
    CodeSystemRepository, ValueSetRepository, 
    ConceptMapRepository, MasterTableRepository,
    CntRequestRepository
)
from app.domain.schemas import (
    CodeSystem, CodeSystemList, CodeSystemCreate,
    ValueSet, ValueSetList, ValueSetCreate, ValueSetFromHierarchy,
    ConceptMap, ConceptMapList, ConceptMapFromValueSet,
    MasterTable, MasterTableBulkCreate,
    CntRequest, CntRequestCreate, CntRequestUpdate
)

router = APIRouter(prefix="/api/v1", tags=["terminology"])


# ============ CodeSystem Routes ============

@router.get("/codesystems", response_model=List[CodeSystemList])
def list_codesystems(db: Session = Depends(get_db)):
    repo = CodeSystemRepository(db)
    codesystems = repo.get_all()
    return [
        CodeSystemList(
            id=cs.id,
            url=cs.url,
            title=cs.title,
            status=cs.status,
            concept_count=repo.get_concept_count(cs.id)
        )
        for cs in codesystems
    ]


@router.get("/codesystems/{cs_id}")
def get_codesystem(cs_id: str, db: Session = Depends(get_db)):
    repo = CodeSystemRepository(db)
    cs = repo.get_by_id(cs_id)
    if not cs:
        raise HTTPException(status_code=404, detail="CodeSystem not found")
    
    # Build FHIR-like response
    concepts = repo.get_concepts(cs_id)
    return {
        "resourceType": "CodeSystem",
        "id": cs.id,
        "url": cs.url,
        "title": cs.title,
        "status": cs.status,
        "concept": [
            {"code": c.code, "display": c.display, "definition": c.definition}
            for c in concepts
        ]
    }


@router.put("/codesystems/{cs_id}")
def create_codesystem(cs_id: str, data: dict, db: Session = Depends(get_db)):
    repo = CodeSystemRepository(db)
    existing = repo.get_by_id(cs_id)
    if existing:
        repo.delete(cs_id)
    
    cs = repo.create(cs_id, data)
    return {"id": cs.id, "status": "created"}


@router.post("/codesystems/{cs_id}/upload")
async def upload_codesystem(
    cs_id: str, 
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Upload CodeSystem concepts from Excel/CSV file"""
    content = await file.read()
    
    try:
        if file.filename.endswith('.xlsx') or file.filename.endswith('.xls'):
            df = pd.read_excel(io.BytesIO(content))
        else:
            df = pd.read_csv(io.BytesIO(content))
        
        # Expect columns: code, display, definition (optional), parent_code (optional)
        concepts = []
        for _, row in df.iterrows():
            concepts.append({
                "code": str(row.get("code", row.iloc[0])),
                "display": str(row.get("display", row.iloc[1] if len(row) > 1 else "")),
                "definition": str(row.get("definition", "")) if "definition" in row else None,
                "parent_code": str(row.get("parent_code", "")) if "parent_code" in row else None
            })
        
        repo = CodeSystemRepository(db)
        existing = repo.get_by_id(cs_id)
        if existing:
            repo.delete(cs_id)
        
        cs = repo.create(cs_id, {
            "url": f"http://example.org/CodeSystem/{cs_id}",
            "title": cs_id,
            "concepts": concepts
        })
        
        return {"success": True, "message": f"Loaded {len(concepts)} concepts", "id": cs.id}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/codesystems/{cs_id}")
def delete_codesystem(cs_id: str, db: Session = Depends(get_db)):
    repo = CodeSystemRepository(db)
    if repo.delete(cs_id):
        return {"status": "deleted"}
    raise HTTPException(status_code=404, detail="CodeSystem not found")


# ============ ValueSet Routes ============

@router.get("/valuesets")
def list_valuesets(db: Session = Depends(get_db)):
    from sqlalchemy import text
    
    repo = ValueSetRepository(db)
    valuesets = repo.get_all()
    result = []
    
    # Cache for edition validation results
    edition_valid_codes_cache = {}
    
    for vs in valuesets:
        concepts = repo.get_concepts(vs.id)
        invalid_count = 0
        
        if concepts:
            # Group by system
            systems = {}
            for c in concepts:
                if c.system not in systems:
                    systems[c.system] = []
                systems[c.system].append(c.code)
            
            for system, codes in systems.items():
                if 'snomed.info/sct' in system:
                    edition_date = system.split('/')[-1]
                    if edition_date.isdigit():
                        # Check cache first
                        cache_key = f"{edition_date}_{','.join(sorted(codes))}"
                        if cache_key not in edition_valid_codes_cache:
                            try:
                                codes_as_bigint = [int(c) for c in codes if c.isdigit()]
                                if codes_as_bigint:
                                    query_result = db.execute(text(f"""
                                        SELECT DISTINCT conceptid::text FROM description{edition_date}
                                        WHERE conceptid = ANY(:codes) AND active = true
                                    """), {"codes": codes_as_bigint})
                                    edition_valid_codes_cache[cache_key] = {row[0] for row in query_result.fetchall()}
                                else:
                                    edition_valid_codes_cache[cache_key] = set()
                            except:
                                edition_valid_codes_cache[cache_key] = set()
                        
                        valid_codes = edition_valid_codes_cache[cache_key]
                        for code in codes:
                            if code not in valid_codes:
                                invalid_count += 1
        
        result.append({
            "id": vs.id,
            "url": vs.url,
            "title": vs.title,
            "status": vs.status,
            "concept_count": repo.get_concept_count(vs.id),
            "invalid_count": invalid_count
        })
    
    return result


@router.get("/valuesets/{vs_id}")
def get_valueset(vs_id: str, db: Session = Depends(get_db)):
    repo = ValueSetRepository(db)
    vs = repo.get_by_id(vs_id)
    if not vs:
        raise HTTPException(status_code=404, detail="ValueSet not found")
    
    # Build FHIR-like response
    concepts = repo.get_concepts(vs_id)
    
    # Group by system
    systems = {}
    for c in concepts:
        if c.system not in systems:
            systems[c.system] = []
        concept_data = {"code": c.code, "display": c.display}
        if c.properties:
            concept_data["properties"] = c.properties
        systems[c.system].append(concept_data)
    
    compose = {
        "include": [
            {"system": system, "concept": concepts_list}
            for system, concepts_list in systems.items()
        ]
    }
    
    return {
        "resourceType": "ValueSet",
        "id": vs.id,
        "url": vs.url,
        "title": vs.title,
        "status": vs.status,
        "compose": compose
    }


@router.get("/valuesets/{vs_id}/validate")
def validate_valueset_codes(vs_id: str, db: Session = Depends(get_db)):
    """Validate all codes in a ValueSet against their respective CodeSystems"""
    from sqlalchemy import text
    
    repo = ValueSetRepository(db)
    vs = repo.get_by_id(vs_id)
    if not vs:
        raise HTTPException(status_code=404, detail="ValueSet not found")
    
    concepts = repo.get_concepts(vs_id)
    invalid_codes = []
    
    # Group concepts by system
    systems = {}
    for c in concepts:
        if c.system not in systems:
            systems[c.system] = []
        systems[c.system].append(c)
    
    # Validate each system's codes
    for system, system_concepts in systems.items():
        codes_to_check = [c.code for c in system_concepts]
        print(f"DEBUG validate: system='{system}', num_codes={len(codes_to_check)}")
        
        if 'snomed.info/sct' in system:
            # Extract edition date from system URL
            # Format: http://snomed.info/sct/20240901
            try:
                edition_date = system.split('/')[-1]
                if edition_date.isdigit():
                    # Convert codes to bigint for comparison
                    codes_as_bigint = []
                    code_to_original = {}  # Map bigint back to original string
                    invalid_format_codes = []
                    
                    for code in codes_to_check:
                        try:
                            code_int = int(code)
                            codes_as_bigint.append(code_int)
                            code_to_original[str(code_int)] = code
                        except ValueError:
                            invalid_format_codes.append(code)  # Invalid code format
                    
                    # Codes with invalid format are automatically invalid
                    for c in system_concepts:
                        if c.code in invalid_format_codes:
                            invalid_codes.append({
                                "code": c.code,
                                "display": c.display,
                                "system": system
                            })
                    
                    if codes_as_bigint:
                        result = db.execute(text(f"""
                            SELECT DISTINCT conceptid::text FROM description{edition_date}
                            WHERE conceptid = ANY(:codes) AND active = true
                        """), {"codes": codes_as_bigint})
                        valid_codes = {row[0] for row in result.fetchall()}
                        
                        print(f"DEBUG: Checking {len(codes_as_bigint)} codes against edition {edition_date}")
                        print(f"DEBUG: Found {len(valid_codes)} valid codes in DB")
                        
                        for c in system_concepts:
                            if c.code not in invalid_format_codes and c.code not in valid_codes:
                                print(f"DEBUG: Code '{c.code}' NOT in valid_codes - marking as invalid")
                                invalid_codes.append({
                                    "code": c.code,
                                    "display": c.display,
                                    "system": system
                                })
            except Exception as e:
                print(f"Error validating SNOMED CT codes: {e}")
                import traceback
                traceback.print_exc()
        else:
            # For other CodeSystems, check against the CodeSystem concepts
            cs_repo = CodeSystemRepository(db)
            # Try to find CodeSystem by URL
            cs = None
            all_cs = cs_repo.get_all()
            for candidate in all_cs:
                if candidate.url == system:
                    cs = candidate
                    break
            
            if cs:
                cs_concepts = cs_repo.get_concepts(cs.id)
                valid_codes = {c.code for c in cs_concepts}
                
                for c in system_concepts:
                    if c.code not in valid_codes:
                        invalid_codes.append({
                            "code": c.code,
                            "display": c.display,
                            "system": system
                        })
    
    return {
        "valueset_id": vs_id,
        "total_codes": len(concepts),
        "invalid_count": len(invalid_codes),
        "invalid_codes": invalid_codes
    }


@router.get("/valuesets/{vs_id}/lookup-code")
def lookup_code_descriptions(
    vs_id: str, 
    code: str = Query(..., description="SCT code to look up"),
    db: Session = Depends(get_db)
):
    """Look up all descriptions for a given SCT code based on the ValueSet's CodeSystem"""
    from sqlalchemy import text
    
    repo = ValueSetRepository(db)
    vs = repo.get_by_id(vs_id)
    if not vs:
        raise HTTPException(status_code=404, detail="ValueSet not found")
    
    # Get the system URL from the first concept to determine the edition
    concepts = repo.get_concepts(vs_id)
    if not concepts:
        return {"code": code, "descriptions": []}
    
    system = concepts[0].system
    descriptions = []
    
    if 'snomed.info/sct' in system:
        try:
            edition_date = system.split('/')[-1]
            if edition_date.isdigit():
                # Optimized query: get Spanish synonyms (typeid = 900000000000013009) for this concept
                result = db.execute(text(f"""
                    SELECT DISTINCT term
                    FROM description{edition_date}
                    WHERE conceptid = :code 
                      AND typeid = 900000000000013009
                      AND languagecode = 'es'
                      AND active = true
                    ORDER BY term
                    LIMIT 20
                """), {"code": code})
                
                for row in result.fetchall():
                    descriptions.append({
                        "term": row[0],
                        "type": "Synonym"
                    })
        except Exception as e:
            print(f"Error looking up code: {e}")
    
    return {
        "code": code,
        "descriptions": descriptions,
        "valid": len(descriptions) > 0
    }


@router.put("/valuesets/{vs_id}")
def create_valueset(vs_id: str, data: ValueSetCreate, db: Session = Depends(get_db)):
    repo = ValueSetRepository(db)
    existing = repo.get_by_id(vs_id)
    if existing:
        repo.delete(vs_id)
    
    vs = repo.create(vs_id, data.model_dump())
    return {"id": vs.id, "status": "created"}


@router.patch("/valuesets/{vs_id}/concepts/{old_code}")
def update_valueset_concept(
    vs_id: str, 
    old_code: str,
    new_code: str = Query(...),
    new_display: str = Query(...),
    db: Session = Depends(get_db)
):
    """Update a concept's code and display in a ValueSet"""
    repo = ValueSetRepository(db)
    vs = repo.get_by_id(vs_id)
    if not vs:
        raise HTTPException(status_code=404, detail="ValueSet not found")
    
    # Update the concept in the database
    updated = repo.update_concept(vs_id, old_code, new_code, new_display)
    if not updated:
        raise HTTPException(status_code=404, detail="Concept not found")
    
    return {"status": "updated", "old_code": old_code, "new_code": new_code, "new_display": new_display}


@router.post("/valuesets/from-hierarchy")
def create_valueset_from_hierarchy(data: ValueSetFromHierarchy, db: Session = Depends(get_db)):
    repo = ValueSetRepository(db)
    existing = repo.get_by_id(data.id)
    if existing:
        repo.delete(data.id)
    
    try:
        vs = repo.create_from_hierarchy(
            data.id, data.title, data.codesystem_id, data.parent_codes, db
        )
        return {"id": vs.id, "status": "created"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/valuesets/{vs_id}")
def update_valueset(vs_id: str, data: dict, db: Session = Depends(get_db)):
    repo = ValueSetRepository(db)
    vs = repo.update(vs_id, data)
    if not vs:
        raise HTTPException(status_code=404, detail="ValueSet not found")
    return {"id": vs.id, "status": "updated"}


@router.post("/valuesets/{vs_id}/upload")
async def upload_valueset(
    vs_id: str,
    codesystem_id: str = Query(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Upload ValueSet concepts from Excel file and validate against CodeSystem"""
    content = await file.read()
    
    try:
        if file.filename.endswith('.xlsx') or file.filename.endswith('.xls'):
            df = pd.read_excel(io.BytesIO(content))
        else:
            df = pd.read_csv(io.BytesIO(content))
        
        codes = [str(row.iloc[0]).strip() for _, row in df.iterrows()]
        
        # Validate against CodeSystem
        cs_repo = CodeSystemRepository(db)
        cs = cs_repo.get_by_id(codesystem_id)
        if not cs:
            raise HTTPException(status_code=404, detail="CodeSystem not found")
        
        cs_concepts = cs_repo.get_concepts(codesystem_id)
        cs_code_map = {c.code: c for c in cs_concepts}
        
        valid_codes = []
        invalid_codes = []
        for code in codes:
            if code in cs_code_map:
                valid_codes.append({
                    "code": code,
                    "display": cs_code_map[code].display
                })
            else:
                invalid_codes.append(code)
        
        if invalid_codes:
            return {
                "success": False,
                "validation": {
                    "valid_count": len(valid_codes),
                    "invalid_count": len(invalid_codes),
                    "invalid_codes": invalid_codes[:20]  # Limit to 20
                }
            }
        
        # Create ValueSet
        vs_repo = ValueSetRepository(db)
        existing = vs_repo.get_by_id(vs_id)
        if existing:
            vs_repo.delete(vs_id)
        
        vs = vs_repo.create(vs_id, {
            "title": vs_id,
            "codesystem_url": cs.url,
            "concepts": valid_codes
        })
        
        return {
            "success": True,
            "message": f"Created ValueSet with {len(valid_codes)} concepts"
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/valuesets/{vs_id}")
def delete_valueset(vs_id: str, db: Session = Depends(get_db)):
    repo = ValueSetRepository(db)
    if repo.delete(vs_id):
        return {"status": "deleted"}
    raise HTTPException(status_code=404, detail="ValueSet not found")


@router.post("/valuesets/analyze-excel")
async def analyze_excel(file: UploadFile = File(...)):
    """Analyze Excel file and return columns and preview data"""
    content = await file.read()
    
    try:
        if file.filename.endswith('.xlsx') or file.filename.endswith('.xls'):
            df = pd.read_excel(io.BytesIO(content))
        else:
            df = pd.read_csv(io.BytesIO(content))
        
        columns = df.columns.tolist()
        preview = df.head(5).fillna('').to_dict('records')
        
        return {
            "columns": columns,
            "preview": preview,
            "total_rows": len(df)
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error reading file: {str(e)}")


@router.post("/valuesets/from-excel")
async def create_valuesets_from_excel(
    file: UploadFile = File(...),
    config: str = Form(...),
    db: Session = Depends(get_db)
):
    """
    Create ValueSet(s) from Excel with flexible configuration.
    Config JSON:
    {
        "name_mode": "manual" | "column",
        "valueset_name": "vs-name" (if manual),
        "name_column": "column_name" (if column mode),
        "codesystem_mappings": [
            {
                "codesystem_id": "sct-20251120" or "my-codesystem",
                "code_column": "Best_ID",
                "display_column": "Best_Term" (optional)
            }
        ],
        "property_mappings": [
            {
                "column": "id_hosp",
                "name": "hospital",
                "master_table": "hospitales" (optional)
            }
        ]
    }
    """
    import json
    from sqlalchemy import text
    
    content = await file.read()
    
    try:
        config_data = json.loads(config)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid config JSON")
    
    try:
        if file.filename.endswith('.xlsx') or file.filename.endswith('.xls'):
            df = pd.read_excel(io.BytesIO(content))
        else:
            df = pd.read_csv(io.BytesIO(content))
        
        name_mode = config_data.get('name_mode', 'manual')
        source_mode = config_data.get('source_mode', 'codesystem')
        mappings = config_data.get('codesystem_mappings', [])
        master_table_mapping = config_data.get('master_table_mapping')
        property_mappings = config_data.get('property_mappings', [])
        
        # Pre-cache master tables to avoid N+1 queries
        master_cache = {}
        # Cache for property mappings
        for prop_map in property_mappings:
            mt = prop_map.get('master_table', '')
            if mt and mt not in master_cache:
                try:
                    result = db.execute(text("""
                        SELECT code, description FROM master_tables 
                        WHERE table_type = :table_type
                    """), {"table_type": mt})
                    master_cache[mt] = {row[0]: row[1] for row in result.fetchall()}
                except:
                    master_cache[mt] = {}
        
        # Cache for master table source mode
        if source_mode == 'mastertable' and master_table_mapping:
            mt_type = master_table_mapping.get('table_type', '')
            if mt_type and mt_type not in master_cache:
                try:
                    result = db.execute(text("""
                        SELECT code, description FROM master_tables 
                        WHERE table_type = :table_type
                    """), {"table_type": mt_type})
                    master_cache[mt_type] = {row[0]: row[1] for row in result.fetchall()}
                except:
                    master_cache[mt_type] = {}
        
        # Validate source configuration
        if source_mode == 'codesystem' and not mappings:
            raise HTTPException(status_code=400, detail="No codesystem mappings provided")
        if source_mode == 'mastertable' and not master_table_mapping:
            raise HTTPException(status_code=400, detail="No master table mapping provided")
        
        # Group data by valueset name
        if name_mode == 'manual':
            valueset_name = config_data.get('valueset_name', 'vs-from-excel')
            groups = {valueset_name: df}
        else:
            name_column = config_data.get('name_column')
            if not name_column or name_column not in df.columns:
                raise HTTPException(status_code=400, detail=f"Column '{name_column}' not found")
            groups = {str(name): group_df for name, group_df in df.groupby(name_column)}
        
        # Build lookup for group names to master table descriptions (for title enrichment)
        group_name_to_description = {}
        title_enrichment = config_data.get('title_enrichment')
        if name_mode == 'column' and title_enrichment:
            te_master_table = title_enrichment.get('master_table', '')
            te_display_column = title_enrichment.get('display_column', '')
            
            if te_master_table == '__excel__':
                # Use display column directly from Excel
                if te_display_column:
                    for group_name, group_df in groups.items():
                        if te_display_column in group_df.columns:
                            first_display = group_df[te_display_column].iloc[0] if len(group_df) > 0 else None
                            if pd.notna(first_display) and str(first_display).strip():
                                group_name_to_description[group_name] = str(first_display).strip()
            else:
                # Use master table for enrichment
                # Cache the specified master table if not already cached
                if te_master_table and te_master_table not in master_cache:
                    try:
                        result = db.execute(text("""
                            SELECT code, description FROM master_tables 
                            WHERE table_type = :table_type
                        """), {"table_type": te_master_table})
                        master_cache[te_master_table] = {row[0]: row[1] for row in result.fetchall()}
                    except:
                        master_cache[te_master_table] = {}
                
                # Build title enrichment lookup
                if te_master_table and te_master_table in master_cache:
                    for group_name, group_df in groups.items():
                        if te_display_column == 'description' and group_name in master_cache[te_master_table]:
                            # Use master table description
                            group_name_to_description[group_name] = master_cache[te_master_table][group_name]
                        elif te_display_column == 'code':
                            # Use the code itself (group_name is already the code)
                            group_name_to_description[group_name] = group_name
        
        vs_repo = ValueSetRepository(db)
        created_valuesets = []
        all_validation_errors = []
        all_invalid_codes = []  # Track invalid codes across all groups
        
        for vs_name, group_df in groups.items():
            # Sanitize valueset ID
            vs_id = vs_name.lower().replace(' ', '-').replace('_', '-')
            vs_id = ''.join(c for c in vs_id if c.isalnum() or c == '-')
            if not vs_id.startswith('vs-'):
                vs_id = f'vs-{vs_id}'
            
            # Enrich title with master table description if available
            vs_title = group_name_to_description.get(vs_name, vs_name)
            
            # Collect concepts from all mappings
            all_concepts = []
            
            # Process based on source mode
            if source_mode == 'mastertable' and master_table_mapping:
                # Master table mode
                mt_type = master_table_mapping.get('table_type', '')
                code_col = master_table_mapping.get('code_column', '')
                display_col = master_table_mapping.get('display_column', '')
                
                if code_col and code_col in group_df.columns:
                    cs_url = f"http://pba.gob.ar/fhir/CodeSystem/{mt_type}"
                    
                    for _, row in group_df.iterrows():
                        code_val = row.get(code_col)
                        if pd.notna(code_val) and str(code_val).strip():
                            code = str(code_val).strip()
                            if code.endswith('.0') and code[:-2].isdigit():
                                code = code[:-2]
                            
                            # Get display from Excel or master table
                            display = ''
                            if display_col and display_col in group_df.columns:
                                display_val = row.get(display_col)
                                if pd.notna(display_val):
                                    display = str(display_val).strip()
                            
                            # If no display from Excel, get from master table cache
                            if not display and mt_type in master_cache:
                                display = master_cache[mt_type].get(code, '')
                            
                            # Enrich code with description from master table
                            enriched_display = display
                            if mt_type in master_cache and code in master_cache[mt_type]:
                                mt_desc = master_cache[mt_type][code]
                                if mt_desc and not display:
                                    enriched_display = mt_desc
                            
                            all_concepts.append({
                                'code': code,
                                'display': enriched_display,
                                'system': cs_url,
                                'row_properties': {}
                            })
            else:
                # CodeSystem mode (original logic)
                for mapping in mappings:
                    cs_id = mapping.get('codesystem_id', '')
                    code_col = mapping.get('code_column', '')
                    display_col = mapping.get('display_column', '')
                    
                    if not cs_id or not code_col:
                        continue
                    
                    if code_col not in group_df.columns:
                        continue
                    
                    # Get codes from this column with properties
                    codes_data = []
                    for _, row in group_df.iterrows():
                        code_val = row.get(code_col)
                        if pd.notna(code_val) and str(code_val).strip():
                            code = str(code_val).strip()
                            if code.endswith('.0') and code[:-2].isdigit():
                                code = code[:-2]
                            display = ''
                            if display_col and display_col in group_df.columns:
                                display_val = row.get(display_col)
                                if pd.notna(display_val):
                                    display = str(display_val).strip()
                            
                            # Extract properties from configured columns
                            row_properties = {}
                            for prop_map in property_mappings:
                                prop_col = prop_map.get('column', '')
                                prop_name = prop_map.get('name', prop_col)
                                master_table = prop_map.get('master_table', '')
                                if prop_col and prop_col in group_df.columns:
                                    prop_val = row.get(prop_col)
                                    if pd.notna(prop_val):
                                        prop_str = str(prop_val).strip()
                                        if prop_str.endswith('.0') and prop_str[:-2].isdigit():
                                            prop_str = prop_str[:-2]
                                        raw_values = [v.strip() for v in prop_str.split(',') if v.strip()]
                                        
                                        if master_table and master_table in master_cache:
                                            enriched_values = []
                                            for val in raw_values:
                                                desc = master_cache[master_table].get(val)
                                                if desc:
                                                    enriched_values.append(f"{val} - {desc}")
                                                else:
                                                    enriched_values.append(val)
                                            row_properties[prop_name] = enriched_values
                                        else:
                                            row_properties[prop_name] = raw_values
                            
                            codes_data.append({'code': code, 'display': display, 'row_properties': row_properties})
                    
                    # Determine CodeSystem URL
                    if cs_id.startswith('sct-'):
                        edition_date = cs_id.replace('sct-', '')
                        cs_url = f"http://snomed.info/sct/{edition_date}"
                        
                        try:
                            all_codes_list = [cd['code'] for cd in codes_data]
                            if all_codes_list:
                                result = db.execute(text(f"""
                                    SELECT DISTINCT d.conceptid, d.term 
                                    FROM description{edition_date} d
                                    WHERE d.conceptid = ANY(:codes) AND d.active = true
                                    AND d.languagecode = 'es'
                                """), {"codes": all_codes_list})
                                sct_lookup = {str(row[0]): row[1] for row in result.fetchall()}
                                
                                valid_codes = []
                                invalid_codes = []
                                for cd in codes_data:
                                    if cd['code'] in sct_lookup:
                                        valid_codes.append({
                                            'code': cd['code'],
                                            'display': cd['display'] or sct_lookup[cd['code']],
                                            'row_properties': cd.get('row_properties', {})
                                        })
                                    else:
                                        invalid_codes.append({
                                            'code': cd['code'],
                                            'display': cd['display'],
                                            'codesystem': cs_id,
                                            'valueset': vs_id
                                        })
                                codes_data = valid_codes
                                all_invalid_codes.extend(invalid_codes)
                        except Exception:
                            db.rollback()
                    else:
                        cs_repo = CodeSystemRepository(db)
                        cs = cs_repo.get_by_id(cs_id)
                        cs_url = cs.url if cs else f"http://example.org/CodeSystem/{cs_id}"
                        
                        if cs:
                            cs_concepts = cs_repo.get_concepts(cs_id)
                            cs_code_map = {c.code: c for c in cs_concepts}
                            valid_codes = []
                            invalid_codes = []
                            for cd in codes_data:
                                if cd['code'] in cs_code_map:
                                    valid_codes.append({
                                        'code': cd['code'],
                                        'display': cd['display'] or cs_code_map[cd['code']].display,
                                        'row_properties': cd.get('row_properties', {})
                                    })
                                else:
                                    invalid_codes.append({
                                        'code': cd['code'],
                                        'display': cd['display'],
                                        'codesystem': cs_id,
                                        'valueset': vs_id
                                    })
                            codes_data = valid_codes
                            all_invalid_codes.extend(invalid_codes)
                    
                    # Add to all_concepts with system and properties
                    for cd in codes_data:
                        all_concepts.append({
                            'code': cd['code'],
                            'display': cd['display'],
                            'system': cs_url,
                            'row_properties': cd.get('row_properties', {})
                        })
            
            # Remove duplicates and merge properties
            concepts_map = {}
            for c in all_concepts:
                key = (c['system'], c['code'])
                if key not in concepts_map:
                    concepts_map[key] = {
                        'code': c['code'],
                        'display': c['display'],
                        'system': c['system'],
                        'properties': {}
                    }
                # Merge properties - accumulate unique values for each property
                row_props = c.get('row_properties', {})
                for prop_name, prop_values in row_props.items():
                    if prop_name not in concepts_map[key]['properties']:
                        concepts_map[key]['properties'][prop_name] = set()
                    concepts_map[key]['properties'][prop_name].update(prop_values)
            
            # Convert sets to sorted lists
            unique_concepts = []
            for concept in concepts_map.values():
                props = {k: sorted(list(v)) for k, v in concept['properties'].items()}
                unique_concepts.append({
                    'code': concept['code'],
                    'display': concept['display'],
                    'system': concept['system'],
                    'properties': props if props else None
                })
            
            if unique_concepts:
                # Delete existing if exists
                existing = vs_repo.get_by_id(vs_id)
                if existing:
                    vs_repo.delete(vs_id)
                
                # Create ValueSet
                vs = vs_repo.create(vs_id, {
                    "title": vs_title,
                    "concepts": unique_concepts
                })
                created_valuesets.append({
                    "id": vs_id,
                    "title": vs_title,
                    "concept_count": len(unique_concepts)
                })
        
        return {
            "success": True,
            "valuesets_created": len(created_valuesets),
            "valuesets": created_valuesets,
            "invalid_codes": all_invalid_codes if all_invalid_codes else None
        }
        
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


# ============ ConceptMap Routes ============

@router.get("/conceptmaps", response_model=List[ConceptMapList])
def list_conceptmaps(db: Session = Depends(get_db)):
    repo = ConceptMapRepository(db)
    conceptmaps = repo.get_all()
    return [
        ConceptMapList(
            id=cm.id,
            url=cm.url,
            title=cm.title,
            status=cm.status,
            mapping_count=repo.get_mapping_count(cm.id),
            mapped_count=repo.get_mapped_count(cm.id)
        )
        for cm in conceptmaps
    ]


@router.get("/conceptmaps/{cm_id}")
def get_conceptmap(cm_id: str, db: Session = Depends(get_db)):
    repo = ConceptMapRepository(db)
    cm = repo.get_by_id(cm_id)
    if not cm:
        raise HTTPException(status_code=404, detail="ConceptMap not found")
    
    # Build FHIR-like response with groups
    mappings = repo.get_mappings(cm_id)
    
    # Group by source_system
    groups = {}
    for m in mappings:
        key = m.source_system
        if key not in groups:
            groups[key] = {
                "source": m.source_system,
                "target": cm.target_system,
                "elements": {}
            }
        
        if m.source_code not in groups[key]["elements"]:
            groups[key]["elements"][m.source_code] = {
                "code": m.source_code,
                "display": m.source_display,
                "target": []
            }
        
        if m.target_code:
            groups[key]["elements"][m.source_code]["target"].append({
                "code": m.target_code,
                "display": m.target_display,
                "equivalence": m.equivalence
            })
    
    return {
        "resourceType": "ConceptMap",
        "id": cm.id,
        "url": cm.url,
        "title": cm.title,
        "status": cm.status,
        "group": [
            {
                "source": g["source"],
                "target": g["target"],
                "element": list(g["elements"].values())
            }
            for g in groups.values()
        ]
    }


@router.put("/conceptmaps/{cm_id}")
def create_conceptmap(cm_id: str, data: dict, db: Session = Depends(get_db)):
    repo = ConceptMapRepository(db)
    existing = repo.get_by_id(cm_id)
    if existing:
        repo.delete(cm_id)
    
    cm = repo.create(cm_id, data)
    return {"id": cm.id, "status": "created"}


@router.post("/conceptmaps/from-valueset")
def create_conceptmap_from_valueset(data: ConceptMapFromValueSet, db: Session = Depends(get_db)):
    repo = ConceptMapRepository(db)
    existing = repo.get_by_id(data.id)
    if existing:
        repo.delete(data.id)
    
    try:
        cm = repo.create_from_valueset(
            data.id, data.title, data.valueset_id, data.target_system_url, db
        )
        return {"id": cm.id, "status": "created"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.patch("/conceptmaps/{cm_id}/element/{element_code}")
def update_conceptmap_targets(cm_id: str, element_code: str, data: dict, db: Session = Depends(get_db)):
    """Update targets for a specific element, or update entire conceptmap if element_code is 'null'"""
    repo = ConceptMapRepository(db)
    
    if element_code == "null" and "group" in data:
        # Full update
        cm = repo.update_mappings(cm_id, data["group"])
    else:
        # TODO: Implement single element update
        raise HTTPException(status_code=501, detail="Single element update not implemented")
    
    if not cm:
        raise HTTPException(status_code=404, detail="ConceptMap not found")
    return {"id": cm.id, "status": "updated"}


@router.post("/conceptmaps/{cm_id}/sync")
def sync_conceptmap(cm_id: str, db: Session = Depends(get_db)):
    repo = ConceptMapRepository(db)
    result = repo.sync_with_valueset(cm_id, db)
    return result


@router.delete("/conceptmaps/{cm_id}")
def delete_conceptmap(cm_id: str, db: Session = Depends(get_db)):
    repo = ConceptMapRepository(db)
    if repo.delete(cm_id):
        return {"status": "deleted"}
    raise HTTPException(status_code=404, detail="ConceptMap not found")


@router.post("/conceptmaps/from-excel")
async def create_conceptmaps_from_excel(
    file: UploadFile = File(...),
    config: str = Form(...),
    db: Session = Depends(get_db)
):
    """
    Create ConceptMap(s) from Excel with flexible configuration.
    Config JSON:
    {
        "name_mode": "manual" | "column",
        "conceptmap_name": "cm-name" (if manual),
        "name_column": "column_name" (if column mode),
        "source_system": "http://example.org/local",
        "source_code_column": "id",
        "source_display_column": "TEXTO_BUSCADO",
        "target_system": "http://snomed.info/sct",
        "target_code_column": "Best_ID",
        "target_display_column": "Best_Term",
        "equivalence_column": "Relationship" (optional)
    }
    """
    import json
    
    content = await file.read()
    
    try:
        config_data = json.loads(config)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid config JSON")
    
    try:
        if file.filename.endswith('.xlsx') or file.filename.endswith('.xls'):
            df = pd.read_excel(io.BytesIO(content))
        else:
            df = pd.read_csv(io.BytesIO(content))
        
        name_mode = config_data.get('name_mode', 'manual')
        source_system = config_data.get('source_system', 'http://example.org/local')
        source_code_col = config_data.get('source_code_column', '')
        source_display_col = config_data.get('source_display_column', '')
        target_system = config_data.get('target_system', 'http://snomed.info/sct')
        target_code_col = config_data.get('target_code_column', '')
        target_display_col = config_data.get('target_display_column', '')
        equivalence_col = config_data.get('equivalence_column', '')
        
        if not source_code_col or source_code_col not in df.columns:
            raise HTTPException(status_code=400, detail=f"Source code column '{source_code_col}' not found")
        if not target_code_col or target_code_col not in df.columns:
            raise HTTPException(status_code=400, detail=f"Target code column '{target_code_col}' not found")
        
        # Group data by conceptmap name
        if name_mode == 'manual':
            conceptmap_name = config_data.get('conceptmap_name', 'cm-from-excel')
            groups = {conceptmap_name: df}
        else:
            name_column = config_data.get('name_column')
            if not name_column or name_column not in df.columns:
                raise HTTPException(status_code=400, detail=f"Column '{name_column}' not found")
            groups = {str(name): group_df for name, group_df in df.groupby(name_column)}
        
        cm_repo = ConceptMapRepository(db)
        created_conceptmaps = []
        
        # Map equivalence values
        equivalence_map = {
            'equivalent': 'equivalent',
            'equal': 'equivalent',
            'equivalente': 'equivalent',
            'source-is-narrower-than-target': 'narrower',
            'narrower': 'narrower',
            'source-is-broader-than-target': 'wider',
            'wider': 'wider',
            'related': 'relatedto',
            'relatedto': 'relatedto',
            'unmatched': 'unmatched',
            'disjoint': 'disjoint'
        }
        
        for cm_name, group_df in groups.items():
            # Sanitize conceptmap ID
            cm_id = cm_name.lower().replace(' ', '-').replace('_', '-')
            cm_id = ''.join(c for c in cm_id if c.isalnum() or c == '-')
            if not cm_id.startswith('cm-'):
                cm_id = f'cm-{cm_id}'
            
            # Build mappings grouped by source code
            mappings_by_source = {}
            
            for _, row in group_df.iterrows():
                source_code = row.get(source_code_col)
                target_code = row.get(target_code_col)
                
                if pd.isna(source_code) or pd.isna(target_code):
                    continue
                
                source_code = str(source_code).strip()
                target_code = str(target_code).strip()
                # Handle numeric codes that pandas reads as float (e.g., 1234.0 -> "1234")
                if source_code.endswith('.0') and source_code[:-2].isdigit():
                    source_code = source_code[:-2]
                if target_code.endswith('.0') and target_code[:-2].isdigit():
                    target_code = target_code[:-2]
                
                if not source_code or not target_code:
                    continue
                
                source_display = ''
                if source_display_col and source_display_col in group_df.columns:
                    val = row.get(source_display_col)
                    if pd.notna(val):
                        source_display = str(val).strip()
                
                target_display = ''
                if target_display_col and target_display_col in group_df.columns:
                    val = row.get(target_display_col)
                    if pd.notna(val):
                        target_display = str(val).strip()
                
                equivalence = 'equivalent'
                if equivalence_col and equivalence_col in group_df.columns:
                    val = row.get(equivalence_col)
                    if pd.notna(val):
                        eq_raw = str(val).strip().lower()
                        equivalence = equivalence_map.get(eq_raw, 'equivalent')
                
                key = (source_code, source_display)
                if key not in mappings_by_source:
                    mappings_by_source[key] = {
                        'source_code': source_code,
                        'source_display': source_display,
                        'targets': []
                    }
                
                mappings_by_source[key]['targets'].append({
                    'code': target_code,
                    'display': target_display,
                    'equivalence': equivalence
                })
            
            if mappings_by_source:
                # Delete existing if exists
                existing = cm_repo.get_by_id(cm_id)
                if existing:
                    cm_repo.delete(cm_id)
                
                # Create ConceptMap with mappings
                cm_data = {
                    "title": cm_name,
                    "source_system": source_system,
                    "target_system": target_system,
                    "group": [{
                        "source": source_system,
                        "target": target_system,
                        "element": [
                            {
                                "code": m['source_code'],
                                "display": m['source_display'],
                                "target": m['targets']
                            }
                            for m in mappings_by_source.values()
                        ]
                    }]
                }
                
                cm = cm_repo.create(cm_id, cm_data)
                created_conceptmaps.append({
                    "id": cm_id,
                    "title": cm_name,
                    "mapping_count": len(mappings_by_source)
                })
        
        return {
            "success": True,
            "conceptmaps_created": len(created_conceptmaps),
            "conceptmaps": created_conceptmaps
        }
        
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


# ============ CNT Requests Routes ============

def _parse_cnt_date(value: str):
    return datetime.strptime(value, "%d/%m/%Y").date()


_CNT_REQUEST_SEED = [
    {
        "id": 1,
        "origin": "Usuario",
        "recurrence": 1,
        "requester": "Pablo Ayala",
        "proposed_term": "TDAH - trastorno de hiperactividad con déficit de atención",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 2,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "DX4-PDT-ENBJ",
        "proposed_term": "fotocoagulación laser de ambos ojos",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 3,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "PAG-926-GRUA",
        "proposed_term": "profesor en educación física",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 4,
        "origin": "Ticket",
        "recurrence": 2,
        "requester": "LTM-7PA-LG32, GM6-1ML-5116",
        "proposed_term": "otomicroscopía",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 5,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "extracción de cuerpo extraño de oído",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 6,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "extracción de cerumen",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 7,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "colocación de diabolos",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 8,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "reposición otoconial",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 9,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "rinoscopía anterior",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 10,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "rinoscopía posterior",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 11,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "rinofibrolaringoscopía",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 12,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "extracción de cuerpo extraño de orofaringe",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 13,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "hisopado faríngeo",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 14,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "colocación de sonda nasoenterica",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 15,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "drenajes faringeos",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 16,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "FEES (Evaluación endoscopica de la deglución)",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 17,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "cura plana",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 18,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "punción aspiración con aguja fina",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 19,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "extracción de sangre",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 20,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "LTM-7PA-LG32",
        "proposed_term": "videodocumentación",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 22,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "GM6-1ML-5116",
        "proposed_term": "compatibilidad mayor",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 23,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "GM6-1ML-5116",
        "proposed_term": "compatibilidad menor",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 24,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "GM6-1ML-5116",
        "proposed_term": "interconsulta médica",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 25,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "GM6-1ML-5116",
        "proposed_term": "ecografia vesical",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 26,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "GM6-1ML-5116",
        "proposed_term": "ecografia reno vesical",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 27,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "GM6-1ML-5116",
        "proposed_term": "ecografia vesicoprostatica",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 28,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "T7U-X78-4E92",
        "proposed_term": "puericultora",
        "change_type": "concepto",
        "priority": "alta",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 29,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "NHD-TR4-X6UR",
        "proposed_term": "seguimiento de sífilis",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 30,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "NHD-TR4-X6UR",
        "proposed_term": "hijo de madre con sífilis",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 31,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "Z4R-H17-VUYQ",
        "proposed_term": "resonancia nuclear magnética de encéfalo con contraste",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 32,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "Z4R-H17-VUYQ",
        "proposed_term": "resonancia nuclear magnética de encéfalo sin contraste",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 33,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "Z8A-BM2-SS1Z",
        "proposed_term": "especialista en cirugía bariátrica",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 34,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "JJW-DEE-7TXM",
        "proposed_term": "videonistagmografia",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 35,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "G4H-G4D-EN3A",
        "proposed_term": "unidad coronaria",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 36,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "2YW-D8P-JVXV",
        "proposed_term": "cinecoronariografía",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 37,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "2B2-2U9-XSED",
        "proposed_term": "Cinecoronariografía eventual angioplastía con stent",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 38,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "2YW-D8P-JVXV",
        "proposed_term": "Cinecoronariografia con eventual colocación de stent",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 39,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "E2Q-VJH-PUWE",
        "proposed_term": "vestigio embrionario de hendidura branquial",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 40,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "A7A-B2V-6QXH",
        "proposed_term": "ROP - retinopatía del prematuro",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 41,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "9UB-N43-HP3S",
        "proposed_term": "RADIORENOGRAMA",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 42,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "9UB-N43-HP3S",
        "proposed_term": "CENTELLOGRAMA RENAL",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 43,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "9UB-N43-HP3S",
        "proposed_term": "CENTELLOGRAMA TIROIDEO",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 44,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "9UB-N43-HP3S",
        "proposed_term": "CENTELLOGRAMA PULMONAR",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 45,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "TLY-LE6-LPZX",
        "proposed_term": "SPECT - tomografía computarizada por emisión de fotón simple",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 46,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "QWE-4G7-ER6H",
        "proposed_term": "TAC DE CEREBRO CON CONTRASTE",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 47,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "QWE-4G7-ER6H",
        "proposed_term": "RMN- resonancia magnética de cerebro con contraste",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 48,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "QWE-4G7-ER6H",
        "proposed_term": "RM de columna vertebral lumbosacra",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 49,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "L7M-6QA-LAG1",
        "proposed_term": "trabajo de parto pretérmino",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 50,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "L7M-6QA-LAG1",
        "proposed_term": "trabajo de parto a término",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 51,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "Y6Z-BTA-1E9J",
        "proposed_term": "scan fetal",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 52,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "Y6Z-BTA-1E9J",
        "proposed_term": "ecografía transnucal",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 53,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "Y6Z-BTA-1E9J",
        "proposed_term": "tomografía de peñascos",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 54,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "Y6Z-BTA-1E9J",
        "proposed_term": "TC de cerebro con contraste",
        "change_type": "sinónimo",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 55,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "Y6Z-BTA-1E9J",
        "proposed_term": "TOMOGRAFÍA MACIZO CRANEO FACIAL",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 56,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "2BR-3S1-9GS1",
        "proposed_term": "PUNCION DE GLANDULA TIROIDEA POR ECOGRAFIA",
        "change_type": "a definir",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 57,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "RL2-64M-N2UE",
        "proposed_term": "ecodoppler venoso y arterial de miembro inferior",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 58,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "3Z2-1WS-NPN1",
        "proposed_term": "test rápido VIH",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
    {
        "id": 59,
        "origin": "Ticket",
        "recurrence": 1,
        "requester": "3Z2-1WS-NPN1",
        "proposed_term": "test rápido sífilis",
        "change_type": "concepto",
        "priority": "baja",
        "sent_date": _parse_cnt_date("27/2/2026"),
        "target_edition": "Mayo 2026",
        "status": "enviada",
    },
]


@router.get("/cnt-requests", response_model=List[CntRequest])
def list_cnt_requests(
    seed: bool = Query(True, description="Seed sample data when empty"),
    db: Session = Depends(get_db)
):
    repo = CntRequestRepository(db)
    if seed:
        repo.ensure_seeded(_CNT_REQUEST_SEED)
    return repo.get_all()


@router.get("/cnt-requests/{request_id}", response_model=CntRequest)
def get_cnt_request(request_id: int, db: Session = Depends(get_db)):
    repo = CntRequestRepository(db)
    cnt_request = repo.get_by_id(request_id)
    if not cnt_request:
        raise HTTPException(status_code=404, detail="CNT request not found")
    return cnt_request


@router.post("/cnt-requests", response_model=CntRequest)
def create_cnt_request(data: CntRequestCreate, db: Session = Depends(get_db)):
    repo = CntRequestRepository(db)
    return repo.create(data.model_dump())


@router.patch("/cnt-requests/{request_id}", response_model=CntRequest)
def update_cnt_request(request_id: int, data: CntRequestUpdate, db: Session = Depends(get_db)):
    repo = CntRequestRepository(db)
    payload = data.model_dump(exclude_unset=True)
    if not payload:
        raise HTTPException(status_code=400, detail="No fields to update")
    updated = repo.update(request_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="CNT request not found")
    return updated


@router.delete("/cnt-requests/{request_id}")
def delete_cnt_request(request_id: int, db: Session = Depends(get_db)):
    repo = CntRequestRepository(db)
    if repo.delete(request_id):
        return {"status": "deleted"}
    raise HTTPException(status_code=404, detail="CNT request not found")


# ============ Master Tables Routes ============

@router.get("/master-tables")
def list_master_table_types(db: Session = Depends(get_db)):
    """List all available master table types"""
    from sqlalchemy import text
    result = db.execute(text("SELECT DISTINCT table_type FROM master_tables ORDER BY table_type"))
    return [{"type": row[0]} for row in result.fetchall()]

@router.get("/master-tables/{table_type}")
def get_master_table(table_type: str, db: Session = Depends(get_db)):
    repo = MasterTableRepository(db)
    items = repo.get_all(table_type)
    return [{"code": item.code, "description": item.description} for item in items]


@router.post("/master-tables/{table_type}/bulk")
def bulk_create_master_table(table_type: str, data: MasterTableBulkCreate, db: Session = Depends(get_db)):
    repo = MasterTableRepository(db)
    count = repo.bulk_create(table_type, data.items)
    return {"status": "created", "count": count}


@router.post("/master-tables/{table_type}/upload")
async def upload_master_table(
    table_type: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Upload master table data from TSV/Excel file"""
    content = await file.read()
    
    try:
        if file.filename.endswith('.xlsx') or file.filename.endswith('.xls'):
            df = pd.read_excel(io.BytesIO(content))
        elif file.filename.endswith('.tsv') or file.filename.endswith('.txt'):
            df = pd.read_csv(io.BytesIO(content), sep='\t')
        else:
            df = pd.read_csv(io.BytesIO(content))
        
        items = []
        for _, row in df.iterrows():
            items.append({
                "code": str(row.iloc[0]).strip(),
                "description": str(row.iloc[1]).strip() if len(row) > 1 else ""
            })
        
        repo = MasterTableRepository(db)
        count = repo.bulk_create(table_type, items)
        
        return {"success": True, "message": f"Loaded {count} items"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/master-tables/{table_type}")
def delete_master_table(table_type: str, db: Session = Depends(get_db)):
    repo = MasterTableRepository(db)
    count = repo.delete_all(table_type)
    return {"status": "deleted", "count": count}
