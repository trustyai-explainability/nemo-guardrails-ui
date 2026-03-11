import React from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import Layout from './components/common/Layout'
import DetectorsView from './components/detectors/DetectorsView'
import LLMsView from './components/llms/LLMsView'
import GuardrailsView from './components/guardrails/GuardrailsView'

// Placeholder views
const DashboardView = () => <div>Dashboard - Coming Soon</div>
const TestingView = () => <div>Testing - Coming in Phase 6</div>
const MonitoringView = () => <div>Monitoring - Coming Soon</div>

const App: React.FC = () => {
  return (
    <Router>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardView />} />
          <Route path="/detectors" element={<DetectorsView />} />
          <Route path="/llms" element={<LLMsView />} />
          <Route path="/guardrails" element={<GuardrailsView />} />
          <Route path="/testing" element={<TestingView />} />
          <Route path="/monitoring" element={<MonitoringView />} />
        </Routes>
      </Layout>
    </Router>
  )
}

export default App
