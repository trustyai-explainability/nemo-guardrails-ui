import apiClient from './client'

export interface TestRequest {
  query: string
}

export interface GuardrailTestResult {
  name: string
  passed: boolean
  time_ms?: number
  reason?: string
}

export interface TestResponse {
  blocked: boolean
  response?: string
  guardrail_results: GuardrailTestResult[]
  total_time_ms?: number
  error?: string
}

export const testingApi = {
  test: async (guardrailName: string, data: TestRequest) => {
    const response = await apiClient.post<TestResponse>(
      `/testing/${guardrailName}/test`,
      data
    )
    return response.data
  },
}
