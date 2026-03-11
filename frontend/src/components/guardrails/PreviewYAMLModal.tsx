import React, { useState, useEffect } from 'react'
import {
  Modal,
  ModalVariant,
  Button,
  Tabs,
  Tab,
  TabTitleText,
  Alert,
  Spinner,
  CodeBlock,
  CodeBlockCode,
} from '@patternfly/react-core'
import { useGuardrailContext } from '@/contexts/GuardrailContext'
import { GuardrailCreateRequest, GuardrailConfig as ApiGuardrailConfig } from '@/api/guardrails'

interface PreviewYAMLModalProps {
  isOpen: boolean
  onClose: () => void
  guardrailName: string
  guardrailDescription?: string
}

const PreviewYAMLModal: React.FC<PreviewYAMLModalProps> = ({
  isOpen,
  onClose,
  guardrailName,
  guardrailDescription,
}) => {
  const context = useGuardrailContext()
  const [activeTabKey, setActiveTabKey] = useState<string | number>(0)
  const [previews, setPreviews] = useState<{ [key: string]: string }>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen && guardrailName) {
      generatePreviews()
    }
  }, [isOpen, guardrailName])

  const generatePreviews = async () => {
    if (!context.llmConfig) {
      setError('LLM configuration is missing')
      return
    }

    setLoading(true)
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
              api_token: g.config.api_token,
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
        name: guardrailName.trim(),
        description: guardrailDescription?.trim() || undefined,
        llm: {
          name: context.llmConfig.name,
          endpoint: context.llmConfig.endpoint,
          model_name: context.llmConfig.model_name,
          api_key_secret: context.llmConfig.api_token ? 'api-token-secret' : undefined,
        },
        guardrails: apiGuardrails,
        flow: {
          nodes: context.nodes,
          edges: context.edges,
        },
      }

      // Call backend to generate configs (we'll need a new endpoint for preview)
      // For now, we'll create a mock preview based on the request
      const configMap = generateConfigMapPreview(request)
      const nemoguardrailsCR = generateNemoGuardrailsCRPreview(request)
      const secrets = generateSecretsPreview(request)

      const previews: { [key: string]: string } = {
        'configmap.yaml': configMap,
        'nemoguardrails-cr.yaml': nemoguardrailsCR,
      }

      if (secrets) {
        previews['secrets.yaml'] = secrets
      }

      setPreviews(previews)
    } catch (err: any) {
      setError(err.message || 'Failed to generate preview')
    } finally {
      setLoading(false)
    }
  }

  const generateConfigMapPreview = (request: GuardrailCreateRequest): string => {
    let yaml = `apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: nemo-config-${request.name}\ndata:\n  config.yaml: |\n`

    // Generate config.yaml content (indented by 4 spaces)
    const configContent = generateConfigYamlContent(request)
    yaml += configContent.split('\n').map(line => line ? `    ${line}` : '').join('\n')

    // Generate prompts.yml if there are self-check guardrails
    const promptsContent = generatePromptsYmlContent(request)
    if (promptsContent) {
      yaml += `\n  prompts.yml: |\n`
      yaml += promptsContent.split('\n').map(line => line ? `    ${line}` : '').join('\n')
    }

    // Generate rails.co if there are HF detector guardrails
    const railsContent = generateRailsCoContent(request)
    if (railsContent) {
      yaml += `\n  rails.co: |\n`
      yaml += railsContent.split('\n').map(line => line ? `    ${line}` : '').join('\n')
    }

    // Generate actions.py if there are HF detector guardrails
    const actionsContent = generateActionsPyContent(request)
    if (actionsContent) {
      yaml += `\n  actions.py: |\n`
      yaml += actionsContent.split('\n').map(line => line ? `    ${line}` : '').join('\n')
    }

    return yaml
  }

  const generateConfigYamlContent = (request: GuardrailCreateRequest): string => {
    // This is a simplified preview - ideally the backend would generate this
    let yaml = `models:\n`
    yaml += `  - type: main\n`
    yaml += `    engine: openai\n`
    yaml += `    parameters:\n`
    yaml += `      openai_api_base: "${request.llm.endpoint}"\n`
    yaml += `      model_name: "${request.llm.model_name}"\n`

    // Add api_key_env_var if token is configured
    if (request.llm.api_key_secret) {
      yaml += `      api_key_env_var: "GUARDRAILS_API_TOKEN_MAIN"\n`
    }

    // Add self-check models (always include them for proper API token handling)
    const selfCheckGuardrails = request.guardrails.filter((g) => g.type === 'self_check')
    selfCheckGuardrails.forEach((g) => {
      if (g.self_check_config) {
        const modelType = g.position === 'input' ? 'self_check_input' : 'self_check_output'
        yaml += `  - type: ${modelType}\n`
        yaml += `    engine: openai\n`
        yaml += `    parameters:\n`
        yaml += `      openai_api_base: "${g.self_check_config.llm_endpoint}"\n`
        yaml += `      model_name: "${g.self_check_config.model_name}"\n`

        // Add api_key_env_var for self-check models if token is configured
        if (g.self_check_config.api_token) {
          const envVarName = `GUARDRAILS_API_TOKEN_${modelType.toUpperCase()}`
          yaml += `      api_key_env_var: "${envVarName}"\n`
        }
      }
    })

    yaml += `\nrails:\n`

    const inputGuardrails = request.guardrails.filter((g) => g.position === 'input')
    const outputGuardrails = request.guardrails.filter((g) => g.position === 'output')

    if (inputGuardrails.length > 0) {
      yaml += `  input:\n`
      yaml += `    flows:\n`
      inputGuardrails.forEach((g) => {
        if (g.type === 'presidio') {
          yaml += `      - detect sensitive data on input\n`
        } else if (g.type === 'self_check') {
          yaml += `      - self check input\n`
        } else if (g.type === 'hf_detector') {
          yaml += `      - check ${g.name} on input\n`
        }
      })
    }

    if (outputGuardrails.length > 0) {
      yaml += `  output:\n`
      yaml += `    flows:\n`
      outputGuardrails.forEach((g) => {
        if (g.type === 'presidio') {
          yaml += `      - detect sensitive data on output\n`
        } else if (g.type === 'self_check') {
          yaml += `      - self check output\n`
        } else if (g.type === 'hf_detector') {
          yaml += `      - check ${g.name} on output\n`
        }
      })
    }

    // Add Presidio config if present
    const presidioGuardrails = request.guardrails.filter((g) => g.type === 'presidio')
    if (presidioGuardrails.length > 0) {
      yaml += `  config:\n`
      yaml += `    sensitive_data_detection:\n`

      const inputPresidio = presidioGuardrails.filter((g) => g.position === 'input')
      if (inputPresidio.length > 0 && inputPresidio[0].presidio_config && inputPresidio[0].presidio_config.entities && inputPresidio[0].presidio_config.entities.length > 0) {
        yaml += `      input:\n`
        yaml += `        entities:\n`
        inputPresidio[0].presidio_config.entities.forEach((entity: string) => {
          yaml += `          - ${entity}\n`
        })
      }

      const outputPresidio = presidioGuardrails.filter((g) => g.position === 'output')
      if (outputPresidio.length > 0 && outputPresidio[0].presidio_config && outputPresidio[0].presidio_config.entities && outputPresidio[0].presidio_config.entities.length > 0) {
        yaml += `      output:\n`
        yaml += `        entities:\n`
        outputPresidio[0].presidio_config.entities.forEach((entity: string) => {
          yaml += `          - ${entity}\n`
        })
      }
    }

    return yaml
  }

  const generatePromptsYmlContent = (request: GuardrailCreateRequest): string | null => {
    const selfCheckGuardrails = request.guardrails.filter((g) => g.type === 'self_check')
    if (selfCheckGuardrails.length === 0) {
      return null
    }

    let yaml = `prompts:\n`

    selfCheckGuardrails.forEach((g) => {
      if (g.self_check_config && g.self_check_config.prompt) {
        const task = g.position === 'input' ? 'self_check_input' : 'self_check_output'
        yaml += `  - task: ${task}\n`
        yaml += `    content: |\n`
        const promptLines = g.self_check_config.prompt.split('\n')
        promptLines.forEach(line => {
          yaml += `      ${line}\n`
        })
      }
    })

    return yaml
  }

  const generateRailsCoContent = (request: GuardrailCreateRequest): string | null => {
    const hfGuardrails = request.guardrails.filter((g) => g.type === 'hf_detector')
    if (hfGuardrails.length === 0) {
      return null
    }

    let colang = ``

    hfGuardrails.forEach((g) => {
      if (g.hf_detector_config) {
        const flowName = `check_${g.name.toLowerCase().replace(/\s+/g, '_')}`
        const actionName = `execute_${g.name.toLowerCase().replace(/\s+/g, '_')}`

        colang += `define flow ${flowName}\n`
        colang += `  $result = execute ${actionName}\n`
        colang += `  if $result == "blocked"\n`
        colang += `    bot inform ${g.name.toLowerCase().replace(/\s+/g, '_')}_blocked\n`
        colang += `    stop\n\n`

        colang += `define bot inform ${g.name.toLowerCase().replace(/\s+/g, '_')}_blocked\n`
        colang += `  "This content was blocked by ${g.name}."\n\n`
      }
    })

    return colang
  }

  const generateActionsPyContent = (request: GuardrailCreateRequest): string | null => {
    const hfGuardrails = request.guardrails.filter((g) => g.type === 'hf_detector')
    if (hfGuardrails.length === 0) {
      return null
    }

    let python = `from typing import Optional\nfrom nemoguardrails.actions import action\nimport aiohttp\nimport os\n\n`

    hfGuardrails.forEach((g) => {
      if (g.hf_detector_config) {
        const actionName = `execute_${g.name.toLowerCase().replace(/\s+/g, '_')}`
        const varName = g.position === 'input' ? 'user_message' : 'bot_message'

        python += `@action(is_system_action=True)\n`
        python += `async def ${actionName}(context: Optional[dict] = None) -> str:\n`
        python += `    """Check content using ${g.name}."""\n`
        python += `    ${varName} = context.get("${varName}", "")\n`
        python += `    \n`
        python += `    # Use internal Kubernetes service URL with port 8000\n`
        python += `    namespace = os.environ.get("NAMESPACE", "model-namespace")\n`
        python += `    detector_name = "${g.hf_detector_config.detector_name}"\n`
        python += `    endpoint = f"http://{detector_name}-predictor.{namespace}.svc.cluster.local:8000/api/v1/text/contents"\n`
        python += `    threshold = ${g.hf_detector_config.threshold}\n\n`
        python += `    payload = {\n`
        python += `        "contents": [${varName}],\n`
        python += `        "detector_params": {}\n`
        python += `    }\n\n`
        python += `    async with aiohttp.ClientSession() as session:\n`
        python += `        async with session.post(endpoint, json=payload) as response:\n`
        python += `            results = await response.json()\n`
        python += `            # Response is nested array: [[{detection objects}]]\n`
        python += `            if results and len(results) > 0 and len(results[0]) > 0:\n`
        python += `                for detection in results[0]:\n`
        python += `                    score = detection.get("score", 0)\n`
        python += `                    if score > threshold:\n`
        python += `                        return "blocked"\n`
        python += `    return "allowed"\n\n`
      }
    })

    return python
  }

  const generateSecretsPreview = (request: GuardrailCreateRequest): string | null => {
    const secrets: string[] = []

    // Main model token
    if (request.llm.api_key_secret) {
      secrets.push(`apiVersion: v1\nkind: Secret\nmetadata:\n  name: guardrails-api-token-main\ntype: Opaque\nstringData:\n  token: "***"`)
    }

    // Self-check model tokens
    const selfCheckGuardrails = request.guardrails.filter((g) => g.type === 'self_check')
    selfCheckGuardrails.forEach((g) => {
      if (g.self_check_config && g.self_check_config.api_token) {
        const modelType = g.position === 'input' ? 'self_check_input' : 'self_check_output'
        const secretName = `guardrails-api-token-${modelType.toLowerCase()}`
        secrets.push(`---\napiVersion: v1\nkind: Secret\nmetadata:\n  name: ${secretName}\ntype: Opaque\nstringData:\n  token: "***"`)
      }
    })

    if (secrets.length === 0) {
      return null
    }

    return secrets.join('\n')
  }

  const generateNemoGuardrailsCRPreview = (request: GuardrailCreateRequest): string => {
    let yaml = `apiVersion: trustyai.opendatahub.io/v1alpha1\n`
    yaml += `kind: NemoGuardrails\n`
    yaml += `metadata:\n`
    yaml += `  name: ${request.name}\n`
    yaml += `  labels:\n`
    yaml += `    app: nemo-guardrails-ui\n`
    yaml += `  annotations:\n`
    yaml += `    security.opendatahub.io/enable-auth: 'true'\n`
    yaml += `spec:\n`
    yaml += `  nemoConfigs:\n`
    yaml += `    - name: ${request.name}\n`
    yaml += `      configMaps:\n`
    yaml += `        - nemo-config-${request.name}\n`

    // Add env vars for API tokens and namespace
    const envVars: string[] = []

    // Add NAMESPACE env var for detector service URLs
    const hfGuardrails = request.guardrails.filter((g) => g.type === 'hf_detector')
    if (hfGuardrails.length > 0) {
      envVars.push(`    - name: "NAMESPACE"\n` +
                    `      valueFrom:\n` +
                    `        fieldRef:\n` +
                    `          fieldPath: "metadata.namespace"`)
    }

    // Main model token
    if (request.llm.api_key_secret) {
      envVars.push(`    - name: "GUARDRAILS_API_TOKEN_MAIN"\n` +
                    `      valueFrom:\n` +
                    `        secretKeyRef:\n` +
                    `          name: "guardrails-api-token-main"\n` +
                    `          key: "token"`)
    }

    // Self-check model tokens
    const selfCheckGuardrails = request.guardrails.filter((g) => g.type === 'self_check')
    selfCheckGuardrails.forEach((g) => {
      if (g.self_check_config && g.self_check_config.api_token) {
        const modelType = g.position === 'input' ? 'self_check_input' : 'self_check_output'
        const envVarName = `GUARDRAILS_API_TOKEN_${modelType.toUpperCase()}`
        const secretName = `guardrails-api-token-${modelType.toLowerCase()}`

        envVars.push(`    - name: "${envVarName}"\n` +
                      `      valueFrom:\n` +
                      `        secretKeyRef:\n` +
                      `          name: "${secretName}"\n` +
                      `          key: "token"`)
      }
    })

    if (envVars.length > 0) {
      yaml += `  env:\n`
      yaml += envVars.join('\n') + '\n'
    }

    return yaml
  }

  return (
    <Modal
      variant={ModalVariant.large}
      title="Preview Guardrail Configuration"
      isOpen={isOpen}
      onClose={onClose}
      actions={[
        <Button key="close" variant="primary" onClick={onClose}>
          Close
        </Button>,
      ]}
    >
      {error && (
        <Alert variant="danger" title="Error" style={{ marginBottom: '16px' }}>
          {error}
        </Alert>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '32px' }}>
          <Spinner size="lg" />
          <div style={{ marginTop: '16px' }}>Generating preview...</div>
        </div>
      ) : (
        <>
          <Tabs
            activeKey={activeTabKey}
            onSelect={(_event, tabIndex) => setActiveTabKey(tabIndex)}
          >
            {Object.entries(previews).map(([filename, content], index) => (
              <Tab
                key={filename}
                eventKey={index}
                title={<TabTitleText>{filename}</TabTitleText>}
              >
                <div style={{ marginTop: '16px' }}>
                  <CodeBlock>
                    <CodeBlockCode>
                      {content}
                    </CodeBlockCode>
                  </CodeBlock>
                </div>
              </Tab>
            ))}
          </Tabs>
        </>
      )}
    </Modal>
  )
}

export default PreviewYAMLModal
