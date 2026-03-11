import apiClient from './client'

export interface DetectorResponse {
  name: string
  hf_repo: string
  status: string
  endpoint?: string
  created_at?: string
}

export interface HFDetectorDeployRequest {
  name: string
  hf_repo: string
  hf_revision?: string
  safe_labels?: number[]
  resources?: Record<string, any>
}

export interface HFModelConfig {
  id2label?: Record<string, string>
  label2id?: Record<string, number>
}

export interface DetectorTestRequest {
  query: string
}

export interface DetectorDetection {
  detection_type?: string
  score?: number
  text?: string
  start?: number
  end?: number
}

export interface DetectorTestResponse {
  detections: DetectorDetection[]
  raw_response: any
}

export const detectorsApi = {
  list: async () => {
    const response = await apiClient.get<DetectorResponse[]>('/detectors')
    return response.data
  },

  create: async (data: HFDetectorDeployRequest) => {
    const response = await apiClient.post<DetectorResponse>('/detectors', data)
    return response.data
  },

  get: async (name: string) => {
    const response = await apiClient.get<DetectorResponse>(`/detectors/${name}`)
    return response.data
  },

  delete: async (name: string) => {
    await apiClient.delete(`/detectors/${name}`)
  },

  test: async (name: string, query: string): Promise<DetectorTestResponse> => {
    const response = await apiClient.post<DetectorTestResponse>(`/detectors/${name}/test`, { query })
    return response.data
  },

  getModelConfig: async (hfRepo: string): Promise<HFModelConfig> => {
    // Fetch model config from HuggingFace
    const configUrl = `https://huggingface.co/${hfRepo}/raw/main/config.json`
    const response = await fetch(configUrl)
    if (!response.ok) {
      throw new Error(`Failed to fetch model config: ${response.statusText}`)
    }
    const config = await response.json()
    return {
      id2label: config.id2label,
      label2id: config.label2id,
    }
  },
}
