from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from datetime import datetime, date


# CodeSystem Schemas
class CodeSystemConceptBase(BaseModel):
    code: str
    display: Optional[str] = None
    definition: Optional[str] = None
    parent_code: Optional[str] = None


class CodeSystemConceptCreate(CodeSystemConceptBase):
    pass


class CodeSystemConcept(CodeSystemConceptBase):
    id: int
    code_system_id: str

    class Config:
        from_attributes = True


class CodeSystemBase(BaseModel):
    id: str
    url: str
    version: Optional[str] = None
    name: Optional[str] = None
    title: Optional[str] = None
    status: str = "draft"
    description: Optional[str] = None


class CodeSystemCreate(CodeSystemBase):
    concepts: Optional[List[CodeSystemConceptCreate]] = []


class CodeSystem(CodeSystemBase):
    content: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class CodeSystemList(BaseModel):
    id: str
    url: str
    title: Optional[str] = None
    status: str
    concept_count: int = 0

    class Config:
        from_attributes = True


# ValueSet Schemas
class ValueSetConceptBase(BaseModel):
    system: str
    code: str
    display: Optional[str] = None


class ValueSetConceptCreate(ValueSetConceptBase):
    pass


class ValueSetConcept(ValueSetConceptBase):
    id: int
    value_set_id: str

    class Config:
        from_attributes = True


class ValueSetBase(BaseModel):
    id: str
    url: str
    version: Optional[str] = None
    name: Optional[str] = None
    title: Optional[str] = None
    status: str = "draft"
    description: Optional[str] = None


class ValueSetCreate(BaseModel):
    id: str
    url: Optional[str] = None
    title: Optional[str] = None
    codesystem_url: str
    concepts: List[Dict[str, str]]  # [{"code": "xxx", "display": "yyy"}]


class ValueSetFromHierarchy(BaseModel):
    id: str
    title: str
    codesystem_id: str
    parent_codes: List[str]


class ValueSet(ValueSetBase):
    compose: Optional[Dict[str, Any]] = None
    content: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ValueSetList(BaseModel):
    id: str
    url: str
    title: Optional[str] = None
    status: str
    concept_count: int = 0

    class Config:
        from_attributes = True


# ConceptMap Schemas
class ConceptMapMappingBase(BaseModel):
    source_system: str
    source_code: str
    source_display: Optional[str] = None
    target_code: Optional[str] = None
    target_display: Optional[str] = None
    equivalence: str = "equivalent"


class ConceptMapMappingCreate(ConceptMapMappingBase):
    pass


class ConceptMapMapping(ConceptMapMappingBase):
    id: int
    concept_map_id: str

    class Config:
        from_attributes = True


class ConceptMapBase(BaseModel):
    id: str
    url: str
    version: Optional[str] = None
    name: Optional[str] = None
    title: Optional[str] = None
    status: str = "draft"
    description: Optional[str] = None
    target_system: Optional[str] = None


class ConceptMapCreate(ConceptMapBase):
    mappings: Optional[List[ConceptMapMappingCreate]] = []


class ConceptMapFromValueSet(BaseModel):
    id: str
    title: str
    valueset_id: str
    target_system_url: str = "http://snomed.info/sct"


class ConceptMap(ConceptMapBase):
    source_value_set_id: Optional[str] = None
    group: Optional[List[Dict[str, Any]]] = None
    content: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class ConceptMapList(BaseModel):
    id: str
    url: str
    title: Optional[str] = None
    status: str
    mapping_count: int = 0
    mapped_count: int = 0

    class Config:
        from_attributes = True


# MasterTable Schemas
class MasterTableBase(BaseModel):
    table_type: str
    code: str
    description: Optional[str] = None
    extra_data: Optional[Dict[str, Any]] = None


class MasterTableCreate(MasterTableBase):
    pass


class MasterTable(MasterTableBase):
    id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class MasterTableBulkCreate(BaseModel):
    table_type: str
    items: List[Dict[str, str]]  # [{"code": "xxx", "description": "yyy"}]


# CNT Requests Schemas
class CntRequestBase(BaseModel):
    origin: str
    recurrence: int
    requester: str
    proposed_term: str
    change_type: str
    priority: str
    sent_date: date
    target_edition: str
    status: str


class CntRequestCreate(CntRequestBase):
    pass


class CntRequestUpdate(BaseModel):
    origin: Optional[str] = None
    recurrence: Optional[int] = None
    requester: Optional[str] = None
    proposed_term: Optional[str] = None
    change_type: Optional[str] = None
    priority: Optional[str] = None
    sent_date: Optional[date] = None
    target_edition: Optional[str] = None
    status: Optional[str] = None


class CntRequest(CntRequestBase):
    id: int
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True
