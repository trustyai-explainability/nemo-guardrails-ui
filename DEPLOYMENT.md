# Deployment Guide

## Architecture

Multi-container pod design:
- **Frontend** (nginx): Port 8080, serves React app, proxies `/api/*` to localhost:8000
- **Backend** (FastAPI): Port 8000, K8s API client, config generation
- **Benefits**: Simplified networking (localhost), single pod resource efficiency

## Prerequisites

1. Kubernetes/OpenShift cluster with:
   - KServe CRDs (InferenceService, ServingRuntime)
   - NeMo Guardrails CRD (trustyai.opendatahub.io)
2. Built images (see [BUILD.md](BUILD.md))

Verify CRDs:
```bash
kubectl get crd inferenceservices.serving.kserve.io
kubectl get crd nemoguardrails.trustyai.opendatahub.io
```

## Deploy

```bash
# Switch to target namespace
oc project my-project

# Deploy all resources (auto-detects namespace)
make deploy

# Or deploy manually
kubectl apply -f deploy/k8s/serviceaccount.yaml
kubectl apply -f deploy/k8s/rbac.yaml
kubectl apply -f deploy/k8s/deployment.yaml
kubectl apply -f deploy/k8s/route.yaml  # OpenShift only
```

Verify:
```bash
kubectl get pods -l app=nemo-guardrails-ui
# Expected: READY 2/2, STATUS Running

kubectl get route nemo-guardrails-ui -o jsonpath='{.spec.host}'
```

## RBAC Permissions

ServiceAccount `nemo-guardrails-ui` requires:
- ConfigMaps, Secrets: get, list, create, update, delete
- Deployments: get, list (for pod readiness checks)
- InferenceServices, ServingRuntimes: get, list, create, delete
- NemoGuardrails CRs: get, list, create, update, delete

## Configuration

Edit `deploy/k8s/deployment.yaml`:

```yaml
env:
- name: K8S_NAMESPACE
  value: "your-namespace"  # Override if needed
- name: DEBUG
  value: "true"  # Enable debug logs
```

**Private registry**: Add imagePullSecrets
**Resources**: Adjust requests/limits based on workload
**Scaling**: `kubectl scale deployment nemo-guardrails-ui --replicas=3`

## Troubleshooting

**Pod not starting**:
```bash
kubectl describe pod -l app=nemo-guardrails-ui
```

**RBAC issues**:
```bash
kubectl auth can-i get configmaps --as=system:serviceaccount:<namespace>:nemo-guardrails-ui
```

**Frontend/backend connectivity**:
```bash
kubectl exec -it deployment/nemo-guardrails-ui -c frontend -- wget -O- http://localhost:8000/health
# Should return: {"status":"healthy"}
```

**View logs**:
```bash
kubectl logs -l app=nemo-guardrails-ui -c backend -f
kubectl logs -l app=nemo-guardrails-ui -c frontend -f
```

## Uninstall

```bash
make undeploy
# Cleans up: route, deployment, RBAC, ConfigMaps, NemoGuardrails CRs
```

## Production Checklist

- [ ] Use specific image tags (not `latest`)
- [ ] Set resource limits
- [ ] Configure network policies
- [ ] Use secrets for sensitive data
- [ ] Enable Pod Security Standards (runAsNonRoot: true)
