import React from 'react'
import { Handle, Position, NodeProps } from 'reactflow'
import { Button } from '@patternfly/react-core'
import { CogIcon, PlusCircleIcon, TrashIcon } from '@patternfly/react-icons'

interface GuardrailContainerData {
  label: string
  position: 'input' | 'output'
  guardrails: Array<{
    id: string
    name: string
    type: string
  }>
  onAddGuardrail: (position: 'input' | 'output') => void
  onEditGuardrail: (guardrailId: string) => void
  onDeleteGuardrail: (guardrailId: string) => void
}

export const GuardrailContainerNode: React.FC<NodeProps<GuardrailContainerData>> = ({ data }) => {
  const handleEditClick = (e: React.MouseEvent, guardrailId: string) => {
    e.stopPropagation()
    data.onEditGuardrail(guardrailId)
  }

  const handleDeleteClick = (e: React.MouseEvent, guardrailId: string) => {
    e.stopPropagation()
    data.onDeleteGuardrail(guardrailId)
  }

  const handleAddClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    data.onAddGuardrail(data.position)
  }

  return (
    <div
      className="nodrag"
      style={{
        background: '#f5f5f5',
        border: '2px solid #d2d2d2',
        borderRadius: '8px',
        padding: '16px',
        minWidth: '600px',
        minHeight: '120px',
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={{ top: '-1px', left: '50%', transform: 'translateX(-50%)' }}
      />

      <div style={{ marginBottom: '12px', fontSize: '14px', fontWeight: 600, color: '#151515' }}>
        {data.label}
      </div>

      <div
        style={{
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        {data.guardrails.map((guardrail) => (
          <div
            key={guardrail.id}
            style={{
              background: data.position === 'input' ? '#e7f1ff' : '#fff4e5',
              border: `2px solid ${data.position === 'input' ? '#004080' : '#795600'}`,
              borderRadius: '4px',
              padding: '12px 16px',
              minWidth: '150px',
              position: 'relative',
            }}
          >
            <div style={{ fontSize: '14px', fontWeight: 500, marginBottom: '8px' }}>
              {guardrail.name}
            </div>
            <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
              <Button
                variant="plain"
                icon={<CogIcon />}
                onClick={(e) => handleEditClick(e, guardrail.id)}
                onMouseDown={(e) => e.stopPropagation()}
                style={{ padding: '4px', minWidth: 'auto' }}
                aria-label="Configure"
              />
              <Button
                variant="plain"
                icon={<TrashIcon />}
                onClick={(e) => handleDeleteClick(e, guardrail.id)}
                onMouseDown={(e) => e.stopPropagation()}
                style={{ padding: '4px', minWidth: 'auto', color: '#c9190b' }}
                aria-label="Delete"
              />
            </div>
          </div>
        ))}

        <div
          className="nodrag"
          style={{
            background: '#ffffff',
            border: '2px dashed #0066cc',
            borderRadius: '4px',
            padding: '12px 16px',
            minWidth: '140px',
            minHeight: '60px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onClick={handleAddClick}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <PlusCircleIcon style={{ fontSize: '16px', color: '#0066cc' }} />
            <span style={{ fontSize: '14px', color: '#0066cc', fontWeight: 500 }}>
              Add Guardrail
            </span>
          </div>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        style={{ bottom: '-1px', left: '50%', transform: 'translateX(-50%)' }}
      />
    </div>
  )
}

export const containerNodeTypes = {
  guardrailContainer: GuardrailContainerNode,
}
