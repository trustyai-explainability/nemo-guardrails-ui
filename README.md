# NeMo Guardrails UI

A web-based UI for managing NeMo Guardrails deployments in OpenShift/Kubernetes.

> 🚀 **New to this project?** Start with [QUICKSTART.md](QUICKSTART.md) for complete deployment workflow

## Recent Updates

### March 2026 - Sequential Flow & UX Improvements
- ✨ **Redesigned UI** - Sequential flow editor matching NeMo's execution model
- 🎯 **Drag-and-drop** - Reorder guardrails within input/output sections
- 🔒 **Backend proxy** - Secure testing without browser network prompts
- ✅ **True pod status** - Status only shows "Running" when all containers ready
- 💾 **Edit deployed guardrails** - Full configuration persistence and restoration
- 🎨 **Modal confirmations** - Replaced browser alerts with PatternFly modals
- ⏱️ **Countdown timer** - Auto-redirect to status page after deployment
- 📚 **Detector registry** - Curated models with labels and parameter counts

### February 2026 - Initial Release
- 🎉 Complete workflow: Deploy detectors → Configure guardrails → Test → Monitor
- 🔍 Auto-detect LLMs from InferenceServices
- 🛡️ Support for Presidio, Self-Check, and HF Detector guardrails

## Overview

This application provides an intuitive interface to:
- **Deploy HuggingFace detector runtimes** with curated model registry including labels and parameter counts
- **Discover and manage LLM endpoints** - auto-detect InferenceServices or configure manually
- **Create guardrail configurations** through a sequential flow editor with drag-and-drop reordering
- **Test guardrails** securely via backend proxy with visual pass/fail feedback
- **Deploy guardrails** as Kubernetes resources (ConfigMaps + NemoGuardrails CRs)
- **Edit deployed guardrails** with full configuration persistence and restoration

## Key Features

### Sequential Flow Design
- **Accurate representation** of how NeMo Guardrails actually executes (sequential, not parallel)
- **Visual flow**: User Input → Input Guardrails (ordered) → LLM → Output Guardrails (ordered) → Response
- **Drag-and-drop reordering** of guardrails within input/output sections
- **Tightly grouped UI** with container boxes showing execution order clearly

### Guardrail Types
1. **Presidio PII Detection** - Detect and block sensitive data (emails, names, SSN, etc.)
2. **Self-Check** - Use an LLM to validate input/output with custom prompts
3. **HuggingFace Detectors** - Custom ML models for prompt injection, jailbreak detection, toxicity, etc.

### Detector Registry
Curated registry of popular HuggingFace models with:
- Model descriptions and use cases
- Pre-configured safe labels (SAFE/UNSAFE, INJECTION/SAFE, etc.)
- Parameter counts for resource planning
- Verified metadata for quick deployment

### Smart Status Management
- **True pod readiness** - Status only shows "Running" when all containers are ready (2/2)
- **Auto-refresh** - Deployment list updates every 5 seconds to show current status
- **Configuration persistence** - Edit deployed guardrails and restore exact settings

### User Experience Improvements
- **Modal confirmations** instead of browser alerts for better UX
- **Countdown timer** after deployment showing automatic redirect to status page
- **Backend proxy** for guardrail testing (no browser local network prompts)
- **Validation feedback** with inline alerts and warnings

### Architecture

The application uses a **multi-container pod** design where the frontend and backend run as separate containers in the same pod:

**Benefits:**
- **Simplified networking**: Frontend proxies to backend via `localhost`, no service discovery needed
- **Resource efficiency**: Single pod reduces overhead compared to separate deployments
- **Atomic deployments**: Frontend and backend are deployed/scaled together
- **Tighter coupling**: Reflects the tight relationship between UI and API

**Container communication:**
- Frontend (nginx) listens on port 80, serves React SPA
- Backend (FastAPI) listens on port 8000
- nginx proxies `/api/*` requests to `localhost:8000`
- Only frontend port is exposed via Kubernetes Service

## Technology Stack

