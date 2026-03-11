"""
YAML configuration generation utilities.

Provides helper functions for building config.yaml structures.
"""
from typing import Any


def build_self_check_prompt(
    prompt_text: str,
    max_tokens: int = 200
) -> dict[str, Any]:
    """
    Build self-check prompt configuration.

    Args:
        prompt_text: The prompt template text
        max_tokens: Maximum tokens for the response

    Returns:
        Prompt configuration dict
    """
    return {
        "task": "self_check_input",
        "content": prompt_text,
        "max_tokens": max_tokens
    }


def build_model_config(
    llm_name: str,
    endpoint: str,
    model_name: str
) -> dict[str, Any]:
    """
    Build model configuration.

    Args:
        llm_name: Friendly name for the LLM
        endpoint: OpenAI-compatible API endpoint
        model_name: Model identifier

    Returns:
        Model configuration dict
    """
    return {
        "name": llm_name,
        "type": "main",
        "engine": "openai",
        "parameters": {
            "openai_api_base": endpoint,
            "model_name": model_name
        }
    }


def build_sensitive_data_detection(
    input_entities: list[str] | None = None,
    output_entities: list[str] | None = None
) -> dict[str, Any]:
    """
    Build sensitive data detection configuration (Presidio).

    Args:
        input_entities: List of entities to detect on input
        output_entities: List of entities to detect on output

    Returns:
        Sensitive data detection configuration dict
    """
    config = {}

    if input_entities:
        config["input"] = {"entities": input_entities}

    if output_entities:
        config["output"] = {"entities": output_entities}

    return config
