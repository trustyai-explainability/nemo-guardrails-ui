# Guardrails UI
The NeMo Guardrails UI server should be a mechanism to create NeMo Guardrails k8s CRs and configurations as well as view metric information about the created guardrail servers. The server will be deployed into an Openshift namespace, and have the ability to create and list k8s resources, as well as send requests to different services in the namespace.

The UI should have a number of panes:

## Detector Creation
Specify a HF repo (e.g., `protectai/deberta-v3-base-prompt-injection-v2`) and hit "Deploy" to create a huggingface-detector-runtime server in 

### Available LLMs
The available LLM endpoints in the namespace should be automatically detected and populated into an "Available LLMs view". Users should also be able to manually add in new models.


## Guardrails Creation
The Guardrails creation page should be an interactive, graph-like view that shows the
operational flow of the guardrails.

Here is a rough idea of what the layout should look like:
![guardrail ui.png](example_files/mocks/guardrail%20ui.png)

When clicking the "Add Guardrail button", a guardrail config modal should pop up:

### Guardrail Creation
First, users should select which kind of guardrail to use:
- Presidio PII Checks 
  - Configure which entities to use, from the available Presidio entities
- Self check
  - Configure the self check prompt, and which LLM to use for self-checks
  - A list of template self check prompts should also be selectable as starting points
- HF Detectors ( must be implemented via a custom actions.py function and custom colang)
  - Choose from the available huggingface-detector-runtime servers in the namespace (configured in the Detector Creation pane)
 
### Model
When clicking the "Model" button, users should be able to choose which of the available LLMs is used as the main model in NeMo

### Deploy
When the users hits deploy, a configuration yaml and a NeMoGuardrails custom resource should be created that matches the configuration set up by the user

### Testing
After deploying the guardrail server, a testing view should become available. This lets you send sample queries through the server and see the results. On the actual UI view of the guardrail config, show:
1) A red x or green check badge on the individual guardrails if it passed or failed
2) The runtime of each guardrail (if available in the OpenTelemetry trace)

## Guardrail Monitoring
In the guardrail monitoring view, you should be able to see each deployed guardrail server, and Prometheus metrics from each server, namely:
- Number of requests
- Request pass rate
- Request fail rate (number of blocked requests)
- Request runtime

This is not currently supported by the NeMoGuardrails implementation, so this can be left as a to-do

