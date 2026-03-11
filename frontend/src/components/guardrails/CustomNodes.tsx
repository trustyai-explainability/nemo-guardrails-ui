import React from 'react'
import { Handle, Position, NodeProps } from 'reactflow'
import { Button } from '@patternfly/react-core'
import { CogIcon, PlusCircleIcon, TrashIcon } from '@patternfly/react-icons'

interface AddGuardrailNodeData {
  label: string
  position: 'input' | 'output'
  onAdd: (position: 'input' | 'output') => void
}

export const AddGuardrailNode: React.FC<NodeProps<AddGuardrailNodeData>> = ({ data }) => {
  const handleClick = () => {
    if (data.onAdd) {
      data.onAdd(data.position)
    }
  }

  return (
    <div
      style={{
        background: '#ffffff',
        border: '2px dashed #0066cc',
        borderRadius: '4px',
        padding: '6px 12px',
        minWidth: '140px',
        textAlign: 'center',
        cursor: 'pointer',
      }}
      onClick={handleClick}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
        <PlusCircleIcon style={{ fontSize: '16px', color: '#0066cc' }} />
        <span style={{ fontSize: '14px', color: '#0066cc', fontWeight: 500 }}>
          {data.label}
        </span>
      </div>
    </div>
  )
}

interface GuardrailNodeData {
  label: string
  guardrailId: string
  guardrailType: string
  position: 'input' | 'output'
  onEdit: (guardrailId: string) => void
  onDelete: (guardrailId: string) => void
}

export const GuardrailNode: React.FC<NodeProps<GuardrailNodeData>> = ({ data }) => {
  const isInput = data.position === 'input'
  const backgroundColor = isInput ? '#e7f1ff' : '#fff4e5'
  const borderColor = isInput ? '#004080' : '#795600'

  return (
    <div
      style={{
        background: backgroundColor,
        border: `2px solid ${borderColor}`,
        borderRadius: '4px',
        padding: '12px 16px',
        minWidth: '150px',
        position: 'relative',
      }}
    >
      <Handle type="target" position={Position.Top} />
      <div style={{ fontSize: '14px', fontWeight: 500, marginBottom: '8px' }}>
        {data.label}
      </div>
      <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
        <Button
          variant="plain"
          icon={<CogIcon />}
          onClick={() => data.onEdit(data.guardrailId)}
          style={{ padding: '4px', minWidth: 'auto' }}
          aria-label="Configure"
        />
        <Button
          variant="plain"
          icon={<TrashIcon />}
          onClick={() => data.onDelete(data.guardrailId)}
          style={{ padding: '4px', minWidth: 'auto', color: '#c9190b' }}
          aria-label="Delete"
        />
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  )
}

interface ModelNodeData {
  label: string
  configured: boolean
  onClick: () => void
}

export const ModelNode: React.FC<NodeProps<ModelNodeData>> = ({ data }) => {
  const backgroundColor = data.configured ? '#e7f6e7' : '#f5f5f5'
  const borderStyle = data.configured ? '2px solid #1e4620' : '2px dashed #999'

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    data.onClick()
  }

  return (
    <div
      className="nodrag"
      style={{
        background: backgroundColor,
        border: borderStyle,
        borderRadius: '4px',
        padding: '12px 24px',
        minWidth: '200px',
        position: 'relative',
        cursor: 'pointer',
      }}
      onClick={handleClick}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ top: '-1px', left: '50%', transform: 'translateX(-50%)' }}
      />
      <div style={{ fontSize: '16px', fontWeight: 500, marginBottom: data.configured ? '8px' : '0' }}>
        {data.label}
      </div>
      {data.configured && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            variant="plain"
            icon={<CogIcon />}
            onClick={handleClick}
            onMouseDown={(e) => e.stopPropagation()}
            style={{ padding: '4px', minWidth: 'auto' }}
            aria-label="Configure Model"
          />
        </div>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        style={{ bottom: '-1px', left: '50%', transform: 'translateX(-50%)' }}
      />
    </div>
  )
}

// Register node types
export const nodeTypes = {
  addGuardrail: AddGuardrailNode,
  guardrail: GuardrailNode,
  model: ModelNode,
}
