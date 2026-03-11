import React, { useState, useEffect } from 'react'
import {
  Button,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
  Modal,
  ModalVariant,
  Form,
  FormGroup,
  TextArea,
  Alert,
  AlertActionCloseButton,
  CodeBlock,
  CodeBlockCode,
} from '@patternfly/react-core'
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table'
import { guardrailsApi, GuardrailResponse } from '@/api/guardrails'
import { useGuardrailContext } from '@/contexts/GuardrailContext'

interface DeployedGuardrailsListProps {
  onError: (error: string) => void
  onEditGuardrail: () => void
  refreshTrigger?: number
}

const DeployedGuardrailsList: React.FC<DeployedGuardrailsListProps> = ({ onError, onEditGuardrail, refreshTrigger }) => {
  const context = useGuardrailContext()
  const [guardrails, setGuardrails] = useState<GuardrailResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [isTestModalOpen, setIsTestModalOpen] = useState(false)
  const [testingGuardrail, setTestingGuardrail] = useState<GuardrailResponse | null>(null)
  const [testQuery, setTestQuery] = useState('')
  const [testResult, setTestResult] = useState<any>(null)
  const [testing, setTesting] = useState(false)
  const [debugInfo, setDebugInfo] = useState<any>(null)
  const [showDebug, setShowDebug] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [guardrailToDelete, setGuardrailToDelete] = useState<string | null>(null)

  useEffect(() => {
    loadGuardrails()
  }, [])

  // Refresh when trigger changes
  useEffect(() => {
    if (refreshTrigger !== undefined && refreshTrigger > 0) {
      loadGuardrails()
    }
  }, [refreshTrigger])

  // Auto-refresh every 5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      loadGuardrails()
    }, 5000)

    return () => clearInterval(interval)
  }, [])

  const loadGuardrails = async () => {
    try {
      setLoading(true)
      console.log('[DeployedGuardrailsList] Loading guardrails...')
      const data = await guardrailsApi.list()
      console.log('[DeployedGuardrailsList] API response:', data)
      console.log('[DeployedGuardrailsList] Items count:', data.items?.length || 0)
      setGuardrails(data.items || [])
    } catch (err: any) {
      console.error('[DeployedGuardrailsList] Error loading guardrails:', err)
      console.error('[DeployedGuardrailsList] Error response:', err.response)
      onError(err.response?.data?.detail || 'Failed to load deployed guardrails')
    } finally {
      setLoading(false)
    }
  }

  const loadDebugInfo = async () => {
    try {
      const response = await fetch('/api/v1/guardrails/debug/raw')
      const data = await response.json()
      console.log('[Debug] Raw CRs info:', data)
      setDebugInfo(data)
      setShowDebug(true)
    } catch (err) {
      console.error('[Debug] Failed to fetch debug info:', err)
      onError('Failed to load debug information')
    }
  }

  const handleEdit = async (guardrail: GuardrailResponse) => {
    try {
      // Load guardrail configuration into context
      context.setLLMConfig(guardrail.llm)

      // Clear existing guardrails
      context.guardrails.forEach(g => context.removeGuardrail(g.id))

      // Add guardrails from deployed config
      // Transform API format to context format
      guardrail.guardrails.forEach(g => {
        // Extract the type-specific config based on the type
        let config: any = null
        if (g.type === 'presidio' && g.presidio_config) {
          config = g.presidio_config
        } else if (g.type === 'self_check' && g.self_check_config) {
          config = g.self_check_config
        } else if (g.type === 'hf_detector' && g.hf_detector_config) {
          config = g.hf_detector_config
        }

        // Create guardrail in context format
        const contextGuardrail = {
          id: g.id,
          type: g.type,
          position: g.position,
          name: g.name,
          order: g.order,
          config: config
        }

        context.addGuardrail(contextGuardrail, '')
      })

      // Switch to Configure tab
      onEditGuardrail()
    } catch (err: any) {
      onError(err.response?.data?.detail || 'Failed to load guardrail for editing')
    }
  }

  const handleDelete = (name: string) => {
    setGuardrailToDelete(name)
    setShowDeleteConfirm(true)
  }

  const confirmDelete = async () => {
    if (!guardrailToDelete) return

    try {
      await guardrailsApi.delete(guardrailToDelete)
      setShowDeleteConfirm(false)
      setGuardrailToDelete(null)
      loadGuardrails()
    } catch (err: any) {
      setShowDeleteConfirm(false)
      setGuardrailToDelete(null)
      onError(err.response?.data?.detail || 'Failed to delete guardrail')
    }
  }

  const handleOpenTest = (guardrail: GuardrailResponse) => {
    setTestingGuardrail(guardrail)
    setTestQuery('')
    setTestResult(null)
    setIsTestModalOpen(true)
  }

  const handleTest = async () => {
    if (!testingGuardrail || !testQuery) return

    try {
      setTesting(true)

      // Call backend proxy endpoint instead of directly calling the guardrail
      const response = await fetch(`/api/v1/guardrails/${testingGuardrail.name}/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: testQuery
        })
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: response.statusText }))
        throw new Error(errorData.detail || `Request failed: ${response.statusText}`)
      }

      const result = await response.json()
      setTestResult(result)
    } catch (err: any) {
      setTestResult({
        error: err.message || 'Failed to test guardrail'
      })
    } finally {
      setTesting(false)
    }
  }

  const getStatusBadgeColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'running':
        return { bg: '#e7f6e7', color: '#1e4620' }
      case 'pending':
        return { bg: '#fff4e5', color: '#795600' }
      case 'failed':
        return { bg: '#faeae8', color: '#7d1007' }
      default:
        return { bg: '#f5f5f5', color: '#333' }
    }
  }

  return (
    <>
      <Toolbar style={{ marginBottom: '16px' }}>
        <ToolbarContent>
          <ToolbarItem>
            <Button variant="secondary" onClick={loadGuardrails} isLoading={loading}>
              Refresh
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <Button variant="link" onClick={loadDebugInfo}>
              Show Debug Info
            </Button>
          </ToolbarItem>
        </ToolbarContent>
      </Toolbar>

      {showDebug && debugInfo && (
        <Alert
          variant="info"
          title="Debug Information"
          actionClose={<AlertActionCloseButton onClose={() => setShowDebug(false)} />}
          style={{ marginBottom: '16px' }}
        >
          <div style={{ fontFamily: 'monospace', fontSize: '0.85em' }}>
            <div><strong>All NemoGuardrails CRs:</strong> {debugInfo.all_crs_count}</div>
            {debugInfo.all_crs?.map((cr: any, idx: number) => (
              <div key={idx} style={{ marginLeft: '20px' }}>
                • {cr.name} - Labels: {JSON.stringify(cr.labels)}
              </div>
            ))}
            <div style={{ marginTop: '8px' }}><strong>CRs with 'app=nemo-guardrails-ui' label:</strong> {debugInfo.labeled_crs_count}</div>
            {debugInfo.labeled_crs?.map((cr: any, idx: number) => (
              <div key={idx} style={{ marginLeft: '20px' }}>
                • {cr.name} - Labels: {JSON.stringify(cr.labels)}
              </div>
            ))}
          </div>
        </Alert>
      )}

      <Table variant="compact" aria-label="Deployed guardrails table">
        <Thead>
          <Tr>
            <Th>Name</Th>
            <Th>Description</Th>
            <Th>Status</Th>
            <Th>Guardrails</Th>
            <Th>Created</Th>
            <Th>Actions</Th>
          </Tr>
        </Thead>
        <Tbody>
          {loading && guardrails.length === 0 ? (
            <Tr>
              <Td colSpan={6} style={{ textAlign: 'center' }}>
                Loading...
              </Td>
            </Tr>
          ) : guardrails.length === 0 ? (
            <Tr>
              <Td colSpan={6} style={{ textAlign: 'center' }}>
                No deployed guardrails. Create one in the "Configure" tab.
              </Td>
            </Tr>
          ) : (
            guardrails.map((guardrail) => (
              <Tr key={guardrail.name}>
                <Td>{guardrail.name}</Td>
                <Td>{guardrail.description || '-'}</Td>
                <Td>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '0.85em',
                      backgroundColor: getStatusBadgeColor(guardrail.status).bg,
                      color: getStatusBadgeColor(guardrail.status).color,
                    }}
                  >
                    {guardrail.status}
                  </span>
                </Td>
                <Td>
                  {guardrail.guardrails.length} ({
                    guardrail.guardrails.filter(g => g.position === 'input').length
                  } input, {
                    guardrail.guardrails.filter(g => g.position === 'output').length
                  } output)
                </Td>
                <Td>
                  {guardrail.created_at
                    ? new Date(guardrail.created_at).toLocaleString()
                    : 'N/A'}
                </Td>
                <Td>
                  <Button
                    variant="link"
                    onClick={() => handleOpenTest(guardrail)}
                    isDisabled={guardrail.status.toLowerCase() !== 'running'}
                  >
                    Test
                  </Button>
                  {' | '}
                  <Button
                    variant="link"
                    onClick={() => handleEdit(guardrail)}
                  >
                    Edit
                  </Button>
                  {' | '}
                  <Button
                    variant="link"
                    isDanger
                    onClick={() => handleDelete(guardrail.name)}
                  >
                    Delete
                  </Button>
                </Td>
              </Tr>
            ))
          )}
        </Tbody>
      </Table>

      {/* Test Modal */}
      <Modal
        variant={ModalVariant.large}
        title={`Test Guardrail: ${testingGuardrail?.name || ''}`}
        isOpen={isTestModalOpen}
        onClose={() => setIsTestModalOpen(false)}
        actions={[
          <Button
            key="test"
            variant="primary"
            onClick={handleTest}
            isLoading={testing}
            isDisabled={!testQuery}
          >
            Test
          </Button>,
          <Button
            key="close"
            variant="link"
            onClick={() => setIsTestModalOpen(false)}
          >
            Close
          </Button>,
        ]}
      >
        <Form>
          <FormGroup label="Test Query" isRequired fieldId="test-query">
            <TextArea
              isRequired
              id="test-query"
              value={testQuery}
              onChange={(_event, value) => setTestQuery(value)}
              placeholder="Enter your test message..."
              rows={4}
            />
          </FormGroup>

          {testResult && (
            <FormGroup label="Results" fieldId="test-results">
              {testResult.error ? (
                <Alert variant="danger" title="Error" isInline>
                  {testResult.error}
                </Alert>
              ) : (
                <>
                  <Alert
                    variant={testResult.choices?.[0]?.finish_reason === 'stop' ? 'success' : 'warning'}
                    title={testResult.choices?.[0]?.finish_reason === 'stop' ? 'Allowed' : 'Blocked'}
                    isInline
                    style={{ marginBottom: '16px' }}
                  >
                    {testResult.choices?.[0]?.finish_reason === 'stop'
                      ? 'The message passed all guardrails'
                      : 'The message was blocked by a guardrail'}
                  </Alert>

                  {testResult.choices?.[0]?.message?.content && (
                    <div style={{ marginBottom: '16px' }}>
                      <strong>Response:</strong>
                      <div style={{
                        marginTop: '8px',
                        padding: '12px',
                        background: '#f5f5f5',
                        borderRadius: '4px',
                        fontFamily: 'monospace'
                      }}>
                        {testResult.choices[0].message.content}
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: '16px' }}>
                    <strong>Raw Response:</strong>
                    <CodeBlock style={{ marginTop: '8px' }}>
                      <CodeBlockCode>
                        {JSON.stringify(testResult, null, 2)}
                      </CodeBlockCode>
                    </CodeBlock>
                  </div>
                </>
              )}
            </FormGroup>
          )}
        </Form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        variant={ModalVariant.small}
        title="Delete Guardrail Deployment?"
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        actions={[
          <Button key="confirm" variant="danger" onClick={confirmDelete}>
            Delete
          </Button>,
          <Button key="cancel" variant="link" onClick={() => setShowDeleteConfirm(false)}>
            Cancel
          </Button>,
        ]}
      >
        Are you sure you want to delete the guardrail "{guardrailToDelete}"? This will remove the deployment and all associated resources.
      </Modal>
    </>
  )
}

export default DeployedGuardrailsList
