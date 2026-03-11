import React, { useState, useEffect } from 'react'
import {
  FormGroup,
  FormSelect,
  FormSelectOption,
  Slider,
  HelperText,
  HelperTextItem,
} from '@patternfly/react-core'
import { detectorsApi, DetectorResponse } from '@/api/detectors'

interface HFDetectorConfigProps {
  config: any
  onChange: (config: any) => void
}

const HFDetectorConfig: React.FC<HFDetectorConfigProps> = ({ config, onChange }) => {
  const [detectors, setDetectors] = useState<DetectorResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDetector, setSelectedDetector] = useState<string>(
    config.detector_name || ''
  )
  const [threshold, setThreshold] = useState<number>(config.threshold || 0.5)

  useEffect(() => {
    loadDetectors()
  }, [])

  const loadDetectors = async () => {
    try {
      const data = await detectorsApi.list()
      setDetectors(data.filter((d) => d.status === 'Running'))
    } catch (err) {
      console.error('Failed to load detectors:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleDetectorChange = (detectorName: string) => {
    setSelectedDetector(detectorName)
    const detector = detectors.find((d) => d.name === detectorName)
    if (detector) {
      onChange({
        ...config,
        detector_name: detector.name,
        detector_endpoint: detector.endpoint,
      })
    }
  }

  const handleThresholdChange = (value: number) => {
    setThreshold(value)
    onChange({ ...config, threshold: value })
  }

  return (
    <>
      <FormGroup label="Detector" isRequired fieldId="detector" style={{ marginBottom: '20px' }}>
        <FormSelect
          id="detector"
          value={selectedDetector}
          onChange={(_event, value) => handleDetectorChange(value as string)}
          isDisabled={loading}
        >
          <FormSelectOption value="" label="Select a detector" isPlaceholder />
          {detectors.map((detector) => (
            <FormSelectOption
              key={detector.name}
              value={detector.name}
              label={`${detector.name} (${detector.hf_repo})`}
            />
          ))}
        </FormSelect>
        <HelperText>
          <HelperTextItem>
            {loading
              ? 'Loading detectors...'
              : detectors.length === 0
              ? 'No running detectors found. Deploy a detector first.'
              : `${detectors.length} running detectors available`}
          </HelperTextItem>
        </HelperText>
      </FormGroup>

      <FormGroup label="Detection Threshold" fieldId="threshold" style={{ marginBottom: '0' }}>
        <Slider
          value={threshold}
          onChange={(_event, value) => handleThresholdChange(value)}
          min={0}
          max={1}
          step={0.1}
          showBoundaries
          showTicks
        />
        <HelperText>
          <HelperTextItem>
            Current: {threshold.toFixed(1)} - Scores above this threshold will trigger the
            guardrail
          </HelperTextItem>
        </HelperText>
      </FormGroup>
    </>
  )
}

export default HFDetectorConfig
