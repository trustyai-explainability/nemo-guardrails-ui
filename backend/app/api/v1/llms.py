"""
LLMs API endpoints
"""
from fastapi import APIRouter, Depends, HTTPException
from typing import List
from app.dependencies import get_k8s_service
from app.services.k8s_service import K8sService
from app.services.llm_service import LLMService
from app.models.guardrail import LLMDiscoveryResponse, LLMCreateRequest

router = APIRouter()


@router.get("/llms", response_model=List[LLMDiscoveryResponse])
async def list_llms(k8s: K8sService = Depends(get_k8s_service)):
    """List available LLMs (auto-detected from InferenceServices + manually added)"""
    try:
        llm_service = LLMService(k8s)
        llms = llm_service.list_all_llms()
        return llms
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error listing LLMs: {str(e)}")


@router.post("/llms", response_model=LLMDiscoveryResponse, status_code=201)
async def add_llm(
    request: LLMCreateRequest,
    k8s: K8sService = Depends(get_k8s_service)
):
    """Manually add an LLM"""
    try:
        llm_service = LLMService(k8s)
        llm = llm_service.add_manual_llm(request)
        return llm
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error adding LLM: {str(e)}")


@router.delete("/llms/{name}", status_code=204)
async def delete_llm(
    name: str,
    k8s: K8sService = Depends(get_k8s_service)
):
    """Delete a manually added LLM"""
    try:
        llm_service = LLMService(k8s)
        success = llm_service.delete_manual_llm(name)
        if not success:
            raise HTTPException(status_code=404, detail=f"LLM '{name}' not found")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting LLM: {str(e)}")
