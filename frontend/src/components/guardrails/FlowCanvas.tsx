import React, { useState } from 'react'
import './guardrails.css'
import { useGuardrailContext } from '@/contexts/GuardrailContext'
import {
  Button,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
  Modal,
  ModalVariant,
  Alert,
} from '@patternfly/react-core'
import { RocketIcon, FileCodeIcon, PlusCircleIcon, CogIcon, TrashIcon, UndoIcon, GripVerticalIcon } from '@patternfly/react-icons'
import GuardrailConfigModal from './GuardrailConfigModal'
import ModelSelectorModal from './ModelSelectorModal'
import DeployGuardrailModal from './DeployGuardrailModal'
import PreviewYAMLModal from './PreviewYAMLModal'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

interface FlowCanvasProps {
  onDeploySuccess?: () => void
}

interface SortableGuardrailItemProps {
  guardrail: any
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  position: 'input' | 'output'
}

const SortableGuardrailItem: React.FC<SortableGuardrailItemProps> = ({
  guardrail,
  onEdit,
  onDelete,
  position
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: guardrail.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  const bgColor = position === 'input' ? '#e7f1ff' : '#fff4e5'
  const borderColor = position === 'input' ? '#004080' : '#795600'

  return (
    <div
      ref={setNodeRef}
      style={{
        ...style,
        width: '100%',
      }}
      {...attributes}
    >
      <div style={{
        background: bgColor,
        border: `2px solid ${borderColor}`,
        borderRadius: '4px',
        padding: '10px 12px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
      }}>
        <div {...listeners} style={{ cursor: 'grab', display: 'flex', alignItems: 'center' }}>
          <GripVerticalIcon style={{ color: '#6a6e73', fontSize: '14px' }} />
        </div>
        <div style={{ fontSize: '13px', fontWeight: 500, flex: 1 }}>
          {guardrail.name}
        </div>
        <div style={{ display: 'flex', gap: '2px' }}>
          <Button
            variant="plain"
            icon={<CogIcon />}
            onClick={() => onEdit(guardrail.id)}
            style={{ padding: '4px', minWidth: 'auto', fontSize: '13px' }}
            aria-label="Configure"
          />
          <Button
            variant="plain"
            icon={<TrashIcon />}
            onClick={() => onDelete(guardrail.id)}
            style={{ padding: '4px', minWidth: 'auto', color: '#c9190b', fontSize: '13px' }}
            aria-label="Delete"
          />
        </div>
      </div>
    </div>
  )
}

const FlowCanvas: React.FC<FlowCanvasProps> = ({ onDeploySuccess }) => {
  const context = useGuardrailContext()
  const [isGuardrailModalOpen, setIsGuardrailModalOpen] = useState(false)
  const [isModelModalOpen, setIsModelModalOpen] = useState(false)
  const [isDeployModalOpen, setIsDeployModalOpen] = useState(false)
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false)
  const [selectedPosition, setSelectedPosition] = useState<'input' | 'output'>('input')
  const [editingGuardrailId, setEditingGuardrailId] = useState<string | null>(null)
  const [previewName, setPreviewName] = useState('')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [guardrailToDelete, setGuardrailToDelete] = useState<string | null>(null)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)

  // Sort guardrails by order and split by position
  const sortedGuardrails = [...context.guardrails].sort((a, b) => (a.order || 0) - (b.order || 0))
  const inputGuardrails = sortedGuardrails.filter((g) => g.position === 'input')
  const outputGuardrails = sortedGuardrails.filter((g) => g.position === 'output')

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const handleDragEnd = (event: DragEndEvent, position: 'input' | 'output') => {
    const { active, over } = event

    if (!over || active.id === over.id) {
      return
    }

    const items = position === 'input' ? inputGuardrails : outputGuardrails
    const oldIndex = items.findIndex((item) => item.id === active.id)
    const newIndex = items.findIndex((item) => item.id === over.id)

    if (oldIndex !== -1 && newIndex !== -1) {
      const reorderedItems = arrayMove(items, oldIndex, newIndex)

      // Merge with the other position's guardrails
      const otherItems = position === 'input' ? outputGuardrails : inputGuardrails
      const allReordered = position === 'input'
        ? [...reorderedItems, ...otherItems]
        : [...otherItems, ...reorderedItems]

      context.reorderGuardrails(allReordered)
    }
  }

  const handleAddGuardrail = (position: 'input' | 'output') => {
    setSelectedPosition(position)
    setEditingGuardrailId(null)
    setIsGuardrailModalOpen(true)
  }

  const handleEditGuardrail = (guardrailId: string) => {
    const guardrail = context.guardrails.find((g) => g.id === guardrailId)
    if (guardrail) {
      setSelectedPosition(guardrail.position)
      setEditingGuardrailId(guardrailId)
      setIsGuardrailModalOpen(true)
    }
  }

  const handleDeleteGuardrail = (guardrailId: string) => {
    setGuardrailToDelete(guardrailId)
    setShowDeleteConfirm(true)
  }

  const confirmDelete = () => {
    if (guardrailToDelete) {
      context.removeGuardrail(guardrailToDelete)
    }
    setShowDeleteConfirm(false)
    setGuardrailToDelete(null)
  }

  const handleConfigureModel = () => {
    setIsModelModalOpen(true)
  }

  const handleDeploy = () => {
    if (!context.llmConfig) {
      setValidationError('Please configure the LLM model before deploying')
      return
    }
    setIsDeployModalOpen(true)
  }

  const handlePreview = () => {
    if (!context.llmConfig) {
      setValidationError('Please configure the LLM model before previewing')
      return
    }
    setPreviewName('preview-guardrail')
    setIsPreviewModalOpen(true)
  }

  const handleReset = () => {
    setShowResetConfirm(true)
  }

  const confirmReset = () => {
    context.resetFlow()
    setShowResetConfirm(false)
  }

  return (
    <div style={{ height: '100%', width: '100%' }}>
      <Toolbar style={{ marginBottom: '16px' }}>
        <ToolbarContent>
          <ToolbarItem>
            <Button
              variant="link"
              icon={<UndoIcon />}
              onClick={handleReset}
            >
              New Guardrail
            </Button>
          </ToolbarItem>
          <ToolbarItem variant="separator" />
          <ToolbarItem>
            <Button
              variant="secondary"
              icon={<FileCodeIcon />}
              onClick={handlePreview}
              isDisabled={!context.llmConfig}
            >
              Preview YAML
            </Button>
          </ToolbarItem>
          <ToolbarItem>
            <Button
              variant="primary"
              icon={<RocketIcon />}
              onClick={handleDeploy}
              isDisabled={!context.llmConfig}
            >
              Deploy Guardrail
            </Button>
          </ToolbarItem>
        </ToolbarContent>
      </Toolbar>

      {validationError && (
        <Alert
          variant="warning"
          title="Configuration Required"
          actionClose={<Button variant="plain" onClick={() => setValidationError(null)} />}
          style={{ marginBottom: '16px' }}
        >
          {validationError}
        </Alert>
      )}

      <div style={{
        height: 'calc(100vh - 250px)',
        border: '1px solid #d2d2d2',
        background: '#fafafa',
        position: 'relative',
        overflow: 'auto',
        padding: '40px'
      }}>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0',
          maxWidth: '700px',
          margin: '0 auto',
          position: 'relative'
        }}>
          {/* User Input */}
          <div style={{
            background: '#ffffff',
            border: '1px solid #d2d2d2',
            borderRadius: '4px',
            padding: '10px 20px',
            fontSize: '15px',
            fontWeight: 500,
            zIndex: 1
          }}>
            User Input
          </div>

          {/* Connector line */}
          <div style={{
            width: '2px',
            height: '40px',
            background: '#6a6e73',
            margin: '0'
          }} />

          {/* Input Guardrails Section */}
          <div style={{
            width: '100%',
            maxWidth: '600px',
            background: '#f5f5f5',
            border: '2px solid #d2d2d2',
            borderRadius: '8px',
            padding: '16px',
            minHeight: '80px',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 1
          }}>
            <div style={{
              fontSize: '13px',
              fontWeight: 600,
              color: '#151515',
              marginBottom: inputGuardrails.length > 0 ? '12px' : '8px'
            }}>
              Input Guardrails
            </div>

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={(event) => handleDragEnd(event, 'input')}
            >
              <SortableContext
                items={inputGuardrails.map(g => g.id)}
                strategy={verticalListSortingStrategy}
              >
                <div style={{
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  marginBottom: inputGuardrails.length > 0 ? '12px' : '0'
                }}>
                  {inputGuardrails.map((guardrail) => (
                    <SortableGuardrailItem
                      key={guardrail.id}
                      guardrail={guardrail}
                      onEdit={handleEditGuardrail}
                      onDelete={handleDeleteGuardrail}
                      position="input"
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            {/* Add Input Guardrail Button */}
            <div
              style={{
                background: '#ffffff',
                border: '2px dashed #0066cc',
                borderRadius: '4px',
                padding: '10px 16px',
                width: '100%',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onClick={() => handleAddGuardrail('input')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <PlusCircleIcon style={{ fontSize: '14px', color: '#0066cc' }} />
                <span style={{ fontSize: '13px', color: '#0066cc', fontWeight: 500 }}>
                  Add Input Guardrail
                </span>
              </div>
            </div>
          </div>

          {/* Connector line to model */}
          <div style={{
            width: '2px',
            height: '40px',
            background: '#6a6e73',
          }} />

          {/* Model Node */}
          <div
            style={{
              background: context.llmConfig ? '#e7f6e7' : '#f5f5f5',
              border: context.llmConfig ? '2px solid #1e4620' : '2px dashed #999',
              borderRadius: '4px',
              padding: '12px 20px',
              width: '100%',
              maxWidth: '600px',
              cursor: 'pointer',
              zIndex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
            onClick={handleConfigureModel}
          >
            <div style={{ fontSize: '14px', fontWeight: 500, flex: 1 }}>
              {context.llmConfig ? context.llmConfig.name : 'Configure LLM Model'}
            </div>
            {context.llmConfig && (
              <Button
                variant="plain"
                icon={<CogIcon />}
                onClick={(e) => {
                  e.stopPropagation()
                  handleConfigureModel()
                }}
                style={{ padding: '4px', minWidth: 'auto', fontSize: '13px' }}
                aria-label="Configure Model"
              />
            )}
          </div>

          {/* Connector line */}
          <div style={{
            width: '2px',
            height: '40px',
            background: '#6a6e73',
            margin: '0'
          }} />

          {/* Output Guardrails Section */}
          <div style={{
            width: '100%',
            maxWidth: '600px',
            background: '#f5f5f5',
            border: '2px solid #d2d2d2',
            borderRadius: '8px',
            padding: '16px',
            minHeight: '80px',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 1
          }}>
            <div style={{
              fontSize: '13px',
              fontWeight: 600,
              color: '#151515',
              marginBottom: outputGuardrails.length > 0 ? '12px' : '8px'
            }}>
              Output Guardrails
            </div>

            {/* Add Output Guardrail Button */}
            <div
              style={{
                background: '#ffffff',
                border: '2px dashed #0066cc',
                borderRadius: '4px',
                padding: '10px 16px',
                width: '100%',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: outputGuardrails.length > 0 ? '12px' : '0'
              }}
              onClick={() => handleAddGuardrail('output')}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <PlusCircleIcon style={{ fontSize: '14px', color: '#0066cc' }} />
                <span style={{ fontSize: '13px', color: '#0066cc', fontWeight: 500 }}>
                  Add Output Guardrail
                </span>
              </div>
            </div>

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={(event) => handleDragEnd(event, 'output')}
            >
              <SortableContext
                items={outputGuardrails.map(g => g.id)}
                strategy={verticalListSortingStrategy}
              >
                <div style={{
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}>
                  {outputGuardrails.map((guardrail) => (
                    <SortableGuardrailItem
                      key={guardrail.id}
                      guardrail={guardrail}
                      onEdit={handleEditGuardrail}
                      onDelete={handleDeleteGuardrail}
                      position="output"
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </div>

          {/* Connector line to response */}
          <div style={{
            width: '2px',
            height: '40px',
            background: '#6a6e73',
            margin: '0'
          }} />

          {/* Response */}
          <div style={{
            background: '#ffffff',
            border: '1px solid #d2d2d2',
            borderRadius: '4px',
            padding: '10px 20px',
            fontSize: '15px',
            fontWeight: 500,
            zIndex: 1
          }}>
            Response
          </div>
        </div>
      </div>

      <GuardrailConfigModal
        isOpen={isGuardrailModalOpen}
        onClose={() => {
          setIsGuardrailModalOpen(false)
          setEditingGuardrailId(null)
        }}
        position={selectedPosition}
        editingGuardrailId={editingGuardrailId}
      />

      <ModelSelectorModal
        isOpen={isModelModalOpen}
        onClose={() => setIsModelModalOpen(false)}
      />

      <DeployGuardrailModal
        isOpen={isDeployModalOpen}
        onClose={() => setIsDeployModalOpen(false)}
        onDeploySuccess={onDeploySuccess}
      />

      <PreviewYAMLModal
        isOpen={isPreviewModalOpen}
        onClose={() => setIsPreviewModalOpen(false)}
        guardrailName={previewName}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        variant={ModalVariant.small}
        title="Delete Guardrail?"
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
        Are you sure you want to delete this guardrail from the configuration?
      </Modal>

      {/* Reset Confirmation Modal */}
      <Modal
        variant={ModalVariant.small}
        title="Start New Guardrail?"
        isOpen={showResetConfirm}
        onClose={() => setShowResetConfirm(false)}
        actions={[
          <Button key="confirm" variant="danger" onClick={confirmReset}>
            Reset
          </Button>,
          <Button key="cancel" variant="link" onClick={() => setShowResetConfirm(false)}>
            Cancel
          </Button>,
        ]}
      >
        This will clear the current configuration. Any unsaved changes will be lost.
      </Modal>
    </div>
  )
}

export default FlowCanvas
