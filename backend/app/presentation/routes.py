from fastapi import APIRouter, HTTPException, Query, Depends
from typing import List, Optional

from app.domain.entities import Practice, LabResult
from app.presentation.schemas import GenerateResultRequest
from app.application.get_practices import GetPracticesUseCase, GetPracticeByIdUseCase
from app.application.generate_result import GenerateLabResultUseCase
from app.infrastructure.repositories import PracticeRepository

router = APIRouter(prefix="/api", tags=["Laboratory"])

_repository: Optional[PracticeRepository] = None


def get_repository() -> PracticeRepository:
    if _repository is None:
        raise RuntimeError("Repository not initialized")
    return _repository


def init_repository(repo: PracticeRepository):
    global _repository
    _repository = repo


@router.get("/practices", response_model=List[Practice])
async def get_practices(
    search: Optional[str] = Query(None, description="Search query for practice name"),
    repository: PracticeRepository = Depends(get_repository)
):
    try:
        use_case = GetPracticesUseCase(repository)
        practices = use_case.execute(search_query=search)
        return practices
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/practices/{practice_id}", response_model=Practice)
async def get_practice_by_id(
    practice_id: str,
    repository: PracticeRepository = Depends(get_repository)
):
    try:
        use_case = GetPracticeByIdUseCase(repository)
        practice = use_case.execute(practice_id)
        
        if not practice:
            raise HTTPException(status_code=404, detail=f"Practice with id {practice_id} not found")
        
        return practice
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/results", response_model=LabResult)
async def generate_result(
    request: GenerateResultRequest,
    repository: PracticeRepository = Depends(get_repository)
):
    try:
        use_case = GenerateLabResultUseCase(repository)
        result = use_case.execute(
            practice_id=request.practice_id,
            analyte_values=request.analyte_values
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
