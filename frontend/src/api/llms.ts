import apiClient from './client'

export interface LLMDiscoveryResponse {
  name: string
  source: 'auto' | 'manual'
  endpoint: string
  model_name: string
  status?: string
}

export interface LLMCreateRequest {
  name: string
  endpoint: string
  model_name: string
  api_key_secret?: string
}

export const llmsApi = {
  list: async () => {
    const response = await apiClient.get<LLMDiscoveryResponse[]>('/llms')
    return response.data
  },

  create: async (data: LLMCreateRequest) => {
    const response = await apiClient.post<LLMDiscoveryResponse>('/llms', data)
    return response.data
  },

  delete: async (name: string) => {
    await apiClient.delete(`/llms/${name}`)
  },
}
