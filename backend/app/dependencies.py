"""
Shared dependencies for FastAPI dependency injection
"""
from functools import lru_cache
from app.services.k8s_service import K8sService


@lru_cache()
def get_k8s_service() -> K8sService:
    """
    Get K8s service instance (cached)
    Used for FastAPI dependency injection
    """
    return K8sService()
