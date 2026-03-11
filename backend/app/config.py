"""
Application configuration using pydantic-settings
"""
from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    """Application settings"""

    # Application
    APP_NAME: str = "NeMo Guardrails UI"
    DEBUG: bool = False

    # CORS
    CORS_ORIGINS: List[str] = ["http://localhost:3000", "http://localhost:8080"]

    # Kubernetes
    K8S_NAMESPACE: str = "default"
    K8S_IN_CLUSTER: bool = False  # Set to False for local development

    # NeMo Guardrails
    NEMO_CONFIG_PREFIX: str = "nemo-config-"
    NEMO_CR_GROUP: str = "trustyai.opendatahub.io"
    NEMO_CR_VERSION: str = "v1alpha1"
    NEMO_CR_PLURAL: str = "nemoguardrails"

    # KServe
    KSERVE_GROUP: str = "serving.kserve.io"
    KSERVE_VERSION: str = "v1beta1"
    INFERENCESERVICE_PLURAL: str = "inferenceservices"
    SERVINGRUNTIME_PLURAL: str = "servingruntimes"

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
