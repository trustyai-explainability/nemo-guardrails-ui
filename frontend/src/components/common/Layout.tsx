import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Page,
  Masthead,
  MastheadToggle,
  MastheadMain,
  MastheadBrand,
  MastheadContent,
  PageSidebar,
  PageSidebarBody,
  Nav,
  NavList,
  NavItem,
  PageSection,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
  Text,
  TextContent,
} from '@patternfly/react-core'
import { BarsIcon } from '@patternfly/react-icons'

interface LayoutProps {
  children: React.ReactNode
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const navigate = useNavigate()
  const location = useLocation()
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(true)

  const onNavSelect = (
    _event: React.FormEvent<HTMLInputElement>,
    selectedItem: { itemId: string | number }
  ) => {
    const itemId = selectedItem.itemId as string
    navigate(itemId)
  }

  const Header = (
    <Masthead>
      <MastheadToggle>
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '8px',
          }}
          aria-label="Toggle navigation"
        >
          <BarsIcon />
        </button>
      </MastheadToggle>
      <MastheadMain>
        <MastheadBrand>
          <TextContent>
            <Text component="h1" style={{ color: 'white', fontSize: '1.5rem', margin: 0 }}>
              NeMo Guardrails UI
            </Text>
          </TextContent>
        </MastheadBrand>
      </MastheadMain>
      <MastheadContent>
        <Toolbar id="toolbar" isFullHeight isStatic>
          <ToolbarContent>
            <ToolbarItem>
              <Text component="small" style={{ color: 'white' }}>
                v0.1.0
              </Text>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>
      </MastheadContent>
    </Masthead>
  )

  const Navigation = (
    <Nav onSelect={onNavSelect}>
      <NavList>
        <NavItem itemId="/" isActive={location.pathname === '/'}>
          Dashboard
        </NavItem>
        <NavItem itemId="/detectors" isActive={location.pathname === '/detectors'}>
          Detectors
        </NavItem>
        <NavItem itemId="/llms" isActive={location.pathname === '/llms'}>
          LLMs
        </NavItem>
        <NavItem itemId="/guardrails" isActive={location.pathname === '/guardrails'}>
          Guardrails
        </NavItem>
        <NavItem itemId="/testing" isActive={location.pathname === '/testing'}>
          Testing
        </NavItem>
        <NavItem itemId="/monitoring" isActive={location.pathname === '/monitoring'}>
          Monitoring
        </NavItem>
      </NavList>
    </Nav>
  )

  const Sidebar = (
    <PageSidebar>
      <PageSidebarBody>{Navigation}</PageSidebarBody>
    </PageSidebar>
  )

  return (
    <Page header={Header} sidebar={isSidebarOpen ? Sidebar : undefined}>
      <PageSection>{children}</PageSection>
    </Page>
  )
}

export default Layout