- **Frontend**: React + TypeScript with PatternFly UI components + @dnd-kit for drag-and-drop
- **Backend**: Python FastAPI with Kubernetes Python client + httpx for proxy requests
- **Deployment**: Single pod with multi-container design (frontend + backend), ServiceAccount for K8s API access
- **Dependencies**:
  - `@dnd-kit/core`, `@dnd-kit/sortable` - Drag-and-drop functionality
  - `httpx` - Async HTTP client for backend proxy
  - `nemoguardrails` - NeMo Guardrails Python library for config models

## Using the Application

### 1. Deploy Detectors (Optional)
If using HuggingFace detector guardrails:
1. Navigate to **Detectors** tab → **Browse Registry**
2. Select a model (e.g., "Prompt Injection Detection")
3. Review model details (parameters, labels, description)
4. Click **Deploy** and wait for status to show "Running"

### 2. Configure LLM
1. Go to **LLMs** tab
2. Either:
   - Auto-detected InferenceServices appear automatically
   - Click **Add Manual LLM** to configure a custom endpoint

### 3. Create Guardrail Configuration
1. Navigate to **Guardrails** tab → **Configure** subtab
2. Click **Configure LLM Model** to select your LLM
3. Add guardrails:
   - Click **Add Input Guardrail** or **Add Output Guardrail**
   - Choose type: Presidio, Self-Check, or HF Detector
   - Configure settings (entities, prompts, thresholds)
4. **Reorder guardrails** by dragging them within their section (input/output)
5. Click **Preview YAML** to review the generated configuration
6. Click **Deploy Guardrail**:
   - Enter a unique name (DNS-1123 format)
   - Add optional description
   - Wait for 5-second countdown, then redirected to status page

### 4. Monitor & Test
1. In **Deployed** subtab, watch status change from "Pending" to "Running"
2. Once "Running", click **Test**:
   - Enter a test query
   - View results showing if blocked or allowed
   - See raw response with finish reason
3. Click **Edit** to modify a deployed guardrail (loads exact configuration)
4. Click **Delete** to remove a deployment (with confirmation modal)

### 5. Edit Deployed Guardrails
1. Click **Edit** on any deployed guardrail
2. Configuration loads exactly as deployed (including prompts, entities, order)
3. Make changes in the flow editor
4. Deploy as a new version or update existing (delete old, deploy new)

## Project Structure

```
nemo-guardrails-ui/
├── backend/                 # FastAPI backend
│   ├── app/
│   │   ├── api/v1/         # API endpoints
│   │   ├── models/         # Pydantic models
│   │   ├── services/       # Business logic
│   │   └── utils/          # Code generation utilities
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/                # React frontend
│   ├── src/
│   │   ├── api/            # API client
│   │   ├── components/     # React components
│   │   ├── contexts/       # React contexts
│   │   └── types/          # TypeScript types
│   ├── package.json
│   └── Dockerfile
└── deploy/k8s/             # Kubernetes manifests
    ├── serviceaccount.yaml
    ├── rbac.yaml
    ├── deployment.yaml     # Combined frontend + backend pod
    └── route.yaml
```

## Development Setup

### Prerequisites

- Python 3.11+
- Node.js 18+
- Kubernetes cluster with:
  - KServe (for InferenceService support)
  - NeMo Guardrails CRD installed
  - ServiceAccount with appropriate RBAC

### Backend Development

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Run development server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at `http://localhost:8000`
API documentation at `http://localhost:8000/docs`

### Frontend Development

```bash
cd frontend

# Install dependencies
npm install

# Run development server
npm run dev
```

The UI will be available at `http://localhost:3000`

## Build and Deployment

> 📖 **Build Guide**: See [BUILD.md](BUILD.md) for image building and registry setup
> 📖 **Deployment Guide**: See [DEPLOYMENT.md](DEPLOYMENT.md) for Kubernetes deployment

### Quick Start

#### Build and Push Images

```bash
# Login to Quay.io
podman login quay.io

# Build and push (default: latest tag)
make push

# Build and push with specific tag
make push TAG=v0.1.0
```

Images are pushed to:
- `quay.io/rgeada/nemo-guardrails-ui-backend:latest`
- `quay.io/rgeada/nemo-guardrails-ui-frontend:latest`

