from typing import List, Optional, Dict
from app.domain.entities import Practice
from app.infrastructure.excel_parser import ExcelParser
import logging

logger = logging.getLogger(__name__)


class PracticeRepository:
    
    def __init__(self):
        self._practices: Dict[str, Practice] = {}
        self._loaded = False
    
    def load_from_excel(self, excel_path: str) -> None:
        try:
            parser = ExcelParser(excel_path)
            practices = parser.parse()
            
            self._practices = {practice.id: practice for practice in practices}
            self._loaded = True
            
            logger.info(f"Loaded {len(self._practices)} practices into repository")
            
        except Exception as e:
            logger.error(f"Error loading practices from Excel: {str(e)}")
            raise
    
    def get_all(self) -> List[Practice]:
        if not self._loaded:
            raise RuntimeError("Repository not loaded. Call load_from_excel first.")
        return list(self._practices.values())
    
    def get_by_id(self, practice_id: str) -> Optional[Practice]:
        if not self._loaded:
            raise RuntimeError("Repository not loaded. Call load_from_excel first.")
        return self._practices.get(practice_id)
    
    def search_by_name(self, query: str) -> List[Practice]:
        if not self._loaded:
            raise RuntimeError("Repository not loaded. Call load_from_excel first.")
        
        query_lower = query.lower()
        results = [
            practice for practice in self._practices.values()
            if query_lower in practice.practice_name.lower()
        ]
        return results
