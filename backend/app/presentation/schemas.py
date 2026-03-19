from typing import Dict, Any
from pydantic import BaseModel


class GenerateResultRequest(BaseModel):
    practice_id: str
    analyte_values: Dict[str, Any]
    
    class Config:
        json_schema_extra = {
            "example": {
                "practice_id": "26604007",
                "analyte_values": {
                    "718-7": 14,
                    "4544-03-01": 42
                }
            }
        }
