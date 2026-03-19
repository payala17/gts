from sqlalchemy.orm import Session
from sqlalchemy import text
import logging

logger = logging.getLogger(__name__)


def create_concept_view(db: Session, edition_date: str):
    """
    Create a materialized view for faster concept queries.
    This view pre-joins concepts with their preferred terms.
    """
    
    view_name = f"mv_concept_preferred_{edition_date}"
    
    # Drop existing view if exists
    try:
        db.execute(text(f"DROP MATERIALIZED VIEW IF EXISTS {view_name} CASCADE"))
        db.commit()
    except Exception as e:
        logger.warning(f"Could not drop existing view: {e}")
        db.rollback()
    
    # Create materialized view
    create_view_sql = f"""
        CREATE MATERIALIZED VIEW {view_name} AS
        SELECT DISTINCT ON (c.id)
            c.id as concept_id,
            d_pref.term as preferred_term,
            d_fsn.term as fsn_term
        FROM concept{edition_date} c
        -- Preferred term (synonym)
        LEFT JOIN description{edition_date} d_pref ON d_pref.conceptid = c.id
            AND d_pref.active = true
            AND d_pref.languagecode = 'es'
            AND d_pref.typeid = 900000000000013009
        LEFT JOIN refsetlang{edition_date} rl_pref ON rl_pref.referencedcomponentid = d_pref.id
            AND rl_pref.active = true
            AND rl_pref.acceptabilityid = 900000000000548007
        -- FSN (Fully Specified Name)
        LEFT JOIN description{edition_date} d_fsn ON d_fsn.conceptid = c.id
            AND d_fsn.active = true
            AND d_fsn.languagecode = 'es'
            AND d_fsn.typeid = 900000000000003001
        WHERE c.active = true
        ORDER BY c.id, rl_pref.acceptabilityid DESC NULLS LAST, d_pref.id
    """
    
    try:
        db.execute(text(create_view_sql))
        db.commit()
        logger.info(f"Created materialized view {view_name}")
        
        # Create index on the view for faster searches
        db.execute(text(f"CREATE INDEX idx_{view_name}_term ON {view_name} (preferred_term)"))
        db.execute(text(f"CREATE INDEX idx_{view_name}_fsn ON {view_name} (fsn_term)"))
        db.execute(text(f"CREATE INDEX idx_{view_name}_concept ON {view_name} (concept_id)"))
        db.commit()
        logger.info(f"Created indexes on {view_name}")
        
        return True
    except Exception as e:
        logger.error(f"Error creating materialized view: {e}")
        db.rollback()
        return False


def refresh_concept_view(db: Session, edition_date: str):
    """Refresh the materialized view with latest data"""
    view_name = f"mv_concept_preferred_{edition_date}"
    
    try:
        db.execute(text(f"REFRESH MATERIALIZED VIEW {view_name}"))
        db.commit()
        logger.info(f"Refreshed materialized view {view_name}")
        return True
    except Exception as e:
        logger.error(f"Error refreshing materialized view: {e}")
        db.rollback()
        return False


def drop_concept_view(db: Session, edition_date: str):
    """Drop the materialized view"""
    view_name = f"mv_concept_preferred_{edition_date}"
    
    try:
        db.execute(text(f"DROP MATERIALIZED VIEW IF EXISTS {view_name} CASCADE"))
        db.commit()
        logger.info(f"Dropped materialized view {view_name}")
        return True
    except Exception as e:
        logger.error(f"Error dropping materialized view: {e}")
        db.rollback()
        return False
