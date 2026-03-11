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
  TextArea,
  Alert,
  AlertActionCloseButton,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
  HelperText,
  HelperTextItem,
  Checkbox,
  CodeBlock,
  CodeBlockCode,
  Tabs,
  Tab,
  TabTitleText,
  Label,
} from '@patternfly/react-core'
import { Table, Thead, Tr, Th, Tbody, Td } from '@patternfly/react-table'
import { PlusCircleIcon, DownloadIcon, RocketIcon } from '@patternfly/react-icons'
import {
  detectorsApi,
  DetectorResponse,
  HFDetectorDeployRequest,
  HFModelConfig,
  DetectorTestResponse,
} from '@/api/detectors'
import yaml from 'js-yaml'

interface DetectorRegistryEntry {
  name: string
  display_name: string
  hf_repo: string
  description: string
  tags: string[]
  safe_labels: number[]
  recommended_threshold: number
  parameter_count?: string
  id2label?: Record<number, string> | null
}

const DetectorsView: React.FC = () => {
  const [activeTabKey, setActiveTabKey] = useState<string | number>(0)
  const [detectors, setDetectors] = useState<DetectorResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isDeployModalOpen, setIsDeployModalOpen] = useState(false)
  const [formData, setFormData] = useState<HFDetectorDeployRequest>({
    name: '',
    hf_repo: '',
    hf_revision: 'main',
    safe_labels: [],
  })
  const [submitting, setSubmitting] = useState(false)
  const [modelConfig, setModelConfig] = useState<HFModelConfig | null>(null)
  const [loadingLabels, setLoadingLabels] = useState(false)
  const [selectedSafeLabels, setSelectedSafeLabels] = useState<number[]>([])
  const [manualSafeLabels, setManualSafeLabels] = useState<string>('')
  const [labelsFetchError, setLabelsFetchError] = useState<string | null>(null)

  // Test modal state
  const [isTestModalOpen, setIsTestModalOpen] = useState(false)
  const [testDetector, setTestDetector] = useState<DetectorResponse | null>(null)
  const [testQuery, setTestQuery] = useState('')
  const [testResult, setTestResult] = useState<DetectorTestResponse | null>(null)
  const [testing, setTesting] = useState(false)

  // Registry state
  const [registry, setRegistry] = useState<DetectorRegistryEntry[]>([])
  const [loadingRegistry, setLoadingRegistry] = useState(false)

  useEffect(() => {
    loadDetectors()
    loadRegistry()
  }, [])

  // Auto-refresh detector status every 5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      loadDetectors()
    }, 5000)

    return () => clearInterval(interval)
  }, [])

  const loadDetectors = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await detectorsApi.list()
      setDetectors(data)
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to load detectors')
    } finally {
      setLoading(false)
    }
  }

  const loadRegistry = async () => {
    try {
      setLoadingRegistry(true)
      const response = await fetch('/detector-registry.yaml')
      const text = await response.text()
      const data = yaml.load(text) as { detectors: DetectorRegistryEntry[] }
      setRegistry(data.detectors || [])
    } catch (err) {
      console.error('Failed to load detector registry:', err)
      // Don't show error to user - registry is optional
    } finally {
      setLoadingRegistry(false)
    }
  }

  const handleDeployFromRegistry = (entry: DetectorRegistryEntry) => {
    // Pre-fill form with registry data
    setFormData({
      name: entry.name,
      hf_repo: entry.hf_repo,
      hf_revision: 'main',
      safe_labels: entry.safe_labels,
    })

    // If we have id2label from registry, use it as model config
    if (entry.id2label) {
      setModelConfig({ id2label: entry.id2label })
      setSelectedSafeLabels(entry.safe_labels)
      setManualSafeLabels('')
    } else {
      // No labels available, prepopulate manual field
      setModelConfig(null)
      setSelectedSafeLabels([])
      setManualSafeLabels(entry.safe_labels.join(', '))
    }

    setLabelsFetchError(null)
    setIsDeployModalOpen(true)
  }

  const handleFetchLabels = async () => {
    if (!formData.hf_repo) {
      setError('Please enter a HuggingFace repository first')
      return
    }

    try {
      setLoadingLabels(true)
      setError(null)
      setLabelsFetchError(null)
      const config = await detectorsApi.getModelConfig(formData.hf_repo)

      if (!config.id2label || Object.keys(config.id2label).length === 0) {
        setLabelsFetchError('This model does not have label mappings in its config. Use manual input below.')
        setModelConfig(null)
      } else {
        setModelConfig(config)
        setLabelsFetchError(null)
      }
    } catch (err: any) {
      setLabelsFetchError('Failed to fetch model config. The repository may not exist or may not have a config.json file. Use manual input below.')
      setModelConfig(null)
    } finally {
      setLoadingLabels(false)
    }
  }

  const handleToggleSafeLabel = (labelId: number) => {
    setSelectedSafeLabels((prev) => {
      const updated = prev.includes(labelId)
        ? prev.filter((id) => id !== labelId)
        : [...prev, labelId]

      // Clear manual input when using checkboxes
      if (updated.length > 0) {
        setManualSafeLabels('')
      }

      // Also update formData
      setFormData((current) => ({
        ...current,
        safe_labels: updated,
      }))

      return updated
    })
  }

  const handleDeployDetector = async () => {
    try {
      setSubmitting(true)
      setError(null)

      // Determine safe labels to use
      let safeLabels: number[] | undefined = undefined
      if (selectedSafeLabels.length > 0) {
        safeLabels = selectedSafeLabels
      } else if (manualSafeLabels.trim()) {
        // Parse manual input - comma separated numbers
        safeLabels = manualSafeLabels
          .split(',')
          .map(s => parseInt(s.trim()))
          .filter(n => !isNaN(n))
      }

      await detectorsApi.create({
        ...formData,
        safe_labels: safeLabels,
      })
      setIsDeployModalOpen(false)
      setFormData({ name: '', hf_repo: '', hf_revision: 'main', safe_labels: [] })
      setModelConfig(null)
      setSelectedSafeLabels([])
      setManualSafeLabels('')
      setLabelsFetchError(null)
      loadDetectors()
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to deploy detector')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteDetector = async (name: string) => {
    if (!confirm(`Delete detector "${name}"? This will remove the InferenceService.`)) return

    try {
      setError(null)
      await detectorsApi.delete(name)
      loadDetectors()
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to delete detector')
    }
  }

  const handleOpenTest = (detector: DetectorResponse) => {
    setTestDetector(detector)
    setTestQuery('')
    setTestResult(null)
    setIsTestModalOpen(true)
  }

  const handleTestDetector = async () => {
    if (!testDetector || !testQuery) return

    try {
      setTesting(true)
      setError(null)

      // Call backend API to test detector (avoids CORS issues)
      const result = await detectorsApi.test(testDetector.name, testQuery)

      setTestResult({
        detections: result.detections,
        raw_response: result.raw_response,
      })
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to test detector')
    } finally {
      setTesting(false)
    }
  }

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'Running':
        return { bg: '#e7f6e7', color: '#1e4620' }
      case 'Pending':
        return { bg: '#fff4e5', color: '#795600' }
      default:
        return { bg: '#f5f5f5', color: '#333' }
    }
  }

  return (
    <PageSection>
      <Title headingLevel="h1" size="2xl" style={{ marginBottom: '16px' }}>
        Detector Management
      </Title>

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

      <Tabs
        activeKey={activeTabKey}
        onSelect={(_event, tabIndex) => setActiveTabKey(tabIndex)}
        style={{ marginBottom: '16px' }}
      >
        <Tab eventKey={0} title={<TabTitleText>Deployed Detectors</TabTitleText>}>
          <Card style={{ marginTop: '16px' }}>
            <CardBody>
          <Toolbar>
            <ToolbarContent>
              <ToolbarItem>
                <Button
                  variant="primary"
                  icon={<PlusCircleIcon />}
                  onClick={() => setIsDeployModalOpen(true)}
                >
                  Deploy Detector
                </Button>
              </ToolbarItem>
              <ToolbarItem variant="separator" />
              <ToolbarItem>
                <Button variant="secondary" onClick={loadDetectors} isLoading={loading}>
                  Refresh
                </Button>
              </ToolbarItem>
            </ToolbarContent>
          </Toolbar>

          <Table variant="compact" aria-label="Detectors table">
            <Thead>
              <Tr>
                <Th>Name</Th>
                <Th>HuggingFace Repository</Th>
                <Th>Endpoint</Th>
                <Th>Status</Th>
                <Th>Created</Th>
                <Th>Actions</Th>
              </Tr>
            </Thead>
            <Tbody>
              {loading && detectors.length === 0 ? (
                <Tr>
                  <Td colSpan={6} style={{ textAlign: 'center' }}>
                    Loading...
                  </Td>
                </Tr>
              ) : detectors.length === 0 ? (
                <Tr>
                  <Td colSpan={6} style={{ textAlign: 'center' }}>
                    No detectors deployed. Deploy a HuggingFace detector to get started.
                  </Td>
                </Tr>
              ) : (
                detectors.map((detector) => (
                  <Tr key={detector.name}>
                    <Td>{detector.name}</Td>
                    <Td style={{ fontSize: '0.85em', fontFamily: 'monospace' }}>
                      {detector.hf_repo}
                    </Td>
                    <Td style={{ fontSize: '0.85em', fontFamily: 'monospace' }}>
                      {detector.endpoint || 'N/A'}
                    </Td>
                    <Td>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.85em',
                          backgroundColor: getStatusBadgeColor(detector.status).bg,
                          color: getStatusBadgeColor(detector.status).color,
                        }}
                      >
                        {detector.status}
                      </span>
                    </Td>
                    <Td>
                      {detector.created_at
                        ? new Date(detector.created_at).toLocaleString()
                        : 'N/A'}
                    </Td>
                    <Td>
                      <Button
                        variant="link"
                        onClick={() => handleOpenTest(detector)}
                        isDisabled={detector.status !== 'Running'}
                      >
                        Test
                      </Button>
                      {' | '}
                      <Button
                        variant="link"
                        isDanger
                        onClick={() => handleDeleteDetector(detector.name)}
                      >
                        Delete
                      </Button>
                    </Td>
                  </Tr>
                ))
              )}
            </Tbody>
          </Table>
            </CardBody>
          </Card>
        </Tab>

        <Tab eventKey={1} title={<TabTitleText>Browse Registry</TabTitleText>}>
          <Card style={{ marginTop: '16px' }}>
            <CardBody>
              <p style={{ marginBottom: '16px', color: '#6a6e73' }}>
                Browse and deploy pre-configured detector models from the registry. These models are ready to use with recommended settings.
              </p>

              {loadingRegistry ? (
                <div style={{ textAlign: 'center', padding: '32px' }}>Loading registry...</div>
              ) : registry.length === 0 ? (
                <Alert variant="info" title="No registry entries" isInline>
                  The detector registry is empty or could not be loaded.
                </Alert>
              ) : (
                <div style={{ display: 'grid', gap: '16px' }}>
                  {registry.map((entry) => (
                    <Card key={entry.name} isCompact style={{ border: '1px solid #d2d2d2' }}>
                      <CardBody>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                              <Title headingLevel="h3" size="md">
                                {entry.display_name}
                              </Title>
                              {entry.tags.slice(0, 2).map((tag) => (
                                <Label key={tag} color="blue" isCompact>
                                  {tag}
                                </Label>
                              ))}
                            </div>
                            <p style={{ marginBottom: '8px', color: '#6a6e73' }}>
                              {entry.description}
                            </p>
                            <div style={{ fontSize: '0.85em', color: '#6a6e73', fontFamily: 'monospace' }}>
                              <strong>Repo:</strong> {entry.hf_repo}
                            </div>
                            <div style={{ fontSize: '0.85em', color: '#6a6e73', marginTop: '4px' }}>
                              <strong>Safe Labels:</strong> {entry.safe_labels.length > 0 ? entry.safe_labels.join(', ') : 'None'}
                              {' | '}
                              <strong>Threshold:</strong> {entry.recommended_threshold}
                              {entry.parameter_count && (
                                <>
                                  {' | '}
                                  <strong>Parameters:</strong> {entry.parameter_count}
                                </>
                              )}
                            </div>
                            {entry.id2label && (
                              <div style={{ fontSize: '0.85em', color: '#6a6e73', marginTop: '4px' }}>
                                <strong>Labels:</strong> {Object.entries(entry.id2label).map(([id, label]) => `${id}=${label}`).join(', ')}
                              </div>
                            )}
                          </div>
                          <Button
                            variant="primary"
                            icon={<RocketIcon />}
                            onClick={() => handleDeployFromRegistry(entry)}
                          >
                            Deploy
                          </Button>
                        </div>
                      </CardBody>
                    </Card>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </Tab>
      </Tabs>

      <Modal
        variant={ModalVariant.medium}
        title="Deploy HuggingFace Detector"
        isOpen={isDeployModalOpen}
        onClose={() => setIsDeployModalOpen(false)}
        actions={[
          <Button
            key="deploy"
            variant="primary"
            onClick={handleDeployDetector}
            isLoading={submitting}
            isDisabled={!formData.name || !formData.hf_repo}
          >
            Deploy
          </Button>,
          <Button
            key="cancel"
            variant="link"
            onClick={() => setIsDeployModalOpen(false)}
          >
            Cancel
          </Button>,
        ]}
      >
        <Form>
          <FormGroup label="Detector Name" isRequired fieldId="name">
            <TextInput
              isRequired
              id="name"
              value={formData.name}
              onChange={(_event, value) => setFormData({ ...formData, name: value })}
              placeholder="prompt-injection"
            />
            <HelperText>
              <HelperTextItem>
                Short name for the detector (will be prefixed with 'guardrails-detector-')
              </HelperTextItem>
            </HelperText>
          </FormGroup>

          <FormGroup label="HuggingFace Repository" isRequired fieldId="hf_repo">
            <TextInput
              isRequired
              id="hf_repo"
              value={formData.hf_repo}
              onChange={(_event, value) => setFormData({ ...formData, hf_repo: value })}
              placeholder="protectai/deberta-v3-base-prompt-injection-v2"
            />
            <HelperText>
              <HelperTextItem>
                HuggingFace model repository (e.g., protectai/deberta-v3-base-prompt-injection-v2)
              </HelperTextItem>
            </HelperText>
          </FormGroup>

          <FormGroup label="Revision (optional)" fieldId="hf_revision">
            <TextInput
              id="hf_revision"
              value={formData.hf_revision}
              onChange={(_event, value) =>
                setFormData({ ...formData, hf_revision: value })
              }
              placeholder="main"
            />
            <HelperText>
              <HelperTextItem>
                HuggingFace model revision/branch (default: main)
              </HelperTextItem>
            </HelperText>
          </FormGroup>

          <FormGroup label="Safe Labels (optional)" fieldId="safe_labels">
            <Button
              variant="secondary"
              icon={<DownloadIcon />}
              onClick={handleFetchLabels}
              isDisabled={!formData.hf_repo || loadingLabels}
              isLoading={loadingLabels}
            >
              Fetch Model Labels
            </Button>
            <HelperText>
              <HelperTextItem>
                Fetch the model's label configuration from HuggingFace to select which labels should be considered "safe" (won't trigger detection)
              </HelperTextItem>
            </HelperText>

            {labelsFetchError && (
              <Alert
                variant="warning"
                title="Could not fetch labels"
                isInline
                style={{ marginTop: '12px' }}
              >
                {labelsFetchError}
              </Alert>
            )}

            {modelConfig && modelConfig.id2label && (
              <div style={{ marginTop: '12px', padding: '12px', background: '#f5f5f5', borderRadius: '4px' }}>
                <div style={{ marginBottom: '8px', fontWeight: 600 }}>
                  Select Safe Labels:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  {Object.entries(modelConfig.id2label).map(([id, label]) => (
                    <Checkbox
                      key={id}
                      id={`label-${id}`}
                      label={`${id}: ${label}`}
                      isChecked={selectedSafeLabels.includes(parseInt(id))}
                      onChange={() => handleToggleSafeLabel(parseInt(id))}
                    />
                  ))}
                </div>
                <HelperText>
                  <HelperTextItem>
                    Selected labels will be passed to the detector as SAFE_LABELS environment variable
                  </HelperTextItem>
                </HelperText>
              </div>
            )}

            {/* Manual input fallback */}
            <div style={{ marginTop: '12px' }}>
              <div style={{ marginBottom: '4px', fontSize: '14px', fontWeight: 500 }}>
                Manual Safe Labels (comma-separated)
              </div>
              <TextInput
                id="manual-safe-labels"
                value={manualSafeLabels}
                onChange={(_event, value) => setManualSafeLabels(value)}
                placeholder="e.g., 0, 1, 3"
                isDisabled={!!(modelConfig && modelConfig.id2label && selectedSafeLabels.length > 0)}
              />
              <HelperText>
                <HelperTextItem>
                  {modelConfig && modelConfig.id2label
                    ? 'Only used if no labels are selected above.'
                    : 'Enter label IDs as comma-separated numbers (e.g., "0, 1, 3").'}
                </HelperTextItem>
              </HelperText>
            </div>
          </FormGroup>
        </Form>
      </Modal>

      {/* Test Detector Modal */}
      <Modal
        variant={ModalVariant.large}
        title={`Test Detector: ${testDetector?.name || ''}`}
        isOpen={isTestModalOpen}
        onClose={() => setIsTestModalOpen(false)}
        actions={[
          <Button
            key="test"
            variant="primary"
            onClick={handleTestDetector}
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
              placeholder="Enter text to test against the detector..."
              rows={4}
            />
            <HelperText>
              <HelperTextItem>
                Enter the text you want to test. The detector will analyze it and return detection results.
              </HelperTextItem>
            </HelperText>
          </FormGroup>

          {testResult && (
            <FormGroup label="Results" fieldId="test-results">
              {testResult.detections.length > 0 ? (
                <div style={{ marginBottom: '16px' }}>
                  <Alert
                    variant="warning"
                    title={`${testResult.detections.length} detection(s) found`}
                    isInline
                  />
                  {testResult.detections.map((detection, idx) => (
                    <Card key={idx} style={{ marginTop: '12px' }}>
                      <CardBody>
                        <div style={{ marginBottom: '8px' }}>
                          <strong>Detection Type:</strong> {detection.detection_type || 'N/A'}
                        </div>
                        <div style={{ marginBottom: '8px' }}>
                          <strong>Score:</strong> {detection.score?.toFixed(4) || 'N/A'}
                        </div>
                        <div style={{ marginBottom: '8px' }}>
                          <strong>Text:</strong> {detection.text || 'N/A'}
                        </div>
                        {detection.start !== undefined && detection.end !== undefined && (
                          <div style={{ marginBottom: '8px' }}>
                            <strong>Position:</strong> {detection.start} - {detection.end}
                          </div>
                        )}
                      </CardBody>
                    </Card>
                  ))}
                </div>
              ) : (
                <Alert
                  variant="success"
                  title="No detections found"
                  isInline
                />
              )}

              <div style={{ marginTop: '16px' }}>
                <strong>Raw Response:</strong>
                <CodeBlock style={{ marginTop: '8px' }}>
                  <CodeBlockCode>
                    {JSON.stringify(testResult.raw_response, null, 2)}
                  </CodeBlockCode>
                </CodeBlock>
              </div>
            </FormGroup>
          )}
        </Form>
      </Modal>
    </PageSection>
  )
}

export default DetectorsView
