from typing import Dict, Any
from app.domain.entities import LabResult, AnalyteResult, Practice
from app.infrastructure.repositories import PracticeRepository


class GenerateLabResultUseCase:
    
    def __init__(self, repository: PracticeRepository):
        self.repository = repository
    
    def execute(self, practice_id: str, analyte_values: Dict[str, Any]) -> LabResult:
        practice = self.repository.get_by_id(practice_id)
        
        if not practice:
            raise ValueError(f"Practice with id {practice_id} not found")
        
        results = []
        for analyte in practice.analytes:
            value = analyte_values.get(analyte.loinc)
            
            if value is not None:
                results.append(AnalyteResult(
                    loinc=analyte.loinc,
                    analyte=analyte.name,
                    value=str(value),
                    unit=analyte.unit
                ))
        
        return LabResult(
            request_id=practice.id,
            practice=practice.practice_name,
            results=results
        )
