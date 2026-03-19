from typing import List, Optional
from pydantic import BaseModel, Field


class Analyte(BaseModel):
    loinc: str = Field(..., description="Código LOINC del analito")
    name: str = Field(..., description="Nombre del analito")
    data_type: str = Field(..., description="Tipo de dato (Numerico, Texto, etc.)")
    unit: Optional[str] = Field(None, description="Unidad de medición")

    class Config:
        json_schema_extra = {
            "example": {
                "loinc": "718-7",
                "name": "Dosaje de hemoglobina",
                "data_type": "Numerico",
                "unit": "g/dL"
            }
        }


class Practice(BaseModel):
    id: str = Field(..., description="Código SNOMED de la práctica")
    practice_name: str = Field(..., description="Nombre de la práctica")
    analytes: List[Analyte] = Field(default_factory=list, description="Lista de analitos")

    class Config:
        json_schema_extra = {
            "example": {
                "id": "26604007",
                "practice_name": "Hemograma completo",
                "analytes": [
                    {
                        "loinc": "718-7",
                        "name": "Dosaje de hemoglobina",
                        "data_type": "Numerico",
                        "unit": "g/dL"
                    }
                ]
            }
        }


class AnalyteResult(BaseModel):
    loinc: str
    analyte: str
    value: Optional[str] = None
    unit: Optional[str] = None

    class Config:
        json_schema_extra = {
            "example": {
                "loinc": "718-7",
                "analyte": "Dosaje de hemoglobina",
                "value": "14",
                "unit": "g/dL"
            }
        }


class LabResult(BaseModel):
    request_id: str = Field(..., description="Código SNOMED de la práctica")
    practice: str = Field(..., description="Nombre de la práctica")
    results: List[AnalyteResult] = Field(..., description="Resultados de los analitos")

    class Config:
        json_schema_extra = {
            "example": {
                "request_id": "26604007",
                "practice": "Hemograma completo",
                "results": [
                    {
                        "loinc": "718-7",
                        "analyte": "Dosaje de hemoglobina",
                        "value": "14",
                        "unit": "g/dL"
                    }
                ]
            }
        }
