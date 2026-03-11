"""
Configuration generation service for NeMo Guardrails.

Generates config.yaml, rails.co, actions.py, and prompts.yml from UI flow.
"""
import yaml
from typing import Any

from app.models.guardrail import (
    GuardrailCreateRequest,
    GuardrailConfig,
    GuardrailPosition,
)
from app.utils.yaml_builder import (
    build_model_config,
    build_sensitive_data_detection,
    build_self_check_prompt
)
from app.utils.colang_builder import generate_colang_file
from app.utils.actions_builder import generate_actions_file


class ConfigGenerator:
    """Generates NeMo Guardrails configuration from UI flow."""

    def __init__(self):
        pass

    def generate_config_yaml(self, request: GuardrailCreateRequest) -> str:
        """
        Generate config.yaml content from guardrail request.

        Args:
            request: Guardrail creation request from UI

        Returns:
            YAML configuration as string
        """
        config = {}

        # Add models configuration
        if request.llm:
            config["models"] = [
                build_model_config(
                    llm_name=request.llm.name,
                    endpoint=request.llm.endpoint,
                    model_name=request.llm.model_name
                )
            ]

        # Build rails configuration
        rails_config = {
            "input": {"flows": []},
            "output": {"flows": []},
            "config": {}
        }

        # Process guardrails by position
        # IMPORTANT: Sort by order field to preserve sequential flow
        presidio_input_entities = []
        presidio_output_entities = []
        self_check_prompts = []

        # Sort guardrails by order field (default to 0 if not set)
        sorted_guardrails = sorted(request.guardrails, key=lambda g: getattr(g, 'order', 0))

        for guardrail in sorted_guardrails:
            # Check guardrail position
            is_input = guardrail.position == GuardrailPosition.INPUT
            is_output = guardrail.position == GuardrailPosition.OUTPUT

            # Process Presidio guardrails
            if guardrail.presidio_config:
                entities = [e.value for e in guardrail.presidio_config.entities]

                if is_input:
                    presidio_input_entities.extend(entities)
                    if "detect sensitive data on input" not in rails_config["input"]["flows"]:
                        rails_config["input"]["flows"].append("detect sensitive data on input")

                if is_output:
                    presidio_output_entities.extend(entities)
                    if "detect sensitive data on output" not in rails_config["output"]["flows"]:
                        rails_config["output"]["flows"].append("detect sensitive data on output")

            # Process Self-Check guardrails
            elif guardrail.self_check_config:
                if is_input and "self check input" not in rails_config["input"]["flows"]:
                    rails_config["input"]["flows"].append("self check input")

                if is_output and "self check output" not in rails_config["output"]["flows"]:
                    rails_config["output"]["flows"].append("self check output")

                # Add self-check prompt (use custom prompt or template)
                prompt_text = guardrail.self_check_config.prompt or guardrail.self_check_config.prompt_template or ""
                prompt_config = build_self_check_prompt(
                    prompt_text=prompt_text,
                    max_tokens=guardrail.self_check_config.max_tokens
                )
                self_check_prompts.append(prompt_config)

            # Process HF Detector guardrails
            elif guardrail.hf_detector_config:
                flow_type = "input" if is_input else "output"
                flow_name = f"check {guardrail.name} on {flow_type}"

                if is_input and flow_name not in rails_config["input"]["flows"]:
                    rails_config["input"]["flows"].append(flow_name)

                if is_output and flow_name not in rails_config["output"]["flows"]:
                    rails_config["output"]["flows"].append(flow_name)

        # Add Presidio configuration if entities were found
        if presidio_input_entities or presidio_output_entities:
            rails_config["config"]["sensitive_data_detection"] = build_sensitive_data_detection(
                input_entities=list(set(presidio_input_entities)) if presidio_input_entities else None,
                output_entities=list(set(presidio_output_entities)) if presidio_output_entities else None
            )

        # Add rails to config
        config["rails"] = rails_config

        # Add prompts if self-check is used
        if self_check_prompts:
            config["prompts"] = self_check_prompts

        return yaml.dump(config, default_flow_style=False, sort_keys=False)

    def generate_rails_co(self, request: GuardrailCreateRequest) -> str | None:
        """
        Generate rails.co (Colang) content for custom HF detectors.

        Args:
            request: Guardrail creation request from UI

        Returns:
            Colang code as string, or None if no HF detectors
        """
        hf_detectors = []

        # Collect HF detectors from all guardrails
        for guardrail in request.guardrails:
            if guardrail.hf_detector_config:
                flow_type = "input" if guardrail.position == GuardrailPosition.INPUT else "output"
                hf_detectors.append({
                    "name": guardrail.name,
                    "flow_type": flow_type
                })

        if not hf_detectors:
            return None

        return generate_colang_file(hf_detectors)

    def generate_actions_py(self, request: GuardrailCreateRequest) -> str | None:
        """
        Generate actions.py content for custom HF detectors.

        Args:
            request: Guardrail creation request from UI

        Returns:
            Python actions code as string, or None if no HF detectors
        """
        hf_detectors = []

        # Collect HF detectors from all guardrails
        for guardrail in request.guardrails:
            if guardrail.hf_detector_config:
                hf_detectors.append({
                    "name": guardrail.name,
                    "endpoint": guardrail.hf_detector_config.detector_endpoint,
                    "threshold": guardrail.hf_detector_config.threshold
                })

        if not hf_detectors:
            return None

        return generate_actions_file(hf_detectors)

    def generate_all_configs(self, request: GuardrailCreateRequest) -> dict[str, str]:
        """
        Generate all configuration files for a guardrail.

        Args:
            request: Guardrail creation request from UI

        Returns:
            Dict mapping filename to content:
            - config.yaml: Main configuration (always present)
            - rails.co: Colang flows (always present, may be empty)
            - actions.py: Python actions (optional, for HF detectors)
        """
        configs = {}

        # Always generate config.yaml
        configs["config.yaml"] = self.generate_config_yaml(request)

        # Always generate rails.co (even if empty)
        rails_co = self.generate_rails_co(request)
        configs["rails.co"] = rails_co if rails_co else ""

        # Generate actions.py if HF detectors present
        actions_py = self.generate_actions_py(request)
        if actions_py:
            configs["actions.py"] = actions_py

        return configs
