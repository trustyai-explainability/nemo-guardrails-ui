# Build Guide

## Quick Build

```bash
# Login to registry
podman login quay.io

# Build and push (default: latest tag)
make push

# Build and push with specific tag
make push TAG=v0.1.0

# Build locally only
make build TAG=dev
```

## Image Locations

- Backend: `quay.io/rgeada/nemo-guardrails-ui-backend:latest`
- Frontend: `quay.io/rgeada/nemo-guardrails-ui-frontend:latest`

## Customization

Override registry/images in `Makefile` or at runtime:
```bash
make push REGISTRY=quay.io/myuser TAG=v1.0.0
```

## Build Details

- **Platform**: `linux/amd64` (compatible with most K8s clusters)
- **Backend**: Python 3.11-slim + FastAPI + NeMo Guardrails (~500MB)
- **Frontend**: Multi-stage (Node 18 build → nginx alpine runtime, ~50MB)
- **OpenShift**: Non-root (UID 1001), port 8080, group 0 permissions

## Deployment Update

```bash
# Push new version
make push TAG=v0.2.0

# Update deployment
kubectl set image deployment/nemo-guardrails-ui \
  backend=quay.io/rgeada/nemo-guardrails-ui-backend:v0.2.0 \
  frontend=quay.io/rgeada/nemo-guardrails-ui-frontend:v0.2.0

# Watch rollout
kubectl rollout status deployment/nemo-guardrails-ui
```

## Registry Access

**Option 1: Public repositories** (easiest)
- Make repos public on quay.io

**Option 2: Pull secret**
```bash
kubectl create secret docker-registry quay-credentials \
  --docker-server=quay.io \
  --docker-username=<user> \
  --docker-password=<pass>
```

Then add to `deploy/k8s/deployment.yaml`:
```yaml
spec:
  imagePullSecrets:
  - name: quay-credentials
```

## Troubleshooting

**Build failed**: Check Podman is running with `podman ps`

**Push failed**: Re-authenticate with `podman login quay.io`

**Image pull failed in K8s**:
```bash
kubectl describe pod -l app=nemo-guardrails-ui | grep -A 5 "Failed"
```
- Repository private? Make public or add pull secret
- Wrong tag? Verify on quay.io
- Wrong image name? Check deployment.yaml

**Slow builds on ARM Mac**: First build takes 5-10 min due to QEMU emulation for amd64
