import apiClient from './client'

export interface GuardrailConfig {
  id: string
  type: 'presidio' | 'self_check' | 'hf_detector'
  position: 'input' | 'output'
  name: string
  order?: number  // Order in sequential flow (optional for backwards compatibility)
  presidio_config?: {
    entities: string[]
  }
  self_check_config?: {
    llm_endpoint: string
    model_name: string
    prompt?: string
    prompt_template?: string
    max_tokens?: number
    api_token?: string
  }
  hf_detector_config?: {
    detector_name: string
    detector_endpoint: string
    threshold: number
    block_on_detection: boolean
  }
}

export interface LLMConfig {
  name: string
  endpoint: string
  model_name: string
  api_key_secret?: string
  parameters?: Record<string, any>
}

export interface GuardrailCreateRequest {
  name: string
  description?: string
  llm: LLMConfig
  guardrails: GuardrailConfig[]
  flow?: Record<string, any>
}

export interface GuardrailResponse {
  name: string
  description?: string
  status: string
  endpoint?: string
  llm: LLMConfig
  guardrails: GuardrailConfig[]
  flow?: Record<string, any>
  created_at?: string
  updated_at?: string
}

export const guardrailsApi = {
  list: async () => {
    const response = await apiClient.get<{ items: GuardrailResponse[]; total: number }>(
      '/guardrails'
    )
    return response.data
  },

  get: async (name: string) => {
    const response = await apiClient.get<GuardrailResponse>(`/guardrails/${name}`)
    return response.data
  },

  create: async (data: GuardrailCreateRequest) => {
    const response = await apiClient.post<GuardrailResponse>('/guardrails', data)
    return response.data
  },

  delete: async (name: string) => {
    await apiClient.delete(`/guardrails/${name}`)
  },
}
