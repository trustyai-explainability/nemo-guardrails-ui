"""
Colang code generation utilities for custom guardrails.

Generates Colang flow definitions for HuggingFace detector guardrails.
"""


def generate_hf_detector_flow(detector_name: str, flow_type: str = "input") -> str:
    """
    Generate Colang flow for HuggingFace detector.

    Args:
        detector_name: Name of the detector configuration
        flow_type: Either "input" or "output"

    Returns:
        Colang flow code as string
    """
    action_name = f"check_{detector_name}"
    flow_name = f"check {detector_name} on {flow_type}"

    flow = f'''define flow "{flow_name}"
  $result = execute {action_name}

  if $result.blocked == True
    bot refuse to respond
    stop
'''
    return flow


def generate_blocked_response_bot() -> str:
    """
    Generate Colang bot message for blocked requests.

    Returns:
        Colang bot definition as string
    """
    bot = '''define bot refuse to respond
  "I'm sorry, I can't respond to that request."
'''
    return bot


def generate_colang_file(hf_detectors: list[dict]) -> str:
    """
    Generate complete rails.co file content.

    Args:
        hf_detectors: List of HF detector configurations
            Each dict should have:
            - name: Detector configuration name
            - flow_type: "input" or "output"

    Returns:
        Complete Colang file content
    """
    sections = []

    # Add blocked response bot
    sections.append(generate_blocked_response_bot())

    # Add HF detector flows
    for detector in hf_detectors:
        flow = generate_hf_detector_flow(
            detector_name=detector["name"],
            flow_type=detector["flow_type"]
        )
        sections.append(flow)

    return "\n\n".join(sections)
