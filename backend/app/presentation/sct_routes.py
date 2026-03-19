from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, BackgroundTasks
from sqlalchemy.orm import Session
from typing import Optional
import tempfile
import os
import re

from app.infrastructure.database import get_db
from app.infrastructure.sct_repository import (
    extract_sct_edition, create_sct_tables, load_sct_data,
    get_sct_editions, get_sct_concepts, get_sct_concept_detail,
    get_available_refsets, ensure_sct_repo, extract_date_from_filename
)
from app.infrastructure.sct_views import create_concept_view, drop_concept_view

router = APIRouter(prefix="/api/v1/sct", tags=["snomed-ct"])


# Store upload progress
upload_progress = {}


@router.get("/editions")
def list_sct_editions(db: Session = Depends(get_db)):
    """List all loaded SCT editions"""
    try:
        editions = get_sct_editions(db)
        return editions
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/editions/upload")
async def upload_sct_edition(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Upload a SNOMED CT edition ZIP file.
    Extracts Snapshot and Resources, creates tables, and loads data.
    """
    if not file.filename.endswith('.zip'):
        raise HTTPException(status_code=400, detail="File must be a .zip file")
    
    # Extract date from filename
    edition_date = extract_date_from_filename(file.filename)
    if not edition_date:
        raise HTTPException(
            status_code=400, 
            detail="Could not extract date from filename. Expected format with YYYYMMDD."
        )
    
    # Check if edition already exists
    from sqlalchemy import text
    result = db.execute(text(f"""
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'concept{edition_date}'
    """))
    
    if result.fetchone():
        raise HTTPException(
            status_code=409, 
            detail=f"Edition {edition_date} already exists. Delete it first if you want to reload it."
        )
    
    # Save uploaded file temporarily
    temp_dir = tempfile.mkdtemp()
    temp_zip = os.path.join(temp_dir, file.filename)
    
    try:
        with open(temp_zip, 'wb') as f:
            content = await file.read()
            f.write(content)
        
        # Initialize progress
        upload_progress[edition_date] = {
            "status": "extracting",
            "message": "Extrayendo archivos...",
            "progress": 10
        }
        
        # Extract files
        extracted_files = extract_sct_edition(temp_zip, edition_date)
        
        if not extracted_files:
            raise HTTPException(
                status_code=400,
                detail="No valid SCT files found in ZIP"
            )
        
        upload_progress[edition_date] = {
            "status": "creating_tables",
            "message": "Creando tablas...",
            "progress": 30
        }
        
        # Create tables
        create_sct_tables(db, edition_date)
        
        upload_progress[edition_date] = {
            "status": "loading_data",
            "message": "Cargando datos...",
            "progress": 50
        }
        
        # Load data
        result = load_sct_data(db, edition_date, extracted_files)
        
        upload_progress[edition_date] = {
            "status": "creating_view",
            "message": "Creando vista materializada...",
            "progress": 90
        }
        
        # Create materialized view for faster queries
        view_created = create_concept_view(db, edition_date)
        
        upload_progress[edition_date] = {
            "status": "completed",
            "message": "Carga completada",
            "progress": 100
        }
        
        return {
            "success": True,
            "edition_date": edition_date,
            "files_extracted": len(extracted_files),
            "tables_loaded": result["loaded"],
            "view_created": view_created,
            "errors": result["errors"]
        }
        
    except Exception as e:
        upload_progress[edition_date] = {
            "status": "error",
            "message": str(e),
            "progress": 0
        }
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Cleanup temp file
        if os.path.exists(temp_zip):
            os.remove(temp_zip)
        if os.path.exists(temp_dir):
            os.rmdir(temp_dir)


@router.get("/editions/{edition_date}/progress")
def get_upload_progress(edition_date: str):
    """Get progress of an ongoing upload"""
    if edition_date in upload_progress:
        return upload_progress[edition_date]
    return {"status": "unknown", "message": "No upload in progress", "progress": 0}


@router.delete("/editions/{edition_date}")
def delete_sct_edition(edition_date: str, db: Session = Depends(get_db)):
    """Delete an SCT edition and its tables"""
    from sqlalchemy import text
    
    # Drop materialized view first
    drop_concept_view(db, edition_date)
    
    tables = [
        f"concept{edition_date}",
        f"description{edition_date}",
        f"relationship{edition_date}",
        f"refsetlang{edition_date}",
        f"refsetsimple{edition_date}",
        f"refsetcie10{edition_date}",
        f"refsetatributevalue{edition_date}",
        f"refsetassociation{edition_date}",
    ]
    
    dropped = []
    for table in tables:
        try:
            db.execute(text(f"DROP TABLE IF EXISTS {table} CASCADE"))
            dropped.append(table)
        except Exception as e:
            pass
    
    db.commit()
    
    return {"status": "deleted", "tables_dropped": dropped}


@router.get("/editions/{edition_date}/concepts")
def list_sct_concepts(
    edition_date: str,
    search: Optional[str] = Query(default=None),
    hierarchy: Optional[str] = Query(default=None),
    limit: int = Query(default=100, le=500),
    offset: int = Query(default=0),
    db: Session = Depends(get_db)
):
    """
    List concepts from an SCT edition.
    Supports search by term and hierarchical filtering by FSN.
    """
    try:
        concepts = get_sct_concepts(db, edition_date, search, hierarchy, limit, offset)
        return {
            "edition_date": edition_date,
            "count": len(concepts),
            "concepts": concepts
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/editions/{edition_date}/concepts/{concept_id}")
def get_concept_detail(
    edition_date: str,
    concept_id: str,
    db: Session = Depends(get_db)
):
    """Get detailed information for a specific concept"""
    try:
        concept = get_sct_concept_detail(db, edition_date, concept_id)
        if not concept:
            raise HTTPException(status_code=404, detail="Concept not found")
        return concept
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/editions/{edition_date}/refsets")
def list_refsets(
    edition_date: str,
    db: Session = Depends(get_db)
):
    """List available refsets for an edition"""
    try:
        refsets = get_available_refsets(db, edition_date)
        return refsets
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
