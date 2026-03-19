import pandas as pd
from typing import List
from pathlib import Path
import logging

from app.domain.entities import Practice, Analyte
from app.domain.value_objects import RowType

logger = logging.getLogger(__name__)


class ExcelParser:
    
    CATEGORIES = [
        "HEMATOLOGÍA", "HEMOSTASIA", "QUÍMICA", "QUÍMICA URINARIA",
        "ORINA", "ENDOCRINOLOGÍA", "MARCADORES TUMORALES", 
        "BACTERIOLOGIA", "CITOGENETICA", "HEMOTERAPIA",
        "QUÍMICA URINARIA (PROPUESTA PBA)"
    ]
    
    def __init__(self, excel_path: str):
        self.excel_path = Path(excel_path)
        if not self.excel_path.exists():
            raise FileNotFoundError(f"Excel file not found: {excel_path}")
    
    def parse(self) -> List[Practice]:
        try:
            df = pd.read_excel(self.excel_path, header=0)
            logger.info(f"Excel loaded successfully. Shape: {df.shape}")
            
            practices = self._extract_practices(df)
            logger.info(f"Extracted {len(practices)} practices")
            
            return practices
            
        except Exception as e:
            logger.error(f"Error parsing Excel: {str(e)}")
            raise
    
    def _extract_practices(self, df: pd.DataFrame) -> List[Practice]:
        practices = []
        current_practice = None
        current_analytes = []
        
        for _, row in df.iterrows():
            row_type = row.get('Solicitud o Respuesta')
            
            if pd.isna(row_type) or row_type in self.CATEGORIES:
                continue
            
            if row_type == RowType.SOLICITUD.value:
                if current_practice is not None and current_analytes:
                    practices.append(Practice(
                        id=current_practice['id'],
                        practice_name=current_practice['name'],
                        analytes=current_analytes
                    ))
                
                codigo_snomed = str(row.get('Codigo Snomed', '')).strip()
                descripcion = str(row.get('Descripcion Practica', '')).strip()
                
                if codigo_snomed and codigo_snomed != 'nan' and descripcion and descripcion != 'nan':
                    current_practice = {
                        'id': codigo_snomed,
                        'name': descripcion
                    }
                    current_analytes = []
            
            elif row_type == RowType.RESPUESTA.value and current_practice is not None:
                loinc = str(row.get('Loinc', '')).strip()
                descripcion = str(row.get('Descripcion', '')).strip()
                tipo_dato = str(row.get('Tipo de dato', '')).strip()
                unidad = row.get('Unidad medicion')
                
                if loinc and loinc != 'nan' and descripcion and descripcion != 'nan':
                    loinc_clean = self._clean_loinc(loinc)
                    
                    unidad_clean = None
                    if pd.notna(unidad) and str(unidad).strip():
                        unidad_clean = str(unidad).strip()
                    
                    analyte = Analyte(
                        loinc=loinc_clean,
                        name=descripcion,
                        data_type=tipo_dato if tipo_dato and tipo_dato != 'nan' else 'Texto',
                        unit=unidad_clean
                    )
                    current_analytes.append(analyte)
        
        if current_practice is not None and current_analytes:
            practices.append(Practice(
                id=current_practice['id'],
                practice_name=current_practice['name'],
                analytes=current_analytes
            ))
        
        return practices
    
    def _clean_loinc(self, loinc: str) -> str:
        if ' 00:00:00' in loinc:
            loinc = loinc.replace(' 00:00:00', '')
        return loinc.strip()
