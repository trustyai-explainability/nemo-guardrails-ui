import React, { createContext, useContext, useState, ReactNode } from 'react'
import { Node, Edge, Connection, addEdge } from 'reactflow'

interface GuardrailConfig {
  id: string
  type: 'presidio' | 'self_check' | 'hf_detector'
  position: 'input' | 'output'
  name: string
  order?: number  // Order in the sequential flow (optional for backwards compatibility)
  config?: any
}

interface LLMConfig {
  name: string
  endpoint: string
  model_name: string
  api_token?: string
  model_type?: string // e.g., 'main', 'self_check_input', 'self_check_output'
}

interface GuardrailContextType {
  nodes: Node[]
  edges: Edge[]
  guardrails: GuardrailConfig[]
  llmConfig: LLMConfig | null
  setNodes: (nodes: Node[] | ((nodes: Node[]) => Node[])) => void
  setEdges: (edges: Edge[] | ((edges: Edge[]) => Edge[])) => void
  onConnect: (connection: Connection) => void
  addGuardrail: (guardrail: GuardrailConfig, nodeId: string) => void
  updateGuardrail: (guardrailId: string, updates: Partial<GuardrailConfig>) => void
  removeGuardrail: (guardrailId: string) => void
  reorderGuardrails: (reorderedGuardrails: GuardrailConfig[]) => void
  setLLMConfig: (llm: LLMConfig) => void
  resetFlow: () => void
}

const GuardrailContext = createContext<GuardrailContextType | undefined>(undefined)

// Initial flow nodes (handlers will be injected by FlowCanvas)
// All nodes centered at x=400 (with 200px margin from left) for vertical alignment
const initialNodes: Node[] = [
  {
    id: 'input',
    type: 'input',
    position: { x: 350, y: 20 },
    data: { label: 'User Input' },
    draggable: false,
    selectable: false,
  },
  {
    id: 'input-guardrails-container',
    type: 'guardrailContainer',
    position: { x: 100, y: 100 },
    data: {
      label: 'Input Guardrails',
      position: 'input',
      guardrails: [],
    },
    draggable: false,
    selectable: false,
  },
  {
    id: 'model',
    type: 'model',
    position: { x: 300, y: 240 },
    data: {
      label: 'LLM Model (not configured)',
      configured: false,
    },
    draggable: false,
    selectable: false,
  },
  {
    id: 'output-guardrails-container',
    type: 'guardrailContainer',
    position: { x: 100, y: 350 },
    data: {
      label: 'Output Guardrails',
      position: 'output',
      guardrails: [],
    },
    draggable: false,
    selectable: false,
  },
  {
    id: 'output',
    type: 'output',
    position: { x: 350, y: 490 },
    data: { label: 'Response' },
    draggable: false,
    selectable: false,
  },
]

const initialEdges: Edge[] = [
  {
    id: 'e-input-container',
    source: 'input',
    target: 'input-guardrails-container',
    type: 'straight',
    sourceHandle: null,
    targetHandle: null,
  },
  {
    id: 'e-container-model',
    source: 'input-guardrails-container',
    target: 'model',
    type: 'straight',
    sourceHandle: null,
    targetHandle: null,
  },
  {
    id: 'e-model-container',
    source: 'model',
    target: 'output-guardrails-container',
    type: 'straight',
    sourceHandle: null,
    targetHandle: null,
  },
  {
    id: 'e-container-output',
    source: 'output-guardrails-container',
    target: 'output',
    type: 'straight',
    sourceHandle: null,
    targetHandle: null,
  },
]

const STORAGE_KEY = 'nemo-guardrails-ui-state'

// Load from localStorage
const loadFromStorage = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      return JSON.parse(saved)
    }
  } catch (err) {
    console.error('Failed to load from localStorage:', err)
  }
  return null
}

// Save to localStorage
const saveToStorage = (guardrails: GuardrailConfig[], llmConfig: LLMConfig | null) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ guardrails, llmConfig }))
  } catch (err) {
    console.error('Failed to save to localStorage:', err)
  }
}

