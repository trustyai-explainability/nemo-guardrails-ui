"""
LLM Service
Auto-discover LLMs from InferenceServices and manage manual LLM configurations
"""
from typing import List, Dict, Optional
import logging
from app.services.k8s_service import K8sService
from app.models.guardrail import LLMDiscoveryResponse, LLMCreateRequest

logger = logging.getLogger(__name__)


class LLMService:
    """Service for LLM discovery and management"""

    def __init__(self, k8s_service: K8sService):
        self.k8s = k8s_service
        self.manual_llms_configmap = "nemo-ui-manual-llms"

    def list_all_llms(self) -> List[LLMDiscoveryResponse]:
        """
        List all LLMs (auto-discovered from InferenceServices + manually added)
        """
        llms = []

        # Auto-discover from InferenceServices
        auto_llms = self._discover_from_inference_services()
        llms.extend(auto_llms)

        # Add manually configured LLMs
        manual_llms = self._get_manual_llms()
        llms.extend(manual_llms)

        return llms

    def _discover_from_inference_services(self) -> List[LLMDiscoveryResponse]:
        """
        Auto-discover LLMs from KServe InferenceServices
        """
        discovered_llms = []

        try:
            inference_services = self.k8s.list_inference_services()

            for isvc in inference_services:
                metadata = isvc.get('metadata', {})
                spec = isvc.get('spec', {})
                status = isvc.get('status', {})

                name = metadata.get('name', '')

                # Skip detector inference services (they have specific labels/annotations)
                labels = metadata.get('labels', {})
                if 'detector' in name.lower() or labels.get('app.kubernetes.io/component') == 'detector':
                    continue

                # Extract endpoint URL
                endpoint = self._extract_endpoint(status, metadata)
                if not endpoint:
                    logger.debug(f"No endpoint found for InferenceService: {name}")
                    continue

                # Extract model name from storage URI or use InferenceService name
                model_name = self._extract_model_name(spec, name)

                # Determine status
                conditions = status.get('conditions', [])
                ready_condition = next(
                    (c for c in conditions if c.get('type') == 'Ready'),
                    {}
                )
                is_ready = ready_condition.get('status') == 'True'
                llm_status = 'Running' if is_ready else 'Pending'

                discovered_llms.append(LLMDiscoveryResponse(
                    name=name,
                    source='auto',
                    endpoint=endpoint,
                    model_name=model_name,
                    status=llm_status
                ))

        except Exception as e:
            logger.error(f"Error discovering InferenceServices: {e}")

        return discovered_llms

    def _extract_endpoint(self, status: Dict, metadata: Dict) -> Optional[str]:
        """
        Extract endpoint URL from InferenceService status
        """
        # Try to get URL from status
        url = status.get('url')
        if url:
            # Ensure it's an OpenAI-compatible endpoint
            # KServe typically exposes /v1 or /v2 endpoints
            base_url = url.rstrip('/')
            return f"{base_url}/v1"

        # Try to construct from address
        address = status.get('address', {}).get('url')
        if address:
            base_url = address.rstrip('/')
            return f"{base_url}/v1"

        # Fallback: construct from service name
        name = metadata.get('name')
        namespace = metadata.get('namespace', self.k8s.namespace)
        return f"http://{name}-predictor.{namespace}.svc.cluster.local/v1"

    def _extract_model_name(self, spec: Dict, fallback_name: str) -> str:
        """
        Extract model name from InferenceService spec
        """
        # Try to get from predictor.model
        predictor = spec.get('predictor', {})
        model = predictor.get('model', {})

        # Check storageUri (e.g., "hf://meta-llama/Llama-2-7b-chat-hf")
        storage_uri = model.get('storageUri', '')
        if storage_uri:
            if storage_uri.startswith('hf://'):
                model_name = storage_uri.replace('hf://', '')
                return model_name
            elif storage_uri.startswith('s3://'):
                # Extract from S3 path
                parts = storage_uri.split('/')
                return parts[-1] if parts else fallback_name

        # Check modelFormat
        model_format = model.get('modelFormat', {})
        format_name = model_format.get('name', '')
        if format_name and format_name != 'pytorch':
            return format_name

        # Use InferenceService name as fallback
        return fallback_name

    def _get_manual_llms(self) -> List[LLMDiscoveryResponse]:
        """
        Get manually configured LLMs from ConfigMap
        """
        manual_llms = []

        try:
            configmap = self.k8s.get_configmap(self.manual_llms_configmap)
            if not configmap:
                return []

            # ConfigMap data format: {name: "endpoint|model_name"}
            data = configmap.get('data', {})
            for name, value in data.items():
                try:
                    parts = value.split('|')
                    if len(parts) >= 2:
                        endpoint = parts[0]
                        model_name = parts[1]

                        manual_llms.append(LLMDiscoveryResponse(
                            name=name,
                            source='manual',
                            endpoint=endpoint,
                            model_name=model_name,
                            status='Configured'
                        ))
                except Exception as e:
                    logger.warning(f"Invalid manual LLM entry '{name}': {e}")

        except Exception as e:
            logger.error(f"Error reading manual LLMs ConfigMap: {e}")

        return manual_llms

    def add_manual_llm(self, request: LLMCreateRequest) -> LLMDiscoveryResponse:
        """
        Add a manual LLM configuration
        """
        # Get existing ConfigMap or create new
        configmap = self.k8s.get_configmap(self.manual_llms_configmap)

        data = {}
        if configmap:
            data = configmap.get('data', {})

        # Add new LLM entry
        value = f"{request.endpoint}|{request.model_name}"
        if request.api_key_secret:
            value += f"|{request.api_key_secret}"

        data[request.name] = value

        # Create or update ConfigMap
        if configmap:
            self.k8s.update_configmap(
                name=self.manual_llms_configmap,
                data=data,
                labels={'app': 'nemo-guardrails-ui', 'type': 'manual-llms'}
            )
        else:
            self.k8s.create_configmap(
                name=self.manual_llms_configmap,
                data=data,
                labels={'app': 'nemo-guardrails-ui', 'type': 'manual-llms'}
            )

        logger.info(f"Added manual LLM: {request.name}")

        return LLMDiscoveryResponse(
            name=request.name,
            source='manual',
            endpoint=request.endpoint,
            model_name=request.model_name,
            status='Configured'
        )

    def delete_manual_llm(self, name: str) -> bool:
        """
        Remove a manual LLM configuration
        """
        try:
            configmap = self.k8s.get_configmap(self.manual_llms_configmap)
            if not configmap:
                return False

            data = configmap.get('data', {})
            if name not in data:
                return False

            del data[name]

            if data:
                self.k8s.update_configmap(
                    name=self.manual_llms_configmap,
                    data=data,
                    labels={'app': 'nemo-guardrails-ui', 'type': 'manual-llms'}
                )
            else:
                # Delete ConfigMap if no more entries
                self.k8s.delete_configmap(self.manual_llms_configmap)

            logger.info(f"Deleted manual LLM: {name}")
            return True

        except Exception as e:
            logger.error(f"Error deleting manual LLM '{name}': {e}")
            return False

    def get_llm_by_name(self, name: str) -> Optional[LLMDiscoveryResponse]:
        """
        Get a specific LLM by name
        """
        all_llms = self.list_all_llms()
        return next((llm for llm in all_llms if llm.name == name), None)