### Deploy to Kubernetes/OpenShift

```bash
# Switch to your OpenShift project
oc project my-project

# Deploy using Makefile (recommended - uses current namespace)
make deploy

# Or deploy to specific namespace
make deploy NAMESPACE=my-namespace

# Manual deployment (uses current context namespace)
kubectl apply -f deploy/k8s/serviceaccount.yaml
kubectl apply -f deploy/k8s/rbac.yaml
kubectl apply -f deploy/k8s/deployment.yaml
kubectl apply -f deploy/k8s/route.yaml  # OpenShift only

# Check deployment status
kubectl get pods -l app=nemo-guardrails-ui
kubectl get svc -l app=nemo-guardrails-ui

# The pod will have 2 containers: backend and frontend
kubectl get pod -l app=nemo-guardrails-ui -o jsonpath='{.items[0].spec.containers[*].name}'
```

**Namespace Handling:**
- The Makefile auto-detects your current namespace from `oc project` or kubectl context
- YAML files don't have namespace hardcoded, so they deploy to your current context
- Override with `NAMESPACE=name` if needed

### Cleanup

```bash
# Remove all deployed resources from current namespace
make undeploy

# Or from specific namespace
make undeploy NAMESPACE=my-namespace
```

## Implementation Phases

### Phase 1: Foundation & K8s Integration ✅
- FastAPI project structure with health checks
- Kubernetes service wrapper with in-cluster config
- React app with PatternFly UI components
- Multi-container deployment manifests (frontend + backend)
- RBAC configuration for ServiceAccount

### Phase 2: LLM Discovery & Detector Deployment ✅
- LLM auto-detection from KServe InferenceServices
- Manual LLM configuration with validation
- HuggingFace detector deployment via ServingRuntime/InferenceService
- **Detector registry** with model metadata (labels, parameters, descriptions)
- Auto-refresh for detector and LLM status (5-second polling)
- Editable safe labels with prepopulation from registry

