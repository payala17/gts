from sqlalchemy import Column, String, Text, DateTime, Date, ForeignKey, Integer, JSON, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum
from app.infrastructure.database import Base


class ResourceStatus(str, enum.Enum):
    DRAFT = "draft"
    ACTIVE = "active"
    RETIRED = "retired"


class CodeSystem(Base):
    __tablename__ = "code_systems"

    id = Column(String(100), primary_key=True)
    url = Column(String(500), nullable=False, unique=True)
    version = Column(String(50))
    name = Column(String(255))
    title = Column(String(500))
    status = Column(String(20), default="draft")
    description = Column(Text)
    content = Column(JSON)  # Store full FHIR CodeSystem as JSON
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    concepts = relationship("CodeSystemConcept", back_populates="code_system", cascade="all, delete-orphan")


class CodeSystemConcept(Base):
    __tablename__ = "code_system_concepts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    code_system_id = Column(String(100), ForeignKey("code_systems.id", ondelete="CASCADE"), nullable=False)
    code = Column(String(100), nullable=False)
    display = Column(String(500))
    definition = Column(Text)
    parent_code = Column(String(100))  # For hierarchical code systems

    code_system = relationship("CodeSystem", back_populates="concepts")


class ValueSet(Base):
    __tablename__ = "value_sets"

    id = Column(String(100), primary_key=True)
    url = Column(String(500), nullable=False, unique=True)
    version = Column(String(50))
    name = Column(String(255))
    title = Column(String(500))
    status = Column(String(20), default="draft")
    description = Column(Text)
    content = Column(JSON)  # Store full FHIR ValueSet as JSON
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    concepts = relationship("ValueSetConcept", back_populates="value_set", cascade="all, delete-orphan")


class ValueSetConcept(Base):
    __tablename__ = "value_set_concepts"

    id = Column(Integer, primary_key=True, autoincrement=True)
    value_set_id = Column(String(100), ForeignKey("value_sets.id", ondelete="CASCADE"), nullable=False)
    system = Column(String(500), nullable=False)  # CodeSystem URL
    code = Column(String(100), nullable=False)
    display = Column(String(500))
    properties = Column(JSON)  # Additional properties like id_hosp, id_serv_esp, etc.

    value_set = relationship("ValueSet", back_populates="concepts")


class ConceptMap(Base):
    __tablename__ = "concept_maps"

    id = Column(String(100), primary_key=True)
    url = Column(String(500), nullable=False, unique=True)
    version = Column(String(50))
    name = Column(String(255))
    title = Column(String(500))
    status = Column(String(20), default="draft")
    description = Column(Text)
    source_value_set_id = Column(String(100), ForeignKey("value_sets.id"))
    target_system = Column(String(500))  # Target system URL (e.g., SNOMED CT)
    content = Column(JSON)  # Store full FHIR ConceptMap as JSON
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    source_value_set = relationship("ValueSet")
    mappings = relationship("ConceptMapMapping", back_populates="concept_map", cascade="all, delete-orphan")


class ConceptMapMapping(Base):
    __tablename__ = "concept_map_mappings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    concept_map_id = Column(String(100), ForeignKey("concept_maps.id", ondelete="CASCADE"), nullable=False)
    source_system = Column(String(500), nullable=False)
    source_code = Column(String(100), nullable=False)
    source_display = Column(String(500))
    target_code = Column(String(100))
    target_display = Column(String(500))
    equivalence = Column(String(50), default="equivalent")  # equivalent, equal, wider, narrower, inexact, unmatched, disjoint

    concept_map = relationship("ConceptMap", back_populates="mappings")


class MasterTable(Base):
    """Tabla para datos crudos de hospitales, servicios, etc."""
    __tablename__ = "master_tables"

    id = Column(Integer, primary_key=True, autoincrement=True)
    table_type = Column(String(50), nullable=False)  # 'hospitales', 'servicios', etc.
    code = Column(String(100), nullable=False)
    description = Column(String(500))
    extra_data = Column(JSON)  # Para datos adicionales
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class CntRequest(Base):
    __tablename__ = "cnt_requests"

    id = Column(Integer, primary_key=True, autoincrement=True)
    origin = Column(String(50), nullable=False)
    recurrence = Column(Integer, nullable=False, default=1)
    requester = Column(String(255), nullable=False)
    proposed_term = Column(Text, nullable=False)
    change_type = Column(String(50), nullable=False)
    priority = Column(String(20), nullable=False)
    sent_date = Column(Date, nullable=False)
    target_edition = Column(String(100), nullable=False)
    status = Column(String(50), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
