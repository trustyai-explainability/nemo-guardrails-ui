"""
Guardrail models
UI-specific models that wrap NeMo Guardrails models
"""
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any, Literal
from enum import Enum


# Enums
class GuardrailType(str, Enum):
    """Types of guardrails"""
    PRESIDIO = "presidio"
    SELF_CHECK = "self_check"
    HF_DETECTOR = "hf_detector"


class GuardrailPosition(str, Enum):
    """Position of guardrail in the flow"""
    INPUT = "input"
    OUTPUT = "output"


class PresidioEntity(str, Enum):
    """Presidio PII entity types"""
    EMAIL_ADDRESS = "EMAIL_ADDRESS"
    PHONE_NUMBER = "PHONE_NUMBER"
    PERSON = "PERSON"
    LOCATION = "LOCATION"
    CREDIT_CARD = "CREDIT_CARD"
    US_SSN = "US_SSN"
    IP_ADDRESS = "IP_ADDRESS"
    IBAN_CODE = "IBAN_CODE"
    URL = "URL"
    MEDICAL_LICENSE = "MEDICAL_LICENSE"
    US_DRIVER_LICENSE = "US_DRIVER_LICENSE"
    US_PASSPORT = "US_PASSPORT"
    DATE_TIME = "DATE_TIME"


# Configuration models
class PresidioConfig(BaseModel):
    """Presidio PII detection configuration"""
    entities: List[PresidioEntity] = Field(..., description="List of PII entities to detect")


class SelfCheckConfig(BaseModel):
    """Self-check guardrail configuration"""
    llm_endpoint: str = Field(..., description="LLM endpoint URL for self-check")
    model_name: str = Field(..., description="Model name")
    prompt: Optional[str] = Field(None, description="Custom prompt for self-check")
    prompt_template: Optional[str] = Field(None, description="Prompt template name (if using predefined)")
    max_tokens: int = Field(200, description="Max tokens for self-check response")
    api_token: Optional[str] = Field(None, description="API token for self-check LLM")


class HFDetectorConfig(BaseModel):
    """HuggingFace detector configuration (custom, not in NeMo)"""
    detector_name: str = Field(..., description="Name of deployed detector")
    detector_endpoint: str = Field(..., description="Detector inference endpoint URL")
    threshold: float = Field(0.5, description="Detection threshold (0.0-1.0)", ge=0.0, le=1.0)
    block_on_detection: bool = Field(True, description="Whether to block on detection")


# Guardrail model
class GuardrailConfig(BaseModel):
    """Single guardrail configuration"""
    id: str = Field(..., description="Unique ID for this guardrail in the flow")
    type: GuardrailType = Field(..., description="Type of guardrail")
    position: GuardrailPosition = Field(..., description="Input or output guardrail")
    name: str = Field(..., description="Display name")
    order: int = Field(0, description="Order in the sequential flow")

    # Type-specific configs (only one should be set based on type)
    presidio_config: Optional[PresidioConfig] = None
    self_check_config: Optional[SelfCheckConfig] = None
    hf_detector_config: Optional[HFDetectorConfig] = None


# Flow models (React Flow compatible)
class FlowNodeData(BaseModel):
    """Data for a flow node"""
    label: str
    type: Literal["input", "output", "model", "guardrail"]
    config: Optional[Dict[str, Any]] = None


class FlowNode(BaseModel):
    """Flow node (React Flow format)"""
    id: str
    type: str
    position: Dict[str, float]
    data: FlowNodeData


class FlowEdge(BaseModel):
    """Flow edge (React Flow format)"""
    id: str
    source: str
    target: str
    type: Optional[str] = "default"


# LLM model
class LLMConfig(BaseModel):
    """LLM configuration"""
    name: str = Field(..., description="Display name for the LLM")
    endpoint: str = Field(..., description="OpenAI-compatible API endpoint")
    model_name: str = Field(..., description="Model name")
    api_key_secret: Optional[str] = Field(None, description="Secret name containing API key")
    parameters: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Additional model parameters")


# Main request/response models
class GuardrailCreateRequest(BaseModel):
    """Request to create a guardrail deployment"""
    name: str = Field(..., description="Name of the guardrail deployment (DNS-1123 compliant)")
    description: Optional[str] = Field(None, description="Description of the guardrail")
    llm: LLMConfig = Field(..., description="Main LLM configuration")
    guardrails: List[GuardrailConfig] = Field(..., description="List of guardrail configurations")

    # Flow graph for UI visualization
    flow: Optional[Dict[str, Any]] = Field(None, description="React Flow graph data")


class GuardrailResponse(BaseModel):
    """Response for deployed guardrail"""
    name: str
    description: Optional[str] = None
    status: str = Field(..., description="Deployment status (Running/Pending/Failed)")
    endpoint: Optional[str] = Field(None, description="Guardrail endpoint URL")
    llm: LLMConfig
    guardrails: List[GuardrailConfig]
    flow: Optional[Dict[str, Any]] = None
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class GuardrailListResponse(BaseModel):
    """List of deployed guardrails"""
    items: List[GuardrailResponse]
    total: int


# Detector models
class HFDetectorDeployRequest(BaseModel):
    """Request to deploy a HuggingFace detector"""
    name: str = Field(..., description="Name for the detector deployment (DNS-1123 compliant)")
    hf_repo: str = Field(..., description="HuggingFace model repository (e.g., 'protectai/deberta-v3-base-prompt-injection-v2')")
    hf_revision: Optional[str] = Field("main", description="HuggingFace model revision/branch")
    resources: Optional[Dict[str, Any]] = Field(None, description="Resource requests/limits")


class DetectorResponse(BaseModel):
    """Response for deployed detector"""
    name: str
    hf_repo: str
    status: str
    endpoint: Optional[str] = None
    created_at: Optional[str] = None


# LLM discovery models
class LLMDiscoveryResponse(BaseModel):
    """Response for discovered LLM"""
    name: str
    source: Literal["auto", "manual"] = Field(..., description="How the LLM was added")
    endpoint: str
    model_name: str
    status: Optional[str] = None


class LLMCreateRequest(BaseModel):
    """Request to manually add an LLM"""
    name: str = Field(..., description="Display name")
    endpoint: str = Field(..., description="OpenAI-compatible endpoint URL")
    model_name: str = Field(..., description="Model name")
    api_key_secret: Optional[str] = Field(None, description="Secret name for API key")


# Testing models
class TestRequest(BaseModel):
    """Request to test a guardrail"""
    query: str = Field(..., description="Test query/input")


class GuardrailTestResult(BaseModel):
    """Result for a single guardrail in test"""
    name: str
    passed: bool
    time_ms: Optional[float] = None
    reason: Optional[str] = None


class TestResponse(BaseModel):
    """Response from guardrail test"""
    blocked: bool = Field(..., description="Whether the request was blocked")
    response: Optional[str] = Field(None, description="LLM response (if not blocked)")
    guardrail_results: List[GuardrailTestResult] = Field(default_factory=list)
    total_time_ms: Optional[float] = None
    error: Optional[str] = None


# Detector testing models
class DetectorTestRequest(BaseModel):
    """Request to test a detector"""
    query: str = Field(..., description="Text to test against the detector")


class DetectorDetection(BaseModel):
    """Single detection result"""
    detection_type: Optional[str] = None
    score: Optional[float] = None
    text: Optional[str] = None
    start: Optional[int] = None
    end: Optional[int] = None


class DetectorTestResponse(BaseModel):
    """Response from detector test"""
    detections: List[DetectorDetection] = Field(default_factory=list)
    raw_response: Any = Field(None, description="Raw response from detector")
