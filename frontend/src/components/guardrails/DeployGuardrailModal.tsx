import React, { useState, useEffect } from 'react'
import {
  Modal,
  ModalVariant,
  Button,
  Form,
  FormGroup,
  TextInput,
  TextArea,
  Alert,
  AlertActionCloseButton,
  HelperText,
  HelperTextItem,
  Spinner,
} from '@patternfly/react-core'
import { useGuardrailContext } from '@/contexts/GuardrailContext'
import { guardrailsApi, GuardrailCreateRequest, GuardrailConfig as ApiGuardrailConfig } from '@/api/guardrails'

interface DeployGuardrailModalProps {
  isOpen: boolean
  onClose: () => void
  onDeploySuccess?: () => void
}

const DeployGuardrailModal: React.FC<DeployGuardrailModalProps> = ({ isOpen, onClose, onDeploySuccess }) => {
  const context = useGuardrailContext()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [deploying, setDeploying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [nameWarning, setNameWarning] = useState<string | null>(null)
  const [countdown, setCountdown] = useState(5)

  // Check if name already exists
  useEffect(() => {
    const checkName = async () => {
      if (!name.trim()) {
        setNameWarning(null)
        return
      }

      // Validate DNS-1123 format first
      const dnsRegex = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/
      if (!dnsRegex.test(name) || name.length > 63) {
        setNameWarning(null)
        return
      }

      try {
        const response = await guardrailsApi.list()
        const exists = response.items?.some((g) => g.name === name.trim())
        if (exists) {
          setNameWarning(`A guardrail named "${name}" already exists. Please choose a different name.`)
        } else {
          setNameWarning(null)
        }
      } catch (err) {
        // Silently fail - don't block deployment if check fails
        setNameWarning(null)
      }
    }

    const timer = setTimeout(checkName, 500) // Debounce
    return () => clearTimeout(timer)
  }, [name])

  // Countdown timer when deployment is successful
  useEffect(() => {
    if (success && countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown(countdown - 1)
      }, 1000)
      return () => clearTimeout(timer)
    } else if (success && countdown === 0) {
      onClose()
      setSuccess(false)
      setName('')
      setDescription('')
      setCountdown(5)
      if (onDeploySuccess) {
        onDeploySuccess()
      }
    }
  }, [success, countdown, onClose, onDeploySuccess])

  const handleDeploy = async () => {
    if (!name.trim()) {
      setError('Guardrail name is required')
      return
    }

    // Validate DNS-1123 format
    const dnsRegex = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/
    if (!dnsRegex.test(name) || name.length > 63) {
      setError('Name must be lowercase alphanumeric with hyphens, max 63 characters')
      return
    }

    if (!context.llmConfig) {
      setError('LLM configuration is missing')
      return
    }

    setDeploying(true)
    setError(null)

    try {
      // Build guardrails list for API
      const apiGuardrails: ApiGuardrailConfig[] = context.guardrails.map((g) => {
        const base = {
          id: g.id,
          type: g.type,
          position: g.position,
          name: g.name,
        }

        // Add type-specific config based on guardrail type
        if (g.type === 'presidio' && g.config) {
          return {
            ...base,
            presidio_config: {
              entities: g.config.entities || [],
            },
          }
        } else if (g.type === 'self_check' && g.config) {
          return {
            ...base,
            self_check_config: {
              llm_endpoint: g.config.llm_endpoint || '',
              model_name: g.config.model_name || '',
              prompt: g.config.prompt,
              prompt_template: g.config.prompt_template,
              max_tokens: g.config.max_tokens || 200,
            },
          }
        } else if (g.type === 'hf_detector' && g.config) {
          return {
            ...base,
            hf_detector_config: {
              detector_name: g.config.detector_name || '',
              detector_endpoint: g.config.detector_endpoint || '',
              threshold: g.config.threshold || 0.5,
              block_on_detection: g.config.block_on_detection !== false,
            },
          }
        }

        return base
      })

      // Build request
      const request: GuardrailCreateRequest = {
        name: name.trim(),
        description: description.trim() || undefined,
        llm: {
          name: context.llmConfig.name,
          endpoint: context.llmConfig.endpoint,
          model_name: context.llmConfig.model_name,
        },
        guardrails: apiGuardrails,
        flow: {
          nodes: context.nodes,
          edges: context.edges,
        },
      }

      // Deploy
      await guardrailsApi.create(request)

      setSuccess(true)
      setCountdown(5) // Reset countdown
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Failed to deploy guardrail')
    } finally {
      setDeploying(false)
    }
  }

  const handleClose = () => {
    setError(null)
    setSuccess(false)
    setCountdown(5)
    onClose()
  }

  return (
    <Modal
      variant={ModalVariant.medium}
      title="Deploy Guardrail"
      isOpen={isOpen}
      onClose={handleClose}
      actions={[
        <Button
          key="deploy"
          variant="primary"
          onClick={handleDeploy}
          isDisabled={!name.trim() || deploying || success}
          icon={deploying ? <Spinner size="sm" /> : undefined}
        >
          {deploying ? 'Deploying...' : 'Deploy'}
        </Button>,
        <Button key="cancel" variant="link" onClick={handleClose} isDisabled={deploying}>
          Cancel
        </Button>,
      ]}
    >
      {error && (
        <Alert
          variant="danger"
          title="Deployment Error"
          actionClose={<AlertActionCloseButton onClose={() => setError(null)} />}
          style={{ marginBottom: '16px' }}
        >
          {error}
        </Alert>
      )}

      {success && (
        <Alert variant="success" title="Deployment Successful" style={{ marginBottom: '16px' }}>
          Guardrail deployed successfully! Redirecting to status page in {countdown} second{countdown !== 1 ? 's' : ''}...
        </Alert>
      )}

      <Form>
        <FormGroup label="Guardrail Name" isRequired fieldId="name">
          <TextInput
            id="name"
            value={name}
            onChange={(_event, value) => setName(value)}
            placeholder="my-guardrail"
            isDisabled={deploying || success}
          />
          <HelperText>
            <HelperTextItem>
              Lowercase alphanumeric with hyphens, max 63 characters (DNS-1123 format)
            </HelperTextItem>
          </HelperText>
          {nameWarning && (
            <Alert
              variant="warning"
              title="Name Already Exists"
              isInline
              style={{ marginTop: '8px' }}
            >
              {nameWarning}
            </Alert>
          )}
        </FormGroup>

        <FormGroup label="Description" fieldId="description">
          <TextArea
            id="description"
            value={description}
            onChange={(_event, value) => setDescription(value)}
            placeholder="Optional description of this guardrail"
            rows={3}
            isDisabled={deploying || success}
          />
        </FormGroup>

        <FormGroup label="Summary" fieldId="summary">
          <div style={{ padding: '12px', background: '#f5f5f5', borderRadius: '4px' }}>
            <div>
              <strong>LLM Model:</strong> {context.llmConfig?.name || 'Not configured'}
            </div>
            <div style={{ marginTop: '8px' }}>
              <strong>Guardrails:</strong> {context.guardrails.length} configured (
              {context.guardrails.filter((g) => g.position === 'input').length} input,{' '}
              {context.guardrails.filter((g) => g.position === 'output').length} output)
            </div>
          </div>
        </FormGroup>
      </Form>
    </Modal>
  )
}

export default DeployGuardrailModal
