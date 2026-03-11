import React, { useState } from 'react'
import {
  Modal,
  ModalVariant,
  Button,
  Form,
  FormGroup,
  FormSelect,
  FormSelectOption,
  HelperText,
  HelperTextItem,
} from '@patternfly/react-core'
import { useGuardrailContext } from '@/contexts/GuardrailContext'
import PresidioConfig from './PresidioConfig'
import SelfCheckConfig from './SelfCheckConfig'
import HFDetectorConfig from './HFDetectorConfig'

interface GuardrailConfigModalProps {
  isOpen: boolean
  onClose: () => void
  position: 'input' | 'output'
  editingGuardrailId?: string | null
}

const GuardrailConfigModal: React.FC<GuardrailConfigModalProps> = ({
  isOpen,
  onClose,
  position,
  editingGuardrailId,
}) => {
  const context = useGuardrailContext()
  const [guardrailType, setGuardrailType] = useState<
    'presidio' | 'self_check' | 'hf_detector'
  >('hf_detector')
  const [config, setConfig] = useState<any>({})
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false)
  const [duplicateGuardrail, setDuplicateGuardrail] = useState<any>(null)

  // Check for existing guardrails
  const existingPresidio = context.guardrails.find((g) => g.type === 'presidio' && g.position === position)
  const existingSelfCheck = context.guardrails.find((g) => g.type === 'self_check' && g.position === position)

  // Load existing guardrail data when editing
  React.useEffect(() => {
    if (editingGuardrailId && isOpen) {
      const guardrail = context.guardrails.find((g) => g.id === editingGuardrailId)
      if (guardrail) {
        setGuardrailType(guardrail.type)
        setConfig(guardrail.config || {})
      }
    } else if (isOpen) {
      // Reset for new guardrail
      setConfig({})
      // Default to HF detector since Presidio and Self-Check might be disabled
      setGuardrailType('hf_detector')
    }
  }, [editingGuardrailId, isOpen, context.guardrails])

  const handleTypeChange = (type: 'presidio' | 'self_check' | 'hf_detector') => {
    // Check if trying to add a duplicate
    if (!editingGuardrailId) {
      if (type === 'presidio' && existingPresidio) {
        setDuplicateGuardrail(existingPresidio)
        setShowDuplicateWarning(true)
        return
      }
      if (type === 'self_check' && existingSelfCheck) {
        setDuplicateGuardrail(existingSelfCheck)
        setShowDuplicateWarning(true)
        return
      }
    }
    setGuardrailType(type)
  }

  const handleEditExisting = () => {
    setShowDuplicateWarning(false)
    onClose()
    // Trigger edit of the existing guardrail
    if (duplicateGuardrail) {
      // This would need to be passed up to the parent to handle
      // For now, we'll just close and the user can click edit on the existing one
    }
  }

  const generateGuardrailName = (): string => {
    if (guardrailType === 'presidio') {
      return 'PII Detection'
    } else if (guardrailType === 'self_check') {
      return `Self-Check ${position.charAt(0).toUpperCase() + position.slice(1)}`
    } else if (guardrailType === 'hf_detector') {
      // Use detector name from config
      const detectorName = config.detector_name || 'HF Detector'
      return detectorName
    }
    return 'Guardrail'
  }

  const handleSave = () => {
    const generatedName = generateGuardrailName()

    if (editingGuardrailId) {
      // Update existing guardrail
      context.updateGuardrail(editingGuardrailId, {
        name: generatedName,
        type: guardrailType,
        config,
      })
    } else {
      // Create new guardrail
      const guardrailId = `guardrail-${Date.now()}`

      // Create guardrail config
      const guardrail = {
        id: guardrailId,
        type: guardrailType,
        position,
        name: generatedName,
        config,
      }

      // Add guardrail to context (it will be added to the container node automatically)
      context.addGuardrail(guardrail, '')
    }

    // Reset and close
    setConfig({})
    onClose()
  }

  const handleConfigChange = (newConfig: any) => {
    setConfig(newConfig)
  }

  return (
    <Modal
      variant={ModalVariant.medium}
      title={
        editingGuardrailId
          ? `Edit ${position === 'input' ? 'Input' : 'Output'} Guardrail`
          : `Add ${position === 'input' ? 'Input' : 'Output'} Guardrail`
      }
      isOpen={isOpen}
      onClose={onClose}
      actions={[
        <Button key="save" variant="primary" onClick={handleSave}>
          {editingGuardrailId ? 'Save Changes' : 'Add Guardrail'}
        </Button>,
        <Button key="cancel" variant="link" onClick={onClose}>
          Cancel
        </Button>,
      ]}
    >
      <Form>
        <FormGroup label="Guardrail Type" isRequired fieldId="type">
          <FormSelect
            id="type"
            value={guardrailType}
            onChange={(_event, value) =>
              handleTypeChange(value as 'presidio' | 'self_check' | 'hf_detector')
            }
            isDisabled={!!editingGuardrailId}
          >
            <FormSelectOption
              value="presidio"
              label="Presidio (PII Detection)"
              isDisabled={!editingGuardrailId && !!existingPresidio}
            />
            <FormSelectOption
              value="self_check"
              label="Self-Check (LLM Validation)"
              isDisabled={!editingGuardrailId && !!existingSelfCheck}
            />
            <FormSelectOption
              value="hf_detector"
              label="HuggingFace Detector (Custom Model)"
            />
          </FormSelect>
          <HelperText>
            <HelperTextItem>
              {guardrailType === 'presidio' &&
                'Built-in PII detection using Microsoft Presidio'}
              {guardrailType === 'self_check' &&
                'Use an LLM to validate input/output against custom criteria'}
              {guardrailType === 'hf_detector' &&
                'Use a deployed HuggingFace detector model'}
            </HelperTextItem>
          </HelperText>
        </FormGroup>

        {/* Type-specific configuration */}
        {guardrailType === 'presidio' && (
          <PresidioConfig config={config} onChange={handleConfigChange} />
        )}
        {guardrailType === 'self_check' && (
          <SelfCheckConfig config={config} onChange={handleConfigChange} position={position} />
        )}
        {guardrailType === 'hf_detector' && (
          <HFDetectorConfig config={config} onChange={handleConfigChange} />
        )}
      </Form>

      {/* Duplicate Guardrail Warning Modal */}
      {showDuplicateWarning && (
        <Modal
          variant={ModalVariant.small}
          title="Guardrail Already Exists"
          isOpen={showDuplicateWarning}
          onClose={() => setShowDuplicateWarning(false)}
          actions={[
            <Button key="edit" variant="primary" onClick={handleEditExisting}>
              Edit Existing Guardrail
            </Button>,
            <Button key="cancel" variant="link" onClick={() => setShowDuplicateWarning(false)}>
              Cancel
            </Button>,
          ]}
        >
          <p>
            A {duplicateGuardrail?.type === 'presidio' ? 'Presidio (PII Detection)' : 'Self-Check'} guardrail
            named "{duplicateGuardrail?.name}" already exists in the {position} stage.
          </p>
          <p style={{ marginTop: '12px' }}>
            Only one guardrail of this type is allowed per stage. Would you like to edit the existing guardrail instead?
          </p>
        </Modal>
      )}
    </Modal>
  )
}

export default GuardrailConfigModal
