"""
Detectors API endpoints
"""
from fastapi import APIRouter, Depends, HTTPException
from typing import List
from app.dependencies import get_k8s_service
from app.services.k8s_service import K8sService
from app.services.detector_service import DetectorService
from app.models.guardrail import HFDetectorDeployRequest, DetectorResponse, DetectorTestRequest, DetectorTestResponse

router = APIRouter()


@router.get("/detectors", response_model=List[DetectorResponse])
async def list_detectors(k8s: K8sService = Depends(get_k8s_service)):
    """List deployed HuggingFace detectors"""
    try:
        detector_service = DetectorService(k8s)
        detectors = detector_service.list_detectors()
        return detectors
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error listing detectors: {str(e)}")


@router.post("/detectors", response_model=DetectorResponse, status_code=201)
async def deploy_detector(
    request: HFDetectorDeployRequest,
    k8s: K8sService = Depends(get_k8s_service)
):
    """Deploy a HuggingFace detector runtime"""
    try:
        detector_service = DetectorService(k8s)
        detector = detector_service.deploy_detector(request)
        return detector
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deploying detector: {str(e)}")


@router.get("/detectors/{name}", response_model=DetectorResponse)
async def get_detector(
    name: str,
    k8s: K8sService = Depends(get_k8s_service)
):
    """Get a specific detector by name"""
    try:
        detector_service = DetectorService(k8s)
        detector = detector_service.get_detector(name)
        if not detector:
            raise HTTPException(status_code=404, detail=f"Detector '{name}' not found")
        return detector
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting detector: {str(e)}")


@router.delete("/detectors/{name}", status_code=204)
async def delete_detector(
    name: str,
    k8s: K8sService = Depends(get_k8s_service)
):
    """Delete a detector deployment"""
    try:
        detector_service = DetectorService(k8s)
        success = detector_service.delete_detector(name)
        if not success:
            raise HTTPException(status_code=404, detail=f"Detector '{name}' not found")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting detector: {str(e)}")


@router.post("/detectors/{name}/test", response_model=DetectorTestResponse)
async def test_detector(
    name: str,
    request: DetectorTestRequest,
    k8s: K8sService = Depends(get_k8s_service)
):
    """
    Test a detector by sending a query to its service endpoint
    Uses internal Kubernetes service to avoid CORS issues
    """
    try:
        detector_service = DetectorService(k8s)
        result = await detector_service.test_detector(name, request.query)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error testing detector: {str(e)}")
