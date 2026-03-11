import React, { useState, useEffect } from 'react'
import {
  Modal,
  ModalVariant,
  Button,
  Form,
  FormGroup,
  FormSelect,
  FormSelectOption,
  TextInput,
  HelperText,
  HelperTextItem,
  Alert,
} from '@patternfly/react-core'
import { useGuardrailContext } from '@/contexts/GuardrailContext'
import { llmsApi, LLMDiscoveryResponse } from '@/api/llms'

interface ModelSelectorModalProps {
  isOpen: boolean
  onClose: () => void
}

const ModelSelectorModal: React.FC<ModelSelectorModalProps> = ({ isOpen, onClose }) => {
  const context = useGuardrailContext()
  const [llms, setLlms] = useState<LLMDiscoveryResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedLLM, setSelectedLLM] = useState<string>(
    context.llmConfig?.name || ''
  )
  const [apiToken, setApiToken] = useState<string>(
    context.llmConfig?.api_token || ''
  )

  useEffect(() => {
    if (isOpen) {
      loadLLMs()
    }
  }, [isOpen])

  const loadLLMs = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await llmsApi.list()
      setLlms(data)
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to load LLMs')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = () => {
    const llm = llms.find((l) => l.name === selectedLLM)
    if (!llm) {
      alert('Please select an LLM')
      return
    }

    context.setLLMConfig({
      name: llm.name,
      endpoint: llm.endpoint,
      model_name: llm.model_name,
      api_token: apiToken || undefined,
    })

    onClose()
  }

  return (
    <Modal
      variant={ModalVariant.medium}
      title="Select LLM Model"
      isOpen={isOpen}
      onClose={onClose}
      actions={[
        <Button
          key="save"
          variant="primary"
          onClick={handleSave}
          isDisabled={!selectedLLM || loading}
        >
          Select Model
        </Button>,
        <Button key="cancel" variant="link" onClick={onClose}>
          Cancel
        </Button>,
      ]}
    >
      {error && (
        <Alert
          variant="danger"
          title="Error"
          isInline
          style={{ marginBottom: '16px' }}
        >
          {error}
        </Alert>
      )}

      <Form>
        <FormGroup label="Available LLMs" isRequired fieldId="llm">
          <FormSelect
            id="llm"
            value={selectedLLM}
            onChange={(_event, value) => setSelectedLLM(value as string)}
            isDisabled={loading}
          >
            <FormSelectOption value="" label="Select an LLM" isPlaceholder />
            {llms.map((llm) => (
              <FormSelectOption
                key={llm.name}
                value={llm.name}
                label={`${llm.name} - ${llm.model_name} (${llm.source})`}
              />
            ))}
          </FormSelect>
          <HelperText>
            <HelperTextItem>
              {loading
                ? 'Loading LLMs...'
                : llms.length === 0
                ? 'No LLMs found. Add an LLM first.'
                : `${llms.length} LLMs available`}
            </HelperTextItem>
          </HelperText>
        </FormGroup>

        {selectedLLM && (
          <>
            <FormGroup label="Endpoint" fieldId="endpoint">
              <div style={{ padding: '8px', background: '#f5f5f5', fontFamily: 'monospace', fontSize: '0.9em' }}>
                {llms.find((l) => l.name === selectedLLM)?.endpoint || 'N/A'}
              </div>
            </FormGroup>

            <FormGroup label="Model Name" fieldId="model-name">
              <div style={{ padding: '8px', background: '#f5f5f5', fontFamily: 'monospace', fontSize: '0.9em' }}>
                {llms.find((l) => l.name === selectedLLM)?.model_name || 'N/A'}
              </div>
            </FormGroup>

            <FormGroup label="API Token (Optional)" fieldId="api-token">
              <TextInput
                id="api-token"
                type="password"
                value={apiToken}
                onChange={(_event, value) => setApiToken(value)}
                placeholder="Enter API token if required"
              />
              <HelperText>
                <HelperTextItem>
                  If your LLM requires authentication, enter the API token here. It will be stored in a Kubernetes secret.
                </HelperTextItem>
              </HelperText>
            </FormGroup>
          </>
        )}
      </Form>
    </Modal>
  )
}

export default ModelSelectorModal
