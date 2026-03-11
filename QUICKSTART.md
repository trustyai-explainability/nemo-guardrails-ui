# Quick Start Guide

Complete workflow from deployment to testing guardrails in OpenShift/Kubernetes.

## Prerequisites

- Kubernetes/OpenShift cluster with:
  - KServe CRDs (InferenceService, ServingRuntime)
  - NeMo Guardrails CRD (trustyai.opendatahub.io)
- Podman or Docker installed locally

## 1. Build and Deploy

```bash
# Login to Quay.io
podman login quay.io

# Build and push images
make push

# Deploy to current namespace
oc project my-project
make deploy

# Verify deployment
kubectl get pods -l app=nemo-guardrails-ui
# Expected: nemo-guardrails-ui-xxxxxxxxxx-xxxxx   2/2     Running
```

**Note:** First build on ARM Mac takes 5-10 minutes due to AMD64 emulation.

## 2. Access the Application

```bash
# Get route URL
kubectl get route nemo-guardrails-ui -o jsonpath='{.spec.host}'
```

Visit `https://<route-url>/` in your browser.

## 3. Deploy a Detector (Optional)

If using HuggingFace detector guardrails:

1. Navigate to **Detectors** → **Browse Registry**
2. Select a model (e.g., "Prompt Injection Detection")
3. Click **Deploy** and wait for status to show "Running"

## 4. Configure LLM

1. Go to **LLMs** tab
2. Auto-detected InferenceServices appear automatically
3. Or click **Add Manual LLM** to configure a custom endpoint

## 5. Create Guardrail

1. Navigate to **Guardrails** → **Configure**
2. Click **Configure LLM Model** and select your LLM
3. Add guardrails:
   - Click **Add Input Guardrail** or **Add Output Guardrail**
   - Choose type: Presidio, Self-Check, or HF Detector
   - Configure settings (entities, prompts, thresholds)
4. **Drag to reorder** guardrails within input/output sections
5. Click **Preview YAML** to review configuration
6. Click **Deploy Guardrail**:
   - Enter unique name (lowercase, hyphens, max 63 chars)
   - Add optional description
   - Wait for 5-second countdown

## 6. Test Guardrail

1. In **Deployed** subtab, wait for status to show "Running" (2/2 containers ready)
2. Click **Test**:
   - Enter a test query
   - View results showing blocked or allowed
   - See raw response with finish reason

## Update Deployment

```bash
# Push new version
make push TAG=v0.2.0

# Update images
kubectl set image deployment/nemo-guardrails-ui \
  backend=quay.io/rgeada/nemo-guardrails-ui-backend:v0.2.0 \
  frontend=quay.io/rgeada/nemo-guardrails-ui-frontend:v0.2.0

# Or force restart with latest
make push
kubectl rollout restart deployment/nemo-guardrails-ui
```

## Cleanup

```bash
# Remove all resources
make undeploy
```

**Warning:** This removes ALL deployed guardrails, detectors, and ConfigMaps.

## Troubleshooting

**Pod shows 1/2 ready:**
```bash
kubectl describe pod -l app=nemo-guardrails-ui
kubectl logs -l app=nemo-guardrails-ui -c backend
kubectl logs -l app=nemo-guardrails-ui -c frontend
```

**Images won't pull:**
- Make Quay.io repositories public
- Or add imagePullSecrets (see [BUILD.md](BUILD.md))

**Can't access route:**
```bash
kubectl get route nemo-guardrails-ui
kubectl get endpoints nemo-guardrails-ui
```

**Backend can't access K8s API:**
```bash
kubectl auth can-i get configmaps --as=system:serviceaccount:<namespace>:nemo-guardrails-ui
```

**Guardrail status stuck on "Pending":**
- Status only shows "Running" when all containers are ready (2/2)
- Check pod status: `kubectl get pods -l app.kubernetes.io/name=<guardrail-name>`

**Test fails with "Endpoint not available":**
- Verify service exists: `kubectl get svc <guardrail-name>`
- Check backend logs for connection errors

## Local Development

```bash
# Terminal 1 - Backend
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
K8S_IN_CLUSTER=false uvicorn app.main:app --reload --port 8000

# Terminal 2 - Frontend
cd frontend
npm install
npm run dev
```

Access at `http://localhost:3000`

## Useful Commands

```bash
# View all resources
kubectl get all -l app=nemo-guardrails-ui

# Restart deployment
kubectl rollout restart deployment/nemo-guardrails-ui

# Get pod shell
kubectl exec -it deployment/nemo-guardrails-ui -c backend -- /bin/bash

# Port forward for local access
kubectl port-forward deployment/nemo-guardrails-ui 8080:80
```
