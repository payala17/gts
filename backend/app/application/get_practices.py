from typing import List, Optional
from app.domain.entities import Practice
from app.infrastructure.repositories import PracticeRepository


class GetPracticesUseCase:
    
    def __init__(self, repository: PracticeRepository):
        self.repository = repository
    
    def execute(self, search_query: Optional[str] = None) -> List[Practice]:
        if search_query:
            return self.repository.search_by_name(search_query)
        return self.repository.get_all()


class GetPracticeByIdUseCase:
    
    def __init__(self, repository: PracticeRepository):
        self.repository = repository
    
    def execute(self, practice_id: str) -> Optional[Practice]:
        return self.repository.get_by_id(practice_id)
