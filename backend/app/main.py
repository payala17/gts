from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
import logging

from app.presentation.routes import router, init_repository
from app.presentation.terminology_routes import router as terminology_router
from app.presentation.sct_routes import router as sct_router
from app.infrastructure.repositories import PracticeRepository
from app.infrastructure.database import init_db
from app.infrastructure.sct_repository import ensure_sct_repo

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)

logger = logging.getLogger(__name__)

app = FastAPI(
    title="Laboratory Results API",
    description="API para carga de resultados de laboratorio y terminología FHIR",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
app.include_router(terminology_router)
app.include_router(sct_router)


@app.on_event("startup")
async def startup_event():
    logger.info("Starting up application...")
    
    # Initialize database tables
    try:
        init_db()
        logger.info("Database initialized successfully")
    except Exception as e:
        logger.warning(f"Database initialization warning: {e}")
    
    # Ensure SCT repository directory exists
    try:
        sct_path = ensure_sct_repo()
        logger.info(f"SCT repository at: {sct_path}")
    except Exception as e:
        logger.warning(f"SCT repository warning: {e}")
    
    excel_path = Path(__file__).parent.parent / "data" / "PBA-Laboratorios201125-dev.xlsx"
    
    if excel_path.exists():
        repository = PracticeRepository()
        repository.load_from_excel(str(excel_path))
        init_repository(repository)
        logger.info("Practice repository loaded")
    else:
        logger.warning(f"Excel file not found at {excel_path}, skipping practice loading")
    
    logger.info("Application startup complete")


@app.get("/")
async def root():
    return {
        "message": "Laboratory Results API",
        "docs": "/docs",
        "version": "1.0.0"
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}
