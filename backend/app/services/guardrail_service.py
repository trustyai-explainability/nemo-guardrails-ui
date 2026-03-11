"""
Guardrail service for managing NeMo Guardrails deployments.

Handles creation, retrieval, and deletion of guardrail configurations.
"""
import logging
from typing import List, Optional
from datetime import datetime

from app.models.guardrail import (
    GuardrailCreateRequest,
    GuardrailResponse,
    GuardrailListResponse,
    LLMConfig,
)
from app.services.k8s_service import K8sService
from app.services.config_generator import ConfigGenerator

logger = logging.getLogger(__name__)


class GuardrailService:
    """Service for managing guardrail deployments."""

    def __init__(self, k8s_service: K8sService):
        self.k8s = k8s_service
        self.config_generator = ConfigGenerator()

    def create_guardrail(self, request: GuardrailCreateRequest) -> GuardrailResponse:
        """
        Create and deploy a new guardrail.

        Steps:
        1. Generate configuration files (config.yaml, rails.co, actions.py)
        2. Create ConfigMap with configuration files
        3. Create NemoGuardrails custom resource

        Args:
            request: Guardrail creation request

        Returns:
            GuardrailResponse with deployment details

        Raises:
            ValueError: If guardrail name is invalid or already exists
        """
        # Validate name
        if not self.k8s.validate_resource_name(request.name):
            raise ValueError(
                f"Invalid guardrail name '{request.name}'. "
                "Must be lowercase alphanumeric with hyphens, max 63 characters."
            )

        # Generate configuration files
        logger.info(f"Generating configuration for guardrail '{request.name}'")
        config_files = self.config_generator.generate_all_configs(request)

        # Save the original request as JSON for later reconstruction
        import json
        config_files["ui-config.json"] = json.dumps(request.model_dump(), indent=2)

        # Create ConfigMap
        configmap_name = f"nemo-config-{request.name}"
        logger.info(f"Creating ConfigMap '{configmap_name}'")

        configmap_labels = {
            "app": "nemo-guardrails-ui",
            "guardrail": request.name
        }

        try:
            self.k8s.create_configmap(configmap_name, config_files, labels=configmap_labels)
        except Exception as e:
            logger.error(f"Failed to create ConfigMap: {e}")
            raise ValueError(f"Failed to create ConfigMap: {e}")

        # Create NemoGuardrails CR
        logger.info(f"Creating NemoGuardrails CR '{request.name}'")

        nemo_cr = {
            "apiVersion": "trustyai.opendatahub.io/v1alpha1",
            "kind": "NemoGuardrails",
            "metadata": {
                "name": request.name,
                "labels": {
                    "app": "nemo-guardrails-ui"
                },
                "annotations": {
                    "security.opendatahub.io/enable-auth": "true"
                }
            },
            "spec": {
                "nemoConfigs": [
                    {
                        "name": request.name,
                        "configMaps": [configmap_name]
                    }
                ]
            }
        }

        # Add environment variables for API tokens and namespace
        env_vars = []

        # Add NAMESPACE env var if there are HF detector guardrails
        hf_detector_guardrails = [g for g in request.guardrails if g.type == "hf_detector"]
        if hf_detector_guardrails:
            env_vars.append({
                "name": "NAMESPACE",
                "valueFrom": {
                    "fieldRef": {
                        "fieldPath": "metadata.namespace"
                    }
                }
            })

        # Add main model API token if provided
        if request.llm.api_key_secret:
            env_vars.append({
                "name": "GUARDRAILS_API_TOKEN_MAIN",
                "valueFrom": {
                    "secretKeyRef": {
                        "name": "guardrails-api-token-main",
                        "key": "token"
                    }
                }
            })

        # Add self-check model tokens
        for guardrail in request.guardrails:
            if guardrail.type == "self_check" and guardrail.self_check_config:
                if guardrail.self_check_config.api_token:
                    model_type = "self_check_input" if guardrail.position == "input" else "self_check_output"
                    env_var_name = f"GUARDRAILS_API_TOKEN_{model_type.upper()}"
                    secret_name = f"guardrails-api-token-{model_type.lower()}"

                    env_vars.append({
                        "name": env_var_name,
                        "valueFrom": {
                            "secretKeyRef": {
                                "name": secret_name,
                                "key": "token"
                            }
                        }
                    })

        # Add env vars to CR if any exist
        if env_vars:
            nemo_cr["spec"]["env"] = env_vars

        try:
            self.k8s.create_custom_resource(
                group="trustyai.opendatahub.io",
                version="v1alpha1",
                plural="nemoguardrails",
                body=nemo_cr
            )
        except Exception as e:
            logger.error(f"Failed to create NemoGuardrails CR: {e}")
            # Clean up ConfigMap on failure
            try:
                self.k8s.delete_configmap(configmap_name)
            except:
                pass
            raise ValueError(f"Failed to create NemoGuardrails CR: {e}")

        # Return response
        return GuardrailResponse(
            name=request.name,
            description=request.description,
            status="Pending",
            endpoint=None,  # Will be populated once deployed
            llm=request.llm,
            guardrails=request.guardrails,
            flow=request.flow,
            created_at=datetime.utcnow().isoformat()
        )

    def get_guardrail(self, name: str) -> Optional[GuardrailResponse]:
        """
        Get details of a specific guardrail deployment.

        Args:
            name: Guardrail name

        Returns:
            GuardrailResponse or None if not found
        """
        try:
            # Get NemoGuardrails CR
            cr = self.k8s.get_custom_resource(
                group="trustyai.opendatahub.io",
                version="v1alpha1",
                plural="nemoguardrails",
                name=name
            )

            if not cr:
                return None

            # Extract status and endpoint
            cr_status = cr.get("status", {})
            phase = cr_status.get("phase", "Unknown")
            conditions = cr_status.get("conditions", [])

            # Check if deployment is truly ready (all conditions must be True)
            deployment_ready = False
            if phase == "Ready" and conditions:
                # Check that DeploymentReady condition exists and is True
                deployment_condition = next(
                    (c for c in conditions if c.get("type") == "DeploymentReady"),
                    None
                )
                if deployment_condition and deployment_condition.get("status") == "True":
                    # Verify the actual deployment has ready replicas
                    try:
                        deployments = self.k8s.list_deployments(
                            label_selector=f"app.kubernetes.io/name={name}"
                        )
                        if deployments:
                            deployment = deployments[0]
                            desired = deployment.get("spec", {}).get("replicas", 0)
                            ready = deployment.get("status", {}).get("readyReplicas", 0)
                            deployment_ready = (ready > 0 and ready == desired)
                    except Exception as e:
                        logger.warning(f"Could not verify deployment readiness for '{name}': {e}")

            # Map to user-friendly status
            if deployment_ready:
                status = "Running"
            elif phase in ["Failed", "Error"]:
                status = "Failed"
            else:
                status = "Pending"

            # Construct endpoint from service name
            # NemoGuardrails operator creates a Service with the same name as the CR
            namespace = self.k8s.namespace
            endpoint = f"https://{name}.{namespace}.svc.cluster.local"

            # Try to load saved config from ConfigMap
            configmap_name = f"nemo-config-{name}"
            saved_llm = None
            saved_guardrails = []
            saved_description = None
            saved_flow = None

            try:
                cm = self.k8s.get_configmap(configmap_name)
                if cm and "ui-config.json" in cm.get("data", {}):
                    import json
                    ui_config = json.loads(cm["data"]["ui-config.json"])
                    saved_description = ui_config.get("description")
                    saved_llm = ui_config.get("llm")
                    saved_guardrails = ui_config.get("guardrails", [])
                    saved_flow = ui_config.get("flow")
            except Exception as e:
                logger.warning(f"Could not load ui-config.json for '{name}': {e}")

            # Build response
            return GuardrailResponse(
                name=name,
                description=saved_description or cr.get("metadata", {}).get("annotations", {}).get("description"),
                status=status,
                endpoint=endpoint,
                llm=LLMConfig(**saved_llm) if saved_llm else LLMConfig(
                    name=name,
                    endpoint="",
                    model_name="",
                    api_key_secret=None
                ),
                guardrails=saved_guardrails,
                flow=saved_flow,
                created_at=cr["metadata"].get("creationTimestamp")
            )

        except Exception as e:
            logger.error(f"Failed to get guardrail '{name}': {e}")
            return None

    def list_guardrails(self) -> GuardrailListResponse:
        """
        List all guardrail deployments.

        Returns:
            GuardrailListResponse with list of guardrails
        """
        try:
            # List NemoGuardrails CRs with our label
            logger.info("Listing NemoGuardrails CRs with label 'app=nemo-guardrails-ui'")
            crs = self.k8s.list_custom_resources(
                group="trustyai.opendatahub.io",
                version="v1alpha1",
                plural="nemoguardrails",
                label_selector="app=nemo-guardrails-ui"
            )

            logger.info(f"Found {len(crs)} NemoGuardrails CRs")
            logger.debug(f"Raw CRs response: {crs}")

            items = []
            for cr in crs:
                name = cr["metadata"]["name"]

                # Determine actual status from CR status
                cr_status = cr.get("status", {})
                phase = cr_status.get("phase", "Unknown")
                conditions = cr_status.get("conditions", [])

                # Check if deployment is truly ready (all conditions must be True)
                deployment_ready = False
                if phase == "Ready" and conditions:
                    # Check that DeploymentReady condition exists and is True
                    deployment_condition = next(
                        (c for c in conditions if c.get("type") == "DeploymentReady"),
                        None
                    )
                    if deployment_condition and deployment_condition.get("status") == "True":
                        # Verify the actual deployment has ready replicas
                        try:
                            deployments = self.k8s.list_deployments(
                                label_selector=f"app.kubernetes.io/name={name}"
                            )
                            if deployments:
                                deployment = deployments[0]
                                desired = deployment.get("spec", {}).get("replicas", 0)
                                ready = deployment.get("status", {}).get("readyReplicas", 0)
                                deployment_ready = (ready > 0 and ready == desired)
                        except Exception as e:
                            logger.warning(f"Could not verify deployment readiness for '{name}': {e}")

                # Map to user-friendly status
                if deployment_ready:
                    status = "Running"
                elif phase in ["Failed", "Error"]:
                    status = "Failed"
                else:
                    status = "Pending"

                # Construct endpoint from service name
                namespace = self.k8s.namespace
                endpoint = f"https://{name}.{namespace}.svc.cluster.local"

                # Try to load saved config from ConfigMap
                configmap_name = f"nemo-config-{name}"
                saved_llm = None
                saved_guardrails = []
                saved_description = None

                try:
                    cm = self.k8s.get_configmap(configmap_name)
                    if cm and "ui-config.json" in cm.get("data", {}):
                        import json
                        ui_config = json.loads(cm["data"]["ui-config.json"])
                        saved_description = ui_config.get("description")
                        saved_llm = ui_config.get("llm")
                        saved_guardrails = ui_config.get("guardrails", [])
                        logger.debug(f"Loaded {len(saved_guardrails)} guardrails from ConfigMap for '{name}'")
                except Exception as e:
                    logger.warning(f"Could not load ui-config.json for '{name}': {e}")

                logger.info(f"Processing guardrail '{name}' - status: {status}, endpoint: {endpoint}")

                items.append(GuardrailResponse(
                    name=name,
                    description=saved_description or cr.get("metadata", {}).get("annotations", {}).get("description"),
                    status=status,
                    endpoint=endpoint,
                    llm=LLMConfig(**saved_llm) if saved_llm else LLMConfig(
                        name=name,
                        endpoint="",
                        model_name="",
                        api_key_secret=None
                    ),
                    guardrails=saved_guardrails,
                    created_at=cr["metadata"].get("creationTimestamp")
                ))

            logger.info(f"Returning {len(items)} guardrails")
            return GuardrailListResponse(items=items, total=len(items))

        except Exception as e:
            logger.error(f"Failed to list guardrails: {e}", exc_info=True)
            return GuardrailListResponse(items=[], total=0)

    def delete_guardrail(self, name: str) -> bool:
        """
        Delete a guardrail deployment.

        Removes both the NemoGuardrails CR and associated ConfigMap.

        Args:
            name: Guardrail name

        Returns:
            True if successful, False otherwise
        """
        success = True

        try:
            # Expected ConfigMap name based on naming convention
            expected_configmap_name = f"nemo-config-{name}"

            # Try to delete ConfigMap by expected name first
            try:
                logger.info(f"Attempting to delete ConfigMap '{expected_configmap_name}'")
                self.k8s.delete_configmap(expected_configmap_name)
                logger.info(f"Successfully deleted ConfigMap '{expected_configmap_name}'")
            except Exception as cm_err:
                logger.warning(f"Could not delete ConfigMap by expected name: {cm_err}")

                # Try to find ConfigMap by label
                try:
                    configmaps = self.k8s.list_configmaps(label_selector=f"guardrail={name}")
                    for cm in configmaps:
                        cm_name = cm["metadata"]["name"]
                        logger.info(f"Deleting ConfigMap '{cm_name}' (found by label)")
                        self.k8s.delete_configmap(cm_name)
                except Exception as label_err:
                    logger.error(f"Failed to delete ConfigMap by label: {label_err}")
                    success = False

            # Delete NemoGuardrails CR
            try:
                logger.info(f"Deleting NemoGuardrails CR '{name}'")
                self.k8s.delete_custom_resource(
                    group="trustyai.opendatahub.io",
                    version="v1alpha1",
                    plural="nemoguardrails",
                    name=name
                )
                logger.info(f"Successfully deleted NemoGuardrails CR '{name}'")
            except Exception as cr_err:
                logger.error(f"Failed to delete NemoGuardrails CR '{name}': {cr_err}")
                success = False

            return success

        except Exception as e:
            logger.error(f"Failed to delete guardrail '{name}': {e}")
            return False
