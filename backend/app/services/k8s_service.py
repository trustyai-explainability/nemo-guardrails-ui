"""
Kubernetes API Service
Wrapper for kubernetes Python client with common operations
"""
from typing import Dict, List, Optional, Any
from kubernetes import client, config as k8s_config
from kubernetes.client.rest import ApiException
from app.config import settings
import logging

logger = logging.getLogger(__name__)


class K8sService:
    """Kubernetes API service wrapper"""

    def __init__(self):
        """Initialize Kubernetes client"""
        try:
            if settings.K8S_IN_CLUSTER:
                k8s_config.load_incluster_config()
                logger.info("Loaded in-cluster Kubernetes config")
                # Get namespace from ServiceAccount mount
                try:
                    with open('/var/run/secrets/kubernetes.io/serviceaccount/namespace', 'r') as f:
                        self.namespace = f.read().strip()
                    logger.info(f"Using namespace from ServiceAccount: {self.namespace}")
                except FileNotFoundError:
                    self.namespace = settings.K8S_NAMESPACE
                    logger.warning(f"Could not read namespace from ServiceAccount, using config: {self.namespace}")
            else:
                k8s_config.load_kube_config()
                logger.info("Loaded local Kubernetes config")
                self.namespace = settings.K8S_NAMESPACE

            self.core_v1 = client.CoreV1Api()
            self.apps_v1 = client.AppsV1Api()
            self.custom_objects = client.CustomObjectsApi()

        except Exception as e:
            logger.error(f"Failed to initialize Kubernetes client: {e}")
            raise

    # ConfigMap operations
    def create_configmap(self, name: str, data: Dict[str, str], labels: Optional[Dict[str, str]] = None) -> Dict:
        """Create a ConfigMap"""
        try:
            configmap = client.V1ConfigMap(
                metadata=client.V1ObjectMeta(
                    name=name,
                    namespace=self.namespace,
                    labels=labels or {}
                ),
                data=data
            )
            result = self.core_v1.create_namespaced_config_map(
                namespace=self.namespace,
                body=configmap
            )
            logger.info(f"Created ConfigMap: {name}")
            return self._serialize_k8s_object(result)
        except ApiException as e:
            logger.error(f"Failed to create ConfigMap {name}: {e}")
            raise

    def get_configmap(self, name: str) -> Optional[Dict]:
        """Get a ConfigMap by name"""
        try:
            result = self.core_v1.read_namespaced_config_map(
                name=name,
                namespace=self.namespace
            )
            return self._serialize_k8s_object(result)
        except ApiException as e:
            if e.status == 404:
                return None
            logger.error(f"Failed to get ConfigMap {name}: {e}")
            raise

    def update_configmap(self, name: str, data: Dict[str, str], labels: Optional[Dict[str, str]] = None) -> Dict:
        """Update a ConfigMap"""
        try:
            # Get existing ConfigMap first
            existing = self.core_v1.read_namespaced_config_map(
                name=name,
                namespace=self.namespace
            )

            # Update data and labels
            existing.data = data
            if labels:
                existing.metadata.labels = labels

            result = self.core_v1.replace_namespaced_config_map(
                name=name,
                namespace=self.namespace,
                body=existing
            )
            logger.info(f"Updated ConfigMap: {name}")
            return self._serialize_k8s_object(result)
        except ApiException as e:
            logger.error(f"Failed to update ConfigMap {name}: {e}")
            raise

    def delete_configmap(self, name: str) -> bool:
        """Delete a ConfigMap"""
        try:
            self.core_v1.delete_namespaced_config_map(
                name=name,
                namespace=self.namespace
            )
            logger.info(f"Deleted ConfigMap: {name}")
            return True
        except ApiException as e:
            if e.status == 404:
                return False
            logger.error(f"Failed to delete ConfigMap {name}: {e}")
            raise

    def list_configmaps(self, label_selector: Optional[str] = None) -> List[Dict]:
        """List ConfigMaps"""
        try:
            result = self.core_v1.list_namespaced_config_map(
                namespace=self.namespace,
                label_selector=label_selector
            )
            return [self._serialize_k8s_object(item) for item in result.items]
        except ApiException as e:
            logger.error(f"Failed to list ConfigMaps: {e}")
            raise

    # Custom Resource operations
    def create_custom_resource(self, group: str, version: str, plural: str, body: Dict) -> Dict:
        """Create a custom resource"""
        try:
            result = self.custom_objects.create_namespaced_custom_object(
                group=group,
                version=version,
                namespace=self.namespace,
                plural=plural,
                body=body
            )
            logger.info(f"Created {plural}: {body['metadata']['name']}")
            return result
        except ApiException as e:
            logger.error(f"Failed to create {plural}: {e}")
            raise

    def get_custom_resource(self, group: str, version: str, plural: str, name: str) -> Optional[Dict]:
        """Get a custom resource by name"""
        try:
            result = self.custom_objects.get_namespaced_custom_object(
                group=group,
                version=version,
                namespace=self.namespace,
                plural=plural,
                name=name
            )
            return result
        except ApiException as e:
            if e.status == 404:
                return None
            logger.error(f"Failed to get {plural}/{name}: {e}")
            raise

    def update_custom_resource(self, group: str, version: str, plural: str, name: str, body: Dict) -> Dict:
        """Update a custom resource"""
        try:
            result = self.custom_objects.replace_namespaced_custom_object(
                group=group,
                version=version,
                namespace=self.namespace,
                plural=plural,
                name=name,
                body=body
            )
            logger.info(f"Updated {plural}: {name}")
            return result
        except ApiException as e:
            logger.error(f"Failed to update {plural}/{name}: {e}")
            raise

    def delete_custom_resource(self, group: str, version: str, plural: str, name: str) -> bool:
        """Delete a custom resource"""
        try:
            self.custom_objects.delete_namespaced_custom_object(
                group=group,
                version=version,
                namespace=self.namespace,
                plural=plural,
                name=name
            )
            logger.info(f"Deleted {plural}: {name}")
            return True
        except ApiException as e:
            if e.status == 404:
                return False
            logger.error(f"Failed to delete {plural}/{name}: {e}")
            raise

    def list_custom_resources(self, group: str, version: str, plural: str, label_selector: Optional[str] = None) -> List[Dict]:
        """List custom resources"""
        try:
            result = self.custom_objects.list_namespaced_custom_object(
                group=group,
                version=version,
                namespace=self.namespace,
                plural=plural,
                label_selector=label_selector
            )
            return result.get('items', [])
        except ApiException as e:
            logger.error(f"Failed to list {plural}: {e}")
            raise

    # Deployment operations
    def list_deployments(self, label_selector: Optional[str] = None) -> List[Dict]:
        """List Deployments"""
        try:
            result = self.apps_v1.list_namespaced_deployment(
                namespace=self.namespace,
                label_selector=label_selector
            )
            # Convert to dict format for consistency
            return [
                {
                    "metadata": {
                        "name": d.metadata.name,
                        "namespace": d.metadata.namespace,
                        "labels": d.metadata.labels or {}
                    },
                    "spec": {
                        "replicas": d.spec.replicas
                    },
                    "status": {
                        "readyReplicas": d.status.ready_replicas or 0,
                        "replicas": d.status.replicas or 0,
                        "conditions": [
                            {
                                "type": c.type,
                                "status": c.status
                            } for c in (d.status.conditions or [])
                        ]
                    }
                } for d in result.items
            ]
        except ApiException as e:
            logger.error(f"Failed to list deployments: {e}")
            raise

    # InferenceService operations (for LLM discovery)
    def list_inference_services(self) -> List[Dict]:
        """List KServe InferenceServices"""
        return self.list_custom_resources(
            group=settings.KSERVE_GROUP,
            version=settings.KSERVE_VERSION,
            plural=settings.INFERENCESERVICE_PLURAL
        )

    def get_inference_service(self, name: str) -> Optional[Dict]:
        """Get a specific InferenceService"""
        return self.get_custom_resource(
            group=settings.KSERVE_GROUP,
            version=settings.KSERVE_VERSION,
            plural=settings.INFERENCESERVICE_PLURAL,
            name=name
        )

    # ServingRuntime operations (for detector deployment)
    def create_serving_runtime(self, body: Dict) -> Dict:
        """Create a ServingRuntime"""
        return self.create_custom_resource(
            group=settings.KSERVE_GROUP,
            version=settings.KSERVE_VERSION,
            plural=settings.SERVINGRUNTIME_PLURAL,
            body=body
        )

    def list_serving_runtimes(self) -> List[Dict]:
        """List ServingRuntimes"""
        return self.list_custom_resources(
            group=settings.KSERVE_GROUP,
            version=settings.KSERVE_VERSION,
            plural=settings.SERVINGRUNTIME_PLURAL
        )

    # NemoGuardrails CR operations
    def create_nemo_guardrail(self, body: Dict) -> Dict:
        """Create a NemoGuardrails custom resource"""
        return self.create_custom_resource(
            group=settings.NEMO_CR_GROUP,
            version=settings.NEMO_CR_VERSION,
            plural=settings.NEMO_CR_PLURAL,
            body=body
        )

    def get_nemo_guardrail(self, name: str) -> Optional[Dict]:
        """Get a NemoGuardrails CR"""
        return self.get_custom_resource(
            group=settings.NEMO_CR_GROUP,
            version=settings.NEMO_CR_VERSION,
            plural=settings.NEMO_CR_PLURAL,
            name=name
        )

    def list_nemo_guardrails(self) -> List[Dict]:
        """List NemoGuardrails CRs"""
        return self.list_custom_resources(
            group=settings.NEMO_CR_GROUP,
            version=settings.NEMO_CR_VERSION,
            plural=settings.NEMO_CR_PLURAL
        )

    def delete_nemo_guardrail(self, name: str) -> bool:
        """Delete a NemoGuardrails CR"""
        return self.delete_custom_resource(
            group=settings.NEMO_CR_GROUP,
            version=settings.NEMO_CR_VERSION,
            plural=settings.NEMO_CR_PLURAL,
            name=name
        )

    # Utility methods
    @staticmethod
    def _serialize_k8s_object(obj: Any) -> Dict:
        """Convert Kubernetes object to dictionary"""
        if hasattr(obj, 'to_dict'):
            return obj.to_dict()
        return obj

    @staticmethod
    def validate_resource_name(name: str) -> bool:
        """
        Validate Kubernetes resource name (DNS-1123 subdomain)
        Must consist of lowercase alphanumeric characters, '-' or '.',
        and must start and end with an alphanumeric character
        """
        import re
        pattern = r'^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$'
        return bool(re.match(pattern, name)) and len(name) <= 253
