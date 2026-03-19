from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import func, text
from app.infrastructure.models import (
    CodeSystem, CodeSystemConcept,
    ValueSet, ValueSetConcept,
    ConceptMap, ConceptMapMapping,
    MasterTable,
    CntRequest
)
import logging

logger = logging.getLogger(__name__)


class CodeSystemRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self) -> List[CodeSystem]:
        return self.db.query(CodeSystem).all()

    def get_by_id(self, cs_id: str) -> Optional[CodeSystem]:
        return self.db.query(CodeSystem).filter(CodeSystem.id == cs_id).first()

    def get_by_url(self, url: str) -> Optional[CodeSystem]:
        return self.db.query(CodeSystem).filter(CodeSystem.url == url).first()

    def create(self, cs_id: str, data: Dict[str, Any]) -> CodeSystem:
        cs = CodeSystem(
            id=cs_id,
            url=data.get("url", f"http://example.org/CodeSystem/{cs_id}"),
            version=data.get("version"),
            name=data.get("name"),
            title=data.get("title"),
            status=data.get("status", "draft"),
            description=data.get("description"),
            content=data
        )
        self.db.add(cs)
        
        # Add concepts
        for concept_data in data.get("concepts", []):
            concept = CodeSystemConcept(
                code_system_id=cs_id,
                code=concept_data.get("code"),
                display=concept_data.get("display"),
                definition=concept_data.get("definition"),
                parent_code=concept_data.get("parent_code")
            )
            self.db.add(concept)
        
        self.db.commit()
        self.db.refresh(cs)
        return cs

    def delete(self, cs_id: str) -> bool:
        cs = self.get_by_id(cs_id)
        if cs:
            self.db.delete(cs)
            self.db.commit()
            return True
        return False

    def get_concepts(self, cs_id: str) -> List[CodeSystemConcept]:
        return self.db.query(CodeSystemConcept).filter(
            CodeSystemConcept.code_system_id == cs_id
        ).all()

    def get_concept_count(self, cs_id: str) -> int:
        return self.db.query(func.count(CodeSystemConcept.id)).filter(
            CodeSystemConcept.code_system_id == cs_id
        ).scalar()


class ValueSetRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self) -> List[ValueSet]:
        return self.db.query(ValueSet).all()

    def get_by_id(self, vs_id: str) -> Optional[ValueSet]:
        return self.db.query(ValueSet).filter(ValueSet.id == vs_id).first()

    def create(self, vs_id: str, data: Dict[str, Any]) -> ValueSet:
        url = data.get("url", f"http://example.org/ValueSet/{vs_id}")
        concepts = data.get("concepts", [])
        default_system = data.get("codesystem_url")
        
        # Group concepts by system for FHIR compose structure
        systems_map: Dict[str, list] = {}
        for c in concepts:
            system = c.get("system") or default_system or "http://example.org/CodeSystem/unknown"
            if system not in systems_map:
                systems_map[system] = []
            systems_map[system].append({"code": c.get("code"), "display": c.get("display")})
        
        # Build FHIR compose structure
        compose = {
            "include": [
                {"system": system, "concept": concepts_list}
                for system, concepts_list in systems_map.items()
            ]
        }
        
        vs = ValueSet(
            id=vs_id,
            url=url,
            version=data.get("version"),
            name=data.get("name"),
            title=data.get("title"),
            status=data.get("status", "draft"),
            description=data.get("description"),
            content={
                "resourceType": "ValueSet",
                "id": vs_id,
                "url": url,
                "title": data.get("title"),
                "status": data.get("status", "draft"),
                "compose": compose
            }
        )
        self.db.add(vs)
        self.db.flush()  # Flush to get the VS id before bulk insert
        
        # Bulk insert concepts for better performance
        if concepts:
            concept_objects = []
            for concept_data in concepts:
                system = concept_data.get("system") or default_system or "http://example.org/CodeSystem/unknown"
                properties = concept_data.get("properties")
                concept_objects.append(ValueSetConcept(
                    value_set_id=vs_id,
                    system=system,
                    code=concept_data.get("code"),
                    display=concept_data.get("display"),
                    properties=properties
                ))
            self.db.bulk_save_objects(concept_objects)
        
        self.db.commit()
        self.db.refresh(vs)
        return vs

    def create_from_hierarchy(self, vs_id: str, title: str, cs_id: str, parent_codes: List[str], db: Session) -> ValueSet:
        """Create ValueSet from CodeSystem hierarchy (all descendants of parent codes)"""
        cs_repo = CodeSystemRepository(db)
        cs = cs_repo.get_by_id(cs_id)
        if not cs:
            raise ValueError(f"CodeSystem {cs_id} not found")
        
        # Get all concepts and find descendants
        all_concepts = cs_repo.get_concepts(cs_id)
        
        # Build parent-child map
        children_map: Dict[str, List[CodeSystemConcept]] = {}
        for concept in all_concepts:
            if concept.parent_code:
                if concept.parent_code not in children_map:
                    children_map[concept.parent_code] = []
                children_map[concept.parent_code].append(concept)
        
        # Collect all descendants
        def get_descendants(code: str) -> List[CodeSystemConcept]:
            result = []
            if code in children_map:
                for child in children_map[code]:
                    result.append(child)
                    result.extend(get_descendants(child.code))
            return result
        
        selected_concepts = []
        for parent_code in parent_codes:
            # Find the parent concept
            parent = next((c for c in all_concepts if c.code == parent_code), None)
            if parent:
                selected_concepts.append(parent)
            selected_concepts.extend(get_descendants(parent_code))
        
        # Remove duplicates
        seen = set()
        unique_concepts = []
        for c in selected_concepts:
            if c.code not in seen:
                seen.add(c.code)
                unique_concepts.append({"code": c.code, "display": c.display})
        
        return self.create(vs_id, {
            "title": title,
            "codesystem_url": cs.url,
            "concepts": unique_concepts
        })

    def update(self, vs_id: str, data: Dict[str, Any]) -> Optional[ValueSet]:
        vs = self.get_by_id(vs_id)
        if not vs:
            return None
        
        # Update concepts
        self.db.query(ValueSetConcept).filter(
            ValueSetConcept.value_set_id == vs_id
        ).delete()
        
        compose = data.get("compose", {})
        for include in compose.get("include", []):
            system = include.get("system")
            for concept_data in include.get("concept", []):
                concept = ValueSetConcept(
                    value_set_id=vs_id,
                    system=system,
                    code=concept_data.get("code"),
                    display=concept_data.get("display")
                )
                self.db.add(concept)
        
        vs.content = data
        self.db.commit()
        self.db.refresh(vs)
        return vs

    def delete(self, vs_id: str) -> bool:
        vs = self.get_by_id(vs_id)
        if vs:
            self.db.delete(vs)
            self.db.commit()
            return True
        return False

    def get_concepts(self, vs_id: str) -> List[ValueSetConcept]:
        return self.db.query(ValueSetConcept).filter(
            ValueSetConcept.value_set_id == vs_id
        ).all()

    def update_concept(self, vs_id: str, old_code: str, new_code: str, new_display: str) -> bool:
        """Update a concept's code and display in a ValueSet"""
        concept = self.db.query(ValueSetConcept).filter(
            ValueSetConcept.value_set_id == vs_id,
            ValueSetConcept.code == old_code
        ).first()
        
        if not concept:
            return False
        
        concept.code = new_code
        concept.display = new_display
        self.db.commit()
        return True

    def get_concept_count(self, vs_id: str) -> int:
        return self.db.query(func.count(ValueSetConcept.id)).filter(
            ValueSetConcept.value_set_id == vs_id
        ).scalar()


class ConceptMapRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self) -> List[ConceptMap]:
        return self.db.query(ConceptMap).all()

    def get_by_id(self, cm_id: str) -> Optional[ConceptMap]:
        return self.db.query(ConceptMap).filter(ConceptMap.id == cm_id).first()

    def create(self, cm_id: str, data: Dict[str, Any]) -> ConceptMap:
        url = data.get("url", f"http://example.org/ConceptMap/{cm_id}")
        
        cm = ConceptMap(
            id=cm_id,
            url=url,
            version=data.get("version"),
            name=data.get("name"),
            title=data.get("title"),
            status=data.get("status", "draft"),
            description=data.get("description"),
            source_value_set_id=data.get("source_value_set_id"),
            target_system=data.get("target_system"),
            content=data
        )
        self.db.add(cm)
        
        # Add mappings
        for mapping_data in data.get("mappings", []):
            mapping = ConceptMapMapping(
                concept_map_id=cm_id,
                source_system=mapping_data.get("source_system"),
                source_code=mapping_data.get("source_code"),
                source_display=mapping_data.get("source_display"),
                target_code=mapping_data.get("target_code"),
                target_display=mapping_data.get("target_display"),
                equivalence=mapping_data.get("equivalence", "equivalent")
            )
            self.db.add(mapping)
        
        self.db.commit()
        self.db.refresh(cm)
        return cm

    def create_from_valueset(self, cm_id: str, title: str, vs_id: str, target_system: str, db: Session) -> ConceptMap:
        """Create ConceptMap from a ValueSet (creates unmapped entries for each concept)"""
        vs_repo = ValueSetRepository(db)
        vs = vs_repo.get_by_id(vs_id)
        if not vs:
            raise ValueError(f"ValueSet {vs_id} not found")
        
        concepts = vs_repo.get_concepts(vs_id)
        source_system = concepts[0].system if concepts else ""
        
        mappings = [
            {
                "source_system": source_system,
                "source_code": c.code,
                "source_display": c.display,
                "target_code": "",
                "target_display": "",
                "equivalence": "unmatched"
            }
            for c in concepts
        ]
        
        return self.create(cm_id, {
            "title": title,
            "source_value_set_id": vs_id,
            "target_system": target_system,
            "mappings": mappings
        })

    def update_mappings(self, cm_id: str, groups: List[Dict[str, Any]]) -> Optional[ConceptMap]:
        """Update ConceptMap with new group/mappings structure"""
        cm = self.get_by_id(cm_id)
        if not cm:
            return None
        
        # Delete existing mappings
        self.db.query(ConceptMapMapping).filter(
            ConceptMapMapping.concept_map_id == cm_id
        ).delete()
        
        # Add new mappings from groups
        for group in groups:
            source_system = group.get("source", "")
            for element in group.get("element", []):
                targets = element.get("target", [])
                if targets:
                    for target in targets:
                        mapping = ConceptMapMapping(
                            concept_map_id=cm_id,
                            source_system=source_system,
                            source_code=element.get("code"),
                            source_display=element.get("display"),
                            target_code=target.get("code"),
                            target_display=target.get("display"),
                            equivalence=target.get("equivalence", "equivalent")
                        )
                        self.db.add(mapping)
                else:
                    # Unmapped element
                    mapping = ConceptMapMapping(
                        concept_map_id=cm_id,
                        source_system=source_system,
                        source_code=element.get("code"),
                        source_display=element.get("display"),
                        equivalence="unmatched"
                    )
                    self.db.add(mapping)
        
        # Update content
        cm.content = {"group": groups}
        self.db.commit()
        self.db.refresh(cm)
        return cm

    def sync_with_valueset(self, cm_id: str, db: Session) -> Dict[str, Any]:
        """Sync ConceptMap with its source ValueSet (add new concepts, keep existing mappings)"""
        cm = self.get_by_id(cm_id)
        if not cm or not cm.source_value_set_id:
            return {"changes": 0}
        
        vs_repo = ValueSetRepository(db)
        vs_concepts = vs_repo.get_concepts(cm.source_value_set_id)
        vs_concept_codes = {c.code for c in vs_concepts}
        
        existing_mappings = self.get_mappings(cm_id)
        existing_codes = {m.source_code for m in existing_mappings}
        
        # Add new concepts
        new_codes = vs_concept_codes - existing_codes
        source_system = vs_concepts[0].system if vs_concepts else ""
        
        for code in new_codes:
            concept = next((c for c in vs_concepts if c.code == code), None)
            if concept:
                mapping = ConceptMapMapping(
                    concept_map_id=cm_id,
                    source_system=source_system,
                    source_code=concept.code,
                    source_display=concept.display,
                    equivalence="unmatched"
                )
                self.db.add(mapping)
        
        self.db.commit()
        return {"changes": len(new_codes)}

    def delete(self, cm_id: str) -> bool:
        cm = self.get_by_id(cm_id)
        if cm:
            self.db.delete(cm)
            self.db.commit()
            return True
        return False

    def get_mappings(self, cm_id: str) -> List[ConceptMapMapping]:
        return self.db.query(ConceptMapMapping).filter(
            ConceptMapMapping.concept_map_id == cm_id
        ).all()

    def get_mapping_count(self, cm_id: str) -> int:
        return self.db.query(func.count(ConceptMapMapping.id)).filter(
            ConceptMapMapping.concept_map_id == cm_id
        ).scalar()

    def get_mapped_count(self, cm_id: str) -> int:
        return self.db.query(func.count(ConceptMapMapping.id)).filter(
            ConceptMapMapping.concept_map_id == cm_id,
            ConceptMapMapping.target_code.isnot(None),
            ConceptMapMapping.target_code != ""
        ).scalar()


class MasterTableRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self, table_type: Optional[str] = None) -> List[MasterTable]:
        query = self.db.query(MasterTable)
        if table_type:
            query = query.filter(MasterTable.table_type == table_type)
        return query.all()

    def get_by_code(self, table_type: str, code: str) -> Optional[MasterTable]:
        return self.db.query(MasterTable).filter(
            MasterTable.table_type == table_type,
            MasterTable.code == code
        ).first()

    def bulk_create(self, table_type: str, items: List[Dict[str, str]]) -> int:
        # Delete existing items of this type
        self.db.query(MasterTable).filter(MasterTable.table_type == table_type).delete()
        
        count = 0
        for item in items:
            master = MasterTable(
                table_type=table_type,
                code=item.get("code") or item.get("id"),
                description=item.get("description") or item.get("desc"),
                extra_data=item
            )
            self.db.add(master)
            count += 1
        
        self.db.commit()
        return count

    def delete_all(self, table_type: str) -> int:
        count = self.db.query(MasterTable).filter(MasterTable.table_type == table_type).delete()
        self.db.commit()
        return count


class CntRequestRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_all(self) -> List[CntRequest]:
        return self.db.query(CntRequest).order_by(CntRequest.id).all()

    def get_by_id(self, request_id: int) -> Optional[CntRequest]:
        return self.db.query(CntRequest).filter(CntRequest.id == request_id).first()

    def create(self, data: Dict[str, Any]) -> CntRequest:
        cnt_request = CntRequest(**data)
        self.db.add(cnt_request)
        self.db.commit()
        self.db.refresh(cnt_request)
        return cnt_request

    def bulk_create(self, items: List[Dict[str, Any]]) -> int:
        if not items:
            return 0
        requests = [CntRequest(**item) for item in items]
        self.db.add_all(requests)
        self.db.commit()
        if any(item.get("id") for item in items):
            try:
                if self.db.bind and self.db.bind.dialect.name == "postgresql":
                    self.db.execute(text(
                        "SELECT setval('cnt_requests_id_seq', (SELECT MAX(id) FROM cnt_requests))"
                    ))
                    self.db.commit()
            except Exception:
                self.db.rollback()
        return len(requests)

    def update(self, request_id: int, data: Dict[str, Any]) -> Optional[CntRequest]:
        cnt_request = self.get_by_id(request_id)
        if not cnt_request:
            return None
        for key, value in data.items():
            setattr(cnt_request, key, value)
        self.db.commit()
        self.db.refresh(cnt_request)
        return cnt_request

    def delete(self, request_id: int) -> bool:
        cnt_request = self.get_by_id(request_id)
        if not cnt_request:
            return False
        self.db.delete(cnt_request)
        self.db.commit()
        return True

    def ensure_seeded(self, items: List[Dict[str, Any]]) -> int:
        if not items:
            return 0
        existing = self.db.query(func.count(CntRequest.id)).scalar()
        if existing and existing > 0:
            return 0
        return self.bulk_create(items)
