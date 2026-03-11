.PHONY: help install dev build push deploy undeploy update-image clean test

# Configuration
REGISTRY := quay.io/rgeada
BACKEND_IMAGE := $(REGISTRY)/nemo-guardrails-ui-backend
FRONTEND_IMAGE := $(REGISTRY)/nemo-guardrails-ui-frontend
TAG := latest

# Auto-detect current namespace from oc/kubectl context (can be overridden)
NAMESPACE ?= $(shell oc project -q 2>/dev/null || kubectl config view --minify -o jsonpath='{..namespace}' 2>/dev/null || echo "default")

help:
	@echo "NeMo Guardrails UI - Development Commands"
	@echo ""
	@echo "  make install         - Install all dependencies"
	@echo "  make dev             - Start development servers"
	@echo "  make build           - Build container images locally"
	@echo "  make push            - Build and push images to $(REGISTRY)"
	@echo "  make deploy          - Deploy to current OpenShift/K8s namespace"
	@echo "  make undeploy        - Remove all deployed resources"
	@echo "  make update-image    - Update running deployment with new image tag"
	@echo "  make clean           - Clean build artifacts"
	@echo "  make test            - Run tests"
	@echo ""
	@echo "Configuration:"
	@echo "  REGISTRY=$(REGISTRY)"
	@echo "  TAG=$(TAG)"
	@echo "  NAMESPACE=$(NAMESPACE) (auto-detected from 'oc project' or kubectl context)"
	@echo ""
	@echo "Examples:"
	@echo "  oc project my-project && make deploy    - Deploy to current OpenShift project"
	@echo "  make deploy NAMESPACE=my-namespace      - Deploy to specific namespace"
	@echo "  make push TAG=v0.1.0                    - Build and push v0.1.0"
	@echo "  make update-image TAG=v0.1.0            - Update deployment to v0.1.0"

install:
	@echo "Installing backend dependencies..."
	cd backend && python -m venv venv && source venv/bin/activate && pip install -r requirements.txt
	@echo "Installing frontend dependencies..."
	cd frontend && npm install
	@echo "✓ Installation complete"

dev:
	@./dev-start.sh

build:
	@echo "Building container images for linux/amd64..."
	@echo "Backend: $(BACKEND_IMAGE):$(TAG)"
	podman build --platform linux/amd64 -t $(BACKEND_IMAGE):$(TAG) backend/
	@echo "Frontend: $(FRONTEND_IMAGE):$(TAG)"
	podman build --platform linux/amd64 -t $(FRONTEND_IMAGE):$(TAG) frontend/
	@echo "✓ Images built successfully"

push: build
	@echo "Pushing images to registry..."
	@echo "Pushing $(BACKEND_IMAGE):$(TAG)"
	podman push $(BACKEND_IMAGE):$(TAG)
	@echo "Pushing $(FRONTEND_IMAGE):$(TAG)"
	podman push $(FRONTEND_IMAGE):$(TAG)
	@echo "✓ Images pushed successfully to $(REGISTRY)"

deploy:
	@echo "Deploying to Kubernetes namespace: $(NAMESPACE)"
	kubectl apply -f deploy/k8s/serviceaccount.yaml -n $(NAMESPACE)
	kubectl apply -f deploy/k8s/rbac.yaml -n $(NAMESPACE)
	kubectl apply -f deploy/k8s/deployment.yaml -n $(NAMESPACE)
	kubectl apply -f deploy/k8s/route.yaml -n $(NAMESPACE)
	@echo "✓ Deployed successfully to namespace: $(NAMESPACE)"
	@echo ""
	@echo "Check status with:"
	@echo "  kubectl get pods -l app=nemo-guardrails-ui -n $(NAMESPACE)"
	@echo "  kubectl logs -l app=nemo-guardrails-ui -c backend -n $(NAMESPACE)"

undeploy:
	@echo "Removing NeMo Guardrails UI from namespace: $(NAMESPACE)"
	kubectl delete -f deploy/k8s/route.yaml -n $(NAMESPACE) --ignore-not-found
	kubectl delete -f deploy/k8s/deployment.yaml -n $(NAMESPACE) --ignore-not-found
	kubectl delete -f deploy/k8s/rbac.yaml -n $(NAMESPACE) --ignore-not-found
	kubectl delete -f deploy/k8s/serviceaccount.yaml -n $(NAMESPACE) --ignore-not-found
	@echo ""
	@echo "Checking for remaining resources created by the UI..."
	@echo "Manual LLMs ConfigMap:"
	@kubectl get configmap nemo-ui-manual-llms -n $(NAMESPACE) 2>/dev/null && \
		kubectl delete configmap nemo-ui-manual-llms -n $(NAMESPACE) || echo "  None found"
	@echo "Guardrail ConfigMaps (by label):"
	@kubectl get configmap -l app=nemo-guardrails-ui -n $(NAMESPACE) 2>/dev/null && \
		kubectl delete configmap -l app=nemo-guardrails-ui -n $(NAMESPACE) || echo "  None found"
	@echo "Guardrail ConfigMaps (by name pattern nemo-config-*):"
	@kubectl get configmap -n $(NAMESPACE) -o name 2>/dev/null | grep 'configmap/nemo-config-' | xargs -r kubectl delete -n $(NAMESPACE) 2>/dev/null || echo "  None found"
	@echo "NemoGuardrails CRs:"
	@kubectl get nemoguardrails -l app=nemo-guardrails-ui -n $(NAMESPACE) 2>/dev/null && \
		kubectl delete nemoguardrails -l app=nemo-guardrails-ui -n $(NAMESPACE) || echo "  None found"
	@echo "Detector InferenceServices:"
	@kubectl get inferenceservice -l app=nemo-guardrails-ui -n $(NAMESPACE) 2>/dev/null && \
		kubectl delete inferenceservice -l app=nemo-guardrails-ui -n $(NAMESPACE) || echo "  None found"
	@echo "Detector ServingRuntimes:"
	@kubectl get servingruntime -l app=nemo-guardrails-ui -n $(NAMESPACE) 2>/dev/null && \
		kubectl delete servingruntime -l app=nemo-guardrails-ui -n $(NAMESPACE) || echo "  None found"
	@echo ""
	@echo "✓ Cleanup complete for namespace: $(NAMESPACE)"

update-image:
	@echo "Updating deployment to use $(BACKEND_IMAGE):$(TAG)"
	kubectl set image deployment/nemo-guardrails-ui \
		backend=$(BACKEND_IMAGE):$(TAG) \
		frontend=$(FRONTEND_IMAGE):$(TAG) \
		-n $(NAMESPACE)
	@echo "✓ Image updated, watching rollout..."
	kubectl rollout status deployment/nemo-guardrails-ui -n $(NAMESPACE)

clean:
	@echo "Cleaning build artifacts..."
	rm -rf backend/__pycache__
	rm -rf backend/app/__pycache__
	rm -rf backend/app/**/__pycache__
	rm -rf frontend/dist
	rm -rf frontend/node_modules
	@echo "✓ Clean complete"

test:
	@echo "Running backend tests..."
	cd backend && source venv/bin/activate && pytest
	@echo "Running frontend tests..."
	cd frontend && npm test
	@echo "✓ Tests complete"