### Phase 3: Interactive Flow Editor ✅
- **Sequential flow UI** (redesigned to match NeMo's execution model)
- Guardrail configuration modals for all types (Presidio, Self-Check, HF Detector)
- **Drag-and-drop reordering** using @dnd-kit library
- Flow state management with localStorage persistence
- Container-based layout showing execution order
- Order field tracking for sequential execution

### Phase 4: Configuration Generation ✅
- NeMo config.yaml generation respecting guardrail order
- Colang flows for HF detectors
- Python actions generation with async support
- Self-check prompts with custom/template support
- Presidio entity configuration
- **ui-config.json** persistence in ConfigMap for edit functionality

### Phase 5: Guardrail Deployment ✅
- ConfigMap creation with multi-file data (config.yaml, rails.co, actions.py, ui-config.json)
- NemoGuardrails CR deployment with environment variables
- Guardrail CRUD operations
- **Pod readiness verification** - checks actual deployment status (readyReplicas)
- **Service endpoint construction** - uses cluster-internal service DNS
- Configuration restoration for editing deployed guardrails
- Label-based resource cleanup on deletion

### Phase 6: Testing Interface ✅
- **Backend proxy** for test execution (avoids browser local network prompts)
- Visual pass/fail feedback in test modal
- Raw response display with syntax highlighting
- Test button auto-enables when status is "Running"
- Secure HTTPS communication to cluster-internal services

### Phase 7: Polish & Production Readiness 🔄
- ✅ Modal confirmations replacing browser alerts
- ✅ Countdown timer for deployment redirect
- ✅ Inline validation alerts and warnings
- ✅ Auto-refresh for real-time status updates
- ✅ Configuration persistence for editing
- ✅ Error handling with user-friendly messages
- 🔄 Comprehensive testing (unit + integration)
- 🔄 Security hardening review
- ✅ Documentation updates

## API Endpoints

### Detectors
- `GET /api/v1/detectors` - List deployed detectors with status
- `POST /api/v1/detectors` - Deploy a HuggingFace detector
- `DELETE /api/v1/detectors/{name}` - Delete a detector deployment

### LLMs
- `GET /api/v1/llms` - List available LLMs (auto-detected + manual)
- `POST /api/v1/llms` - Manually add an LLM
- `DELETE /api/v1/llms/{name}` - Remove a manual LLM

### Guardrails
- `GET /api/v1/guardrails` - List deployed guardrails with true pod status
- `POST /api/v1/guardrails` - Create and deploy a guardrail
- `GET /api/v1/guardrails/{name}` - Get guardrail details with persisted config
- `DELETE /api/v1/guardrails/{name}` - Delete a guardrail (cleanup ConfigMap + CR)
- `GET /api/v1/guardrails/debug/raw` - Debug endpoint for CR inspection

### Testing
- `POST /api/v1/guardrails/{name}/test` - Test guardrail via backend proxy
  - Request: `{ "query": "test message" }`
  - Response: NeMo Guardrails chat completion format

## Configuration

### Environment Variables

**Backend:**
- `K8S_NAMESPACE` - Kubernetes namespace (default: "default")
- `K8S_IN_CLUSTER` - Use in-cluster config (default: "true")
- `CORS_ORIGINS` - Allowed CORS origins

**Frontend:**
- `VITE_API_BASE_URL` - Backend API URL (default: "/api/v1")

## RBAC Requirements

The application requires the following Kubernetes permissions:

```yaml
rules:
- apiGroups: [""]
  resources: ["configmaps", "secrets"]
  verbs: ["get", "list", "create", "update", "delete"]
- apiGroups: ["apps"]
  resources: ["deployments"]
  verbs: ["get", "list"]  # For pod readiness verification
- apiGroups: ["serving.kserve.io"]
  resources: ["inferenceservices", "servingruntimes"]
  verbs: ["get", "list", "create", "delete"]
- apiGroups: ["trustyai.opendatahub.io"]
  resources: ["nemoguardrails"]
  verbs: ["get", "list", "create", "update", "delete"]
```

**Note:** Deployment read access is required to verify pod readiness before showing status as "Running".

## Troubleshooting

### Guardrail Status Shows "Pending" Forever
**Issue:** Status stuck on "Pending" even though CR phase is "Ready"

**Solution:** The app now verifies actual pod readiness (2/2 containers). Check pod status:
```bash
oc get pods -l app.kubernetes.io/name=<guardrail-name>
```
Status will show "Running" only when `READY` column shows `2/2`.

### Guardrail Test Fails with "Endpoint Not Available"
**Issue:** Testing returns "Guardrail endpoint not available"

**Solution:** The backend now constructs endpoints from service names:
- Format: `https://<guardrail-name>.<namespace>.svc.cluster.local`
- Verify service exists: `oc get svc <guardrail-name>`
- Check backend logs for connection errors

### Browser Prompts to "Find Devices on Local Network"
**Issue:** Browser asks for network permissions when testing guardrails

**Solution:** Tests now proxy through the backend instead of direct browser calls. Update to latest version.

### Edit Doesn't Load Configuration
**Issue:** Clicking "Edit" on deployed guardrail shows blank configuration

**Solution:** The app now persists config in ConfigMap as `ui-config.json`. For old deployments:
- Delete and redeploy the guardrail (config persistence added in recent update)
- New deployments will save full configuration for editing

### ConfigMaps Not Cleaned Up After Undeploy
**Issue:** `nemo-config-*` ConfigMaps remain after running `make undeploy`

**Solution:** Makefile now includes pattern-based cleanup:
```bash
make undeploy  # Cleans by label AND name pattern
```

### Guardrails Execute in Wrong Order
**Issue:** Guardrails don't execute in the order shown in UI

**Solution:** The UI now uses sequential flow design matching NeMo's execution model:
- Drag-and-drop to reorder within input/output sections
- Order field is saved and used in config generation

## Known Limitations

- **No parallel guardrails**: NeMo executes guardrails sequentially, not in parallel
- **Service-only endpoints**: Route/Ingress support not yet implemented (uses cluster-internal services)
- **Single namespace**: UI operates within the namespace where it's deployed
- **No YAML import**: Cannot import existing NeMo configurations (deploy-only workflow)

## License

Apache 2.0

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development guidelines.
