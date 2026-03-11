import React, { useState } from 'react'
import {
  PageSection,
  Title,
  Card,
  CardBody,
  Tabs,
  Tab,
  TabTitleText,
  Alert,
  AlertActionCloseButton,
} from '@patternfly/react-core'
import { GuardrailProvider } from '@/contexts/GuardrailContext'
import FlowCanvas from './FlowCanvas'
import DeployedGuardrailsList from './DeployedGuardrailsList'

const GuardrailsView: React.FC = () => {
  const [activeTabKey, setActiveTabKey] = useState<string | number>(0)
  const [error, setError] = useState<string | null>(null)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  const handleEditGuardrail = () => {
    // Switch to Configure tab after loading guardrail for editing
    setActiveTabKey(0)
  }

  const handleDeploySuccess = () => {
    // Switch to Deployed Guardrails tab after successful deployment
    setActiveTabKey(1)
    // Trigger refresh of the deployed guardrails list
    setRefreshTrigger(prev => prev + 1)
  }

  return (
    <GuardrailProvider>
      <PageSection>
        <Title headingLevel="h1" size="2xl" style={{ marginBottom: '16px' }}>
          Guardrails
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
          <Tab eventKey={0} title={<TabTitleText>Configure</TabTitleText>}>
            <Card style={{ marginTop: '16px' }}>
              <CardBody>
                <p style={{ marginBottom: '16px', color: '#6a6e73' }}>
                  Design your guardrail flow by adding input/output guardrails and configuring the
                  LLM model. When ready, click "Deploy Guardrail" to create a new deployment.
                </p>
                <FlowCanvas onDeploySuccess={handleDeploySuccess} />
              </CardBody>
            </Card>
          </Tab>

          <Tab eventKey={1} title={<TabTitleText>Deployed Guardrails</TabTitleText>}>
            <Card style={{ marginTop: '16px' }}>
              <CardBody>
                <DeployedGuardrailsList onError={setError} onEditGuardrail={handleEditGuardrail} refreshTrigger={refreshTrigger} />
              </CardBody>
            </Card>
          </Tab>
        </Tabs>
      </PageSection>
    </GuardrailProvider>
  )
}

export default GuardrailsView
