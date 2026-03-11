"""
Testing API endpoints
"""
from fastapi import APIRouter, Depends, HTTPException
from app.dependencies import get_k8s_service
from app.services.k8s_service import K8sService

router = APIRouter()


@router.post("/testing/{guardrail_name}/test")
async def test_guardrail(guardrail_name: str, k8s: K8sService = Depends(get_k8s_service)):
    """Execute a test against a deployed guardrail"""
    # TODO: Implement in Phase 6
    raise HTTPException(status_code=501, detail="Not implemented yet")
