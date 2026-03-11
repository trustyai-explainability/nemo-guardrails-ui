import React, { useState, useEffect } from 'react'
import {
  PageSection,
  Title,
  Card,
  CardBody,
  Button,
  Modal,
  ModalVariant,
  Form,
  FormGroup,
  TextInput,
  Alert,
  AlertActionCloseButton,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
  HelperText,
  HelperTextItem,
} from '@patternfly/react-core'
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table'
import { PlusCircleIcon } from '@patternfly/react-icons'
import { llmsApi, LLMDiscoveryResponse, LLMCreateRequest } from '@/api/llms'

const LLMsView: React.FC = () => {
  const [llms, setLlms] = useState<LLMDiscoveryResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [formData, setFormData] = useState<LLMCreateRequest>({
    name: '',
    endpoint: '',
    model_name: '',
    api_key_secret: '',
  })
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    loadLLMs()
  }, [])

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

  const handleAddLLM = async () => {
    try {
      setSubmitting(true)
      setError(null)
      await llmsApi.create(formData)
      setIsAddModalOpen(false)
      setFormData({ name: '', endpoint: '', model_name: '', api_key_secret: '' })
      loadLLMs()
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to add LLM')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteLLM = async (name: string) => {
    if (!confirm(`Delete LLM "${name}"?`)) return

    try {
      setError(null)
      await llmsApi.delete(name)
      loadLLMs()
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to delete LLM')
    }
  }

  const getStatusBadgeColor = (status?: string) => {
    switch (status) {
      case 'Running':
        return 'green'
      case 'Pending':
        return 'orange'
      case 'Configured':
        return 'blue'
      default:
        return 'grey'
    }
  }

  return (
    <PageSection>
      <Title headingLevel="h1" size="2xl">
        LLM Management
      </Title>
      <p style={{ marginTop: '8px', marginBottom: '16px' }}>
        Manage language models for guardrail configurations. Auto-discovered LLMs are detected from InferenceServices.
      </p>

      {error && (
        <Alert
          variant="danger"
          title="Error"
          isInline
          style={{ marginBottom: '16px' }}
          actionClose={<AlertActionCloseButton onClose={() => setError(null)} />}
        >
          {error}
        </Alert>
      )}

      <Card>
        <CardBody>
          <Toolbar>
            <ToolbarContent>
              <ToolbarItem>
                <Button
                  variant="primary"
                  icon={<PlusCircleIcon />}
                  onClick={() => setIsAddModalOpen(true)}
                >
                  Add Manual LLM
                </Button>
              </ToolbarItem>
              <ToolbarItem variant="separator" />
              <ToolbarItem>
                <Button variant="secondary" onClick={loadLLMs} isLoading={loading}>
                  Refresh
                </Button>
              </ToolbarItem>
            </ToolbarContent>
          </Toolbar>

          <Table variant="compact" aria-label="LLMs table">
            <Thead>
              <Tr>
                <Th>Name</Th>
                <Th>Source</Th>
                <Th>Endpoint</Th>
                <Th>Model Name</Th>
                <Th>Status</Th>
                <Th>Actions</Th>
              </Tr>
            </Thead>
            <Tbody>
              {loading && llms.length === 0 ? (
                <Tr>
                  <Td colSpan={6} style={{ textAlign: 'center' }}>
                    Loading...
                  </Td>
                </Tr>
              ) : llms.length === 0 ? (
                <Tr>
                  <Td colSpan={6} style={{ textAlign: 'center' }}>
                    No LLMs found. Add a manual LLM or deploy an InferenceService.
                  </Td>
                </Tr>
              ) : (
                llms.map((llm) => (
                  <Tr key={llm.name}>
                    <Td>{llm.name}</Td>
                    <Td>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.85em',
                          backgroundColor: llm.source === 'auto' ? '#e7f1ff' : '#fff4e5',
                          color: llm.source === 'auto' ? '#004080' : '#795600',
                        }}
                      >
                        {llm.source === 'auto' ? 'Auto-detected' : 'Manual'}
                      </span>
                    </Td>
                    <Td style={{ fontSize: '0.85em', fontFamily: 'monospace' }}>
                      {llm.endpoint}
                    </Td>
                    <Td>{llm.model_name}</Td>
                    <Td>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.85em',
                          backgroundColor:
                            getStatusBadgeColor(llm.status) === 'green'
                              ? '#e7f6e7'
                              : getStatusBadgeColor(llm.status) === 'orange'
                              ? '#fff4e5'
                              : '#e7f1ff',
                          color:
                            getStatusBadgeColor(llm.status) === 'green'
                              ? '#1e4620'
                              : getStatusBadgeColor(llm.status) === 'orange'
                              ? '#795600'
                              : '#004080',
                        }}
                      >
                        {llm.status}
                      </span>
                    </Td>
                    <Td>
                      {llm.source === 'manual' && (
                        <Button
                          variant="link"
                          isDanger
                          onClick={() => handleDeleteLLM(llm.name)}
                        >
                          Delete
                        </Button>
                      )}
                    </Td>
                  </Tr>
                ))
              )}
            </Tbody>
          </Table>
        </CardBody>
      </Card>

      <Modal
        variant={ModalVariant.medium}
        title="Add Manual LLM"
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        actions={[
          <Button
            key="add"
            variant="primary"
            onClick={handleAddLLM}
            isLoading={submitting}
            isDisabled={!formData.name || !formData.endpoint || !formData.model_name}
          >
            Add LLM
          </Button>,
          <Button key="cancel" variant="link" onClick={() => setIsAddModalOpen(false)}>
            Cancel
          </Button>,
        ]}
      >
        <Form>
          <FormGroup label="Name" isRequired fieldId="name">
            <TextInput
              isRequired
              id="name"
              value={formData.name}
              onChange={(_event, value) => setFormData({ ...formData, name: value })}
              placeholder="my-llm"
            />
          </FormGroup>

          <FormGroup label="Endpoint" isRequired fieldId="endpoint">
            <TextInput
              isRequired
              id="endpoint"
              value={formData.endpoint}
              onChange={(_event, value) => setFormData({ ...formData, endpoint: value })}
              placeholder="http://llm-service:8000/v1"
            />
            <HelperText>
              <HelperTextItem>
                OpenAI-compatible API endpoint (e.g., http://vllm-service:8000/v1)
              </HelperTextItem>
            </HelperText>
          </FormGroup>

          <FormGroup label="Model Name" isRequired fieldId="model_name">
            <TextInput
              isRequired
              id="model_name"
              value={formData.model_name}
              onChange={(_event, value) => setFormData({ ...formData, model_name: value })}
              placeholder="meta-llama/Llama-2-7b-chat-hf"
            />
          </FormGroup>

          <FormGroup label="API Key Secret (optional)" fieldId="api_key_secret">
            <TextInput
              id="api_key_secret"
              value={formData.api_key_secret}
              onChange={(_event, value) =>
                setFormData({ ...formData, api_key_secret: value })
              }
              placeholder="llm-api-key-secret"
            />
            <HelperText>
              <HelperTextItem>
                Name of Kubernetes secret containing API key
              </HelperTextItem>
            </HelperText>
          </FormGroup>
        </Form>
      </Modal>
    </PageSection>
  )
}

export default LLMsView
