import React, { useState } from 'react'
import {
  FormGroup,
  Checkbox,
} from '@patternfly/react-core'

interface PresidioConfigProps {
  config: any
  onChange: (config: any) => void
}

const PII_ENTITIES = [
  'EMAIL_ADDRESS',
  'PHONE_NUMBER',
  'PERSON',
  'LOCATION',
  'CREDIT_CARD',
  'US_SSN',
  'IP_ADDRESS',
  'IBAN_CODE',
  'URL',
  'MEDICAL_LICENSE',
  'US_DRIVER_LICENSE',
  'US_PASSPORT',
  'DATE_TIME',
]

const PresidioConfig: React.FC<PresidioConfigProps> = ({ config, onChange }) => {
  const [selectedEntities, setSelectedEntities] = useState<string[]>(
    config.entities || ['EMAIL_ADDRESS', 'PERSON']
  )

  // Set default entities on mount if not already set
  React.useEffect(() => {
    if (!config.entities) {
      onChange({ entities: ['EMAIL_ADDRESS', 'PERSON'] })
    }
  }, [])

  const handleToggle = (entity: string) => {
    const updated = selectedEntities.includes(entity)
      ? selectedEntities.filter((e) => e !== entity)
      : [...selectedEntities, entity]

    setSelectedEntities(updated)
    onChange({ entities: updated })
  }

  return (
    <FormGroup label="PII Entities to Detect" isRequired fieldId="entities" style={{ marginBottom: '0' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '8px' }}>
        {PII_ENTITIES.map((entity) => (
          <Checkbox
            key={entity}
            id={`entity-${entity}`}
            label={entity.replace(/_/g, ' ')}
            isChecked={selectedEntities.includes(entity)}
            onChange={() => handleToggle(entity)}
          />
        ))}
      </div>
    </FormGroup>
  )
}

export default PresidioConfig