export const GuardrailProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const savedState = loadFromStorage()
  const [nodes, setNodes] = useState<Node[]>(initialNodes)
  const [edges, setEdges] = useState<Edge[]>(initialEdges)
  const [guardrails, setGuardrails] = useState<GuardrailConfig[]>(savedState?.guardrails || [])
  const [llmConfig, setLLMConfigState] = useState<LLMConfig | null>(savedState?.llmConfig || null)

  // Restore nodes and edges from saved guardrails and LLM config
  React.useEffect(() => {
    if (savedState) {
      // Update model node if LLM is configured
      if (savedState.llmConfig) {
        setNodes((nds) =>
          nds.map((node) => {
            if (node.id === 'model') {
              return {
                ...node,
                data: {
                  ...node.data,
                  label: savedState.llmConfig.name,
                  configured: true,
                  llmConfig: savedState.llmConfig,
                },
              }
            }
            return node
          })
        )
      }

      // Update container nodes with guardrails
      if (savedState.guardrails && savedState.guardrails.length > 0) {
        const inputGuardrails = savedState.guardrails.filter((g: GuardrailConfig) => g.position === 'input')
        const outputGuardrails = savedState.guardrails.filter((g: GuardrailConfig) => g.position === 'output')

        setNodes((nds) =>
          nds.map((node) => {
            if (node.id === 'input-guardrails-container') {
              return {
                ...node,
                data: {
                  ...node.data,
                  guardrails: inputGuardrails.map((g: GuardrailConfig) => ({
                    id: g.id,
                    name: g.name,
                    type: g.type,
                  })),
                },
              }
            }
            if (node.id === 'output-guardrails-container') {
              return {
                ...node,
                data: {
                  ...node.data,
                  guardrails: outputGuardrails.map((g: GuardrailConfig) => ({
                    id: g.id,
                    name: g.name,
                    type: g.type,
                  })),
                },
              }
            }
            return node
          })
        )
      }
    }
  }, [])

  const onConnect = (connection: Connection) => {
    setEdges((eds) => addEdge(connection, eds))
  }

  const addGuardrail = (guardrail: GuardrailConfig, _nodeId: string) => {
    // Add to guardrails list with order
    setGuardrails((prev) => {
      const maxOrder = prev.reduce((max, g) => Math.max(max, g.order || 0), -1)
      const guardrailWithOrder = { ...guardrail, order: maxOrder + 1 }
      const updated = [...prev, guardrailWithOrder]
      saveToStorage(updated, llmConfig)
      return updated
    })

    // Update the container node's guardrails list
    const containerId =
      guardrail.position === 'input' ? 'input-guardrails-container' : 'output-guardrails-container'

    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === containerId) {
          return {
            ...node,
            data: {
              ...node.data,
              guardrails: [
                ...(node.data.guardrails || []),
                {
                  id: guardrail.id,
                  name: guardrail.name,
                  type: guardrail.type,
                },
              ],
            },
          }
        }
        return node
      })
    )
  }

  const updateGuardrail = (guardrailId: string, updates: Partial<GuardrailConfig>) => {
    // Update guardrails list
    setGuardrails((prev) => {
      const updated = prev.map((g) => (g.id === guardrailId ? { ...g, ...updates } : g))
      saveToStorage(updated, llmConfig)
      return updated
    })

    // Update the container node's guardrail display
    setNodes((nds) =>
      nds.map((node) => {
        if (
          node.id === 'input-guardrails-container' ||
          node.id === 'output-guardrails-container'
        ) {
          return {
            ...node,
            data: {
              ...node.data,
              guardrails: (node.data.guardrails || []).map((g: any) =>
                g.id === guardrailId ? { ...g, name: updates.name || g.name, type: updates.type || g.type } : g
              ),
            },
          }
        }
        return node
      })
    )
  }

  const removeGuardrail = (guardrailId: string) => {
    // Remove from guardrails list
    const guardrail = guardrails.find((g) => g.id === guardrailId)
    if (!guardrail) return

    setGuardrails((prev) => {
      const updated = prev.filter((g) => g.id !== guardrailId)
      saveToStorage(updated, llmConfig)
      return updated
    })

    // Update the container node to remove this guardrail
    const containerId =
      guardrail.position === 'input' ? 'input-guardrails-container' : 'output-guardrails-container'

    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === containerId) {
          return {
            ...node,
            data: {
              ...node.data,
              guardrails: (node.data.guardrails || []).filter((g: any) => g.id !== guardrailId),
            },
          }
        }
        return node
      })
    )
  }

  const setLLMConfig = (llm: LLMConfig) => {
    setLLMConfigState(llm)
    saveToStorage(guardrails, llm)
    // Update model node data
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === 'model') {
          return {
            ...node,
            data: {
              ...node.data,
              label: llm.name,
              configured: true,
              llmConfig: llm,
            },
          }
        }
        return node
      })
    )
  }

  const reorderGuardrails = (reorderedGuardrails: GuardrailConfig[]) => {
    // Update order field for each guardrail
    const updated = reorderedGuardrails.map((g, index) => ({
      ...g,
      order: index,
    }))
    setGuardrails(updated)
    saveToStorage(updated, llmConfig)
  }

  const resetFlow = () => {
    setNodes([...initialNodes])
    setEdges([...initialEdges])
    setGuardrails([])
    setLLMConfigState(null)
    // Clear localStorage
    localStorage.removeItem(STORAGE_KEY)
  }

  return (
    <GuardrailContext.Provider
      value={{
        nodes,
        edges,
        guardrails,
        llmConfig,
        setNodes,
        setEdges,
        onConnect,
        addGuardrail,
        updateGuardrail,
        removeGuardrail,
        reorderGuardrails,
        setLLMConfig,
        resetFlow,
      }}
    >
      {children}
    </GuardrailContext.Provider>
  )
}

export const useGuardrailContext = () => {
  const context = useContext(GuardrailContext)
  if (context === undefined) {
    throw new Error('useGuardrailContext must be used within a GuardrailProvider')
  }
  return context
}
