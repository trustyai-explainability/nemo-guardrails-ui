"""
Guardrails API endpoints
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from app.dependencies import get_k8s_service
from app.services.k8s_service import K8sService
from app.services.guardrail_service import GuardrailService
from app.models.guardrail import (
    GuardrailCreateRequest,
    GuardrailResponse,
    GuardrailListResponse
)
import httpx
import logging

router = APIRouter()
logger = logging.getLogger(__name__)


class TestGuardrailRequest(BaseModel):
    """Request to test a guardrail"""
    query: str


def get_guardrail_service(k8s: K8sService = Depends(get_k8s_service)) -> GuardrailService:
    """Get GuardrailService instance"""
    return GuardrailService(k8s)


@router.get("/guardrails", response_model=GuardrailListResponse)
async def list_guardrails(
    service: GuardrailService = Depends(get_guardrail_service)
):
    """List all deployed guardrails"""
    result = service.list_guardrails()
    import logging
    logger = logging.getLogger(__name__)
    logger.info(f"[API] Returning {result.total} guardrails to client")
    logger.debug(f"[API] Response: {result}")
    return result


@router.post("/guardrails", response_model=GuardrailResponse, status_code=201)
async def create_guardrail(
    request: GuardrailCreateRequest,
    service: GuardrailService = Depends(get_guardrail_service)
):
    """Create and deploy a new guardrail"""
    try:
        return service.create_guardrail(request)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create guardrail: {str(e)}")


@router.get("/guardrails/{name}", response_model=GuardrailResponse)
async def get_guardrail(
    name: str,
    service: GuardrailService = Depends(get_guardrail_service)
):
    """Get details of a specific guardrail deployment"""
    guardrail = service.get_guardrail(name)
    if not guardrail:
        raise HTTPException(status_code=404, detail=f"Guardrail '{name}' not found")
    return guardrail


@router.delete("/guardrails/{name}", status_code=204)
async def delete_guardrail(
    name: str,
    service: GuardrailService = Depends(get_guardrail_service)
):
    """Delete a guardrail deployment"""
    success = service.delete_guardrail(name)
    if not success:
        raise HTTPException(status_code=404, detail=f"Guardrail '{name}' not found")
    return None


@router.get("/guardrails/debug/raw")
async def debug_list_raw_crs(
    k8s: K8sService = Depends(get_k8s_service)
):
    """Debug endpoint: List all NemoGuardrails CRs without filtering"""
    import logging
    logger = logging.getLogger(__name__)

    try:
        # List ALL NemoGuardrails CRs (no label selector)
        all_crs = k8s.list_custom_resources(
            group="trustyai.opendatahub.io",
            version="v1alpha1",
            plural="nemoguardrails"
        )

        # List with our label
        labeled_crs = k8s.list_custom_resources(
            group="trustyai.opendatahub.io",
            version="v1alpha1",
            plural="nemoguardrails",
            label_selector="app=nemo-guardrails-ui"
        )

        return {
            "all_crs_count": len(all_crs),
            "all_crs": [{"name": cr["metadata"]["name"], "labels": cr["metadata"].get("labels", {})} for cr in all_crs],
            "labeled_crs_count": len(labeled_crs),
            "labeled_crs": [{"name": cr["metadata"]["name"], "labels": cr["metadata"].get("labels", {})} for cr in labeled_crs],
        }
    except Exception as e:
        logger.error(f"Debug endpoint error: {e}", exc_info=True)
        return {"error": str(e)}


@router.post("/guardrails/{name}/test")
async def test_guardrail(
    name: str,
    request: TestGuardrailRequest,
    service: GuardrailService = Depends(get_guardrail_service)
):
    """Test a guardrail by proxying the request through the backend"""
    try:
        # Get guardrail to get endpoint
        guardrail = service.get_guardrail(name)
        if not guardrail:
            raise HTTPException(status_code=404, detail=f"Guardrail '{name}' not found")

        if not guardrail.endpoint:
            raise HTTPException(status_code=400, detail="Guardrail endpoint not available")

        # Proxy the request to the guardrail service
        async with httpx.AsyncClient(verify=False, timeout=60.0) as client:
            logger.info(f"Testing guardrail '{name}' at endpoint: {guardrail.endpoint}")

            response = await client.post(
                f"{guardrail.endpoint}/v1/chat/completions",
                json={
                    "messages": [
                        {
                            "role": "user",
                            "content": request.query
                        }
                    ]
                },
                headers={"Content-Type": "application/json"}
            )

            if response.status_code != 200:
                logger.error(f"Guardrail test failed: {response.status_code} - {response.text}")
                raise HTTPException(
                    status_code=response.status_code,
                    detail=f"Guardrail request failed: {response.text}"
                )

            return response.json()

    except httpx.RequestError as e:
        logger.error(f"Failed to connect to guardrail '{name}': {e}")
        raise HTTPException(status_code=503, detail=f"Failed to connect to guardrail: {str(e)}")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to test guardrail '{name}': {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to test guardrail: {str(e)}")
