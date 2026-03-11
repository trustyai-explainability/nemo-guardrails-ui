"""
Detector Service
Deploy and manage HuggingFace detector runtimes
"""
from typing import List, Dict, Optional, Any
import logging
import aiohttp
from app.services.k8s_service import K8sService
from app.models.guardrail import HFDetectorDeployRequest, DetectorResponse, DetectorDetection, DetectorTestResponse
from app.config import settings

logger = logging.getLogger(__name__)


class DetectorService:
    """Service for deploying and managing HuggingFace detectors"""

    def __init__(self, k8s_service: K8sService):
        self.k8s = k8s_service
        self.runtime_name = "guardrails-detector-runtime"
        self.runtime_image = "quay.io/trustyai/guardrails-detector-huggingface-runtime:latest"

    def list_detectors(self) -> List[DetectorResponse]:
        """
        List all deployed detectors
        """
        detectors = []

        try:
            # List InferenceServices with detector label
            inference_services = self.k8s.list_inference_services()

            for isvc in inference_services:
                metadata = isvc.get('metadata', {})
                name = metadata.get('name', '')

                # Only include detector InferenceServices
                if not name.startswith('guardrails-detector-'):
                    continue

                spec = isvc.get('spec', {})
                status = isvc.get('status', {})

                # Extract HF repo from storageUri
                predictor = spec.get('predictor', {})
                model = predictor.get('model', {})
                storage_uri = model.get('storageUri', '')
                hf_repo = storage_uri.replace('hf://', '') if storage_uri.startswith('hf://') else ''

                # Extract endpoint
                endpoint = self._extract_detector_endpoint(status, metadata)

                # Determine status
                conditions = status.get('conditions', [])
                ready_condition = next(
                    (c for c in conditions if c.get('type') == 'Ready'),
                    {}
                )
                is_ready = ready_condition.get('status') == 'True'
                detector_status = 'Running' if is_ready else 'Pending'

                # Get creation timestamp
                created_at = metadata.get('creationTimestamp')

                detectors.append(DetectorResponse(
                    name=name,
                    hf_repo=hf_repo,
                    status=detector_status,
                    endpoint=endpoint,
                    created_at=created_at
                ))

        except Exception as e:
            logger.error(f"Error listing detectors: {e}")

        return detectors

    def deploy_detector(self, request: HFDetectorDeployRequest) -> DetectorResponse:
        """
        Deploy a HuggingFace detector
        Creates ServingRuntime (if needed) and InferenceService
        """
        # Ensure ServingRuntime exists
        self._ensure_serving_runtime()

        # Create InferenceService
        isvc_name = f"guardrails-detector-{request.name}"

        # Validate name
        if not self.k8s.validate_resource_name(isvc_name):
            raise ValueError(f"Invalid detector name: {isvc_name}")

        # Build InferenceService manifest
        isvc_manifest = self._build_inference_service_manifest(
            name=isvc_name,
            hf_repo=request.hf_repo,
            hf_revision=request.hf_revision or 'main',
            resources=request.resources
        )

        try:
            # Create InferenceService
            created_isvc = self.k8s.create_custom_resource(
                group=settings.KSERVE_GROUP,
                version=settings.KSERVE_VERSION,
                plural=settings.INFERENCESERVICE_PLURAL,
                body=isvc_manifest
            )

            logger.info(f"Deployed detector: {isvc_name}")

            # Extract endpoint (may not be ready yet)
            status = created_isvc.get('status', {})
            metadata = created_isvc.get('metadata', {})
            endpoint = self._extract_detector_endpoint(status, metadata)

            return DetectorResponse(
                name=isvc_name,
                hf_repo=request.hf_repo,
                status='Pending',
                endpoint=endpoint,
                created_at=metadata.get('creationTimestamp')
            )

        except Exception as e:
            logger.error(f"Error deploying detector '{isvc_name}': {e}")
            raise

    def delete_detector(self, name: str) -> bool:
        """
        Delete a detector InferenceService
        """
        try:
            return self.k8s.delete_custom_resource(
                group=settings.KSERVE_GROUP,
                version=settings.KSERVE_VERSION,
                plural=settings.INFERENCESERVICE_PLURAL,
                name=name
            )
        except Exception as e:
            logger.error(f"Error deleting detector '{name}': {e}")
            return False

    def get_detector(self, name: str) -> Optional[DetectorResponse]:
        """
        Get a specific detector by name
        """
        detectors = self.list_detectors()
        return next((d for d in detectors if d.name == name), None)

    async def test_detector(self, name: str, query: str) -> DetectorTestResponse:
        """
        Test a detector by sending a query to its service endpoint
        Uses the internal Kubernetes service (not route) to avoid CORS issues
        """
        # Get detector info
        detector = self.get_detector(name)
        if not detector:
            raise ValueError(f"Detector '{name}' not found")

        if detector.status != 'Running':
            raise ValueError(f"Detector '{name}' is not running (status: {detector.status})")

        # Construct service endpoint (internal cluster URL)
        # Format: http://{isvc-name}-predictor.{namespace}.svc.cluster.local:8000
        namespace = self.k8s.namespace
        service_url = f"http://{name}-predictor.{namespace}.svc.cluster.local:8000/api/v1/text/contents"

        logger.info(f"Testing detector '{name}' at service URL: {service_url}")

        # Prepare request payload
        payload = {
            "contents": [query],
            "detector_params": {}
        }

        try:
            # Make HTTP request to detector service
            async with aiohttp.ClientSession() as session:
                async with session.post(
                    service_url,
                    json=payload,
                    headers={
                        'Content-Type': 'application/json',
                        'Accept': 'application/json'
                    },
                    timeout=aiohttp.ClientTimeout(total=30)
                ) as response:
                    if response.status != 200:
                        error_text = await response.text()
                        raise ValueError(f"Detector returned status {response.status}: {error_text}")

                    raw_response = await response.json()

                    # Parse the nested array structure: [[{detection objects}]]
                    detections = []
                    if raw_response and len(raw_response) > 0 and len(raw_response[0]) > 0:
                        for detection_data in raw_response[0]:
                            detections.append(DetectorDetection(
                                detection_type=detection_data.get('detection_type'),
                                score=detection_data.get('score'),
                                text=detection_data.get('text'),
                                start=detection_data.get('start'),
                                end=detection_data.get('end')
                            ))

                    return DetectorTestResponse(
                        detections=detections,
                        raw_response=raw_response
                    )

        except aiohttp.ClientError as e:
            logger.error(f"HTTP error testing detector '{name}': {e}")
            raise ValueError(f"Failed to connect to detector service: {str(e)}")
        except Exception as e:
            logger.error(f"Error testing detector '{name}': {e}")
            raise

    def _ensure_serving_runtime(self):
        """
        Ensure the detector ServingRuntime exists
        Creates it if it doesn't exist
        """
        try:
            # Check if runtime already exists
            existing = self.k8s.get_custom_resource(
                group=settings.KSERVE_GROUP,
                version="v1alpha1",
                plural=settings.SERVINGRUNTIME_PLURAL,
                name=self.runtime_name
            )

            if existing:
                logger.debug(f"ServingRuntime '{self.runtime_name}' already exists")
                return

        except Exception:
            pass

        # Create ServingRuntime
        runtime_manifest = self._build_serving_runtime_manifest()

        try:
            self.k8s.create_custom_resource(
                group=settings.KSERVE_GROUP,
                version="v1alpha1",
                plural=settings.SERVINGRUNTIME_PLURAL,
                body=runtime_manifest
            )
            logger.info(f"Created ServingRuntime: {self.runtime_name}")

        except Exception as e:
            # May already exist from another request
            logger.warning(f"Could not create ServingRuntime: {e}")

    def _build_serving_runtime_manifest(self) -> Dict:
        """
        Build ServingRuntime manifest for detector runtime
        """
        return {
            'apiVersion': 'serving.kserve.io/v1alpha1',
            'kind': 'ServingRuntime',
            'metadata': {
                'name': self.runtime_name,
                'annotations': {
                    'openshift.io/display-name': 'Guardrails Detector ServingRuntime for KServe',
                    'opendatahub.io/recommended-accelerators': '["nvidia.com/gpu"]'
                },
                'labels': {
                    'opendatahub.io/dashboard': 'true',
                    'app': 'nemo-guardrails-ui'
                }
            },
            'spec': {
                'annotations': {
                    'prometheus.io/port': '8000',
                    'prometheus.io/path': '/metrics'
                },
                'multiModel': False,
                'supportedModelFormats': [
                    {
                        'autoSelect': True,
                        'name': 'guardrails-detector-huggingface'
                    }
                ],
                'containers': [
                    {
                        'name': 'kserve-container',
                        'image': self.runtime_image,
                        'command': ['uvicorn', 'app:app'],
                        'args': [
                            '--workers', '4',
                            '--host', '0.0.0.0',
                            '--port', '8000',
                            '--log-config', '/common/log_conf.yaml'
                        ],
                        'env': [
                            {
                                'name': 'MODEL_DIR',
                                'value': '/mnt/models'
                            },
                            {
                                'name': 'HF_HOME',
                                'value': '/tmp/hf_home'
                            },
                            {
                                'name': 'DETECTOR_NAME',
                                'valueFrom': {
                                    'fieldRef': {
                                        'fieldPath': 'metadata.name'
                                    }
                                }
                            }
                        ],
                        'ports': [
                            {
                                'containerPort': 8000,
                                'protocol': 'TCP'
                            }
                        ]
                    }
                ]
            }
        }

    def _build_inference_service_manifest(
        self,
        name: str,
        hf_repo: str,
        hf_revision: str = 'main',
        resources: Optional[Dict] = None
    ) -> Dict:
        """
        Build InferenceService manifest for detector
        """
        manifest = {
            'apiVersion': 'serving.kserve.io/v1beta1',
            'kind': 'InferenceService',
            'metadata': {
                'name': name,
                'labels': {
                    'opendatahub.io/dashboard': 'true',
                    'networking.kserve.io/visibility': 'exposed',
                    'app': 'nemo-guardrails-ui',
                    'component': 'detector'
                },
                'annotations': {
                    'openshift.io/display-name': name,
                    'serving.knative.openshift.io/enablePassthrough': 'true',
                    'sidecar.istio.io/inject': 'true',
                    'sidecar.istio.io/rewriteAppHTTPProbers': 'true',
                    'serving.kserve.io/deploymentMode': 'RawDeployment'
                }
            },
            'spec': {
                'predictor': {
                    'maxReplicas': 1,
                    'minReplicas': 1,
                    'model': {
                        'modelFormat': {
                            'name': 'guardrails-detector-huggingface'
                        },
                        'name': '',
                        'runtime': self.runtime_name,
                        'storageUri': f'hf://{hf_repo}'
                    }
                }
            }
        }

        # Add resources if specified
        if resources:
            manifest['spec']['predictor']['model']['resources'] = resources

        # Add revision if not main
        if hf_revision and hf_revision != 'main':
            manifest['metadata']['annotations']['huggingface.revision'] = hf_revision

        return manifest

    def _extract_detector_endpoint(self, status: Dict, metadata: Dict) -> Optional[str]:
        """
        Extract endpoint URL from detector InferenceService status
        """
        # Try to get URL from status
        url = status.get('url')
        if url:
            return url.rstrip('/')

        # Try address
        address = status.get('address', {}).get('url')
        if address:
            return address.rstrip('/')

        # Fallback: construct from service name with port 8000
        name = metadata.get('name')
        namespace = metadata.get('namespace', self.k8s.namespace)
        return f"http://{name}-predictor.{namespace}.svc.cluster.local:8000"
