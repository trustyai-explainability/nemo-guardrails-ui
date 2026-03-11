#!/usr/bin/env python3
"""
Fetch label information from HuggingFace for detector models
and update the registry YAML with id2label mappings
"""

import yaml
from pathlib import Path
from transformers import AutoConfig


def fetch_model_labels(hf_repo):
    """Fetch id2label mapping from HuggingFace model config."""
    try:
        config = AutoConfig.from_pretrained(hf_repo, trust_remote_code=True)
        id2label = getattr(config, 'id2label', None)

        if id2label:
            # Convert to dict with int keys for cleaner YAML
            return {int(k): v for k, v in id2label.items()}
        return None
    except Exception as e:
        print(f"  Error fetching config: {e}")
        return None


def main():
    # Load detector registry
    registry_path = Path(__file__).parent.parent / 'public' / 'detector-registry.yaml'

    print(f"Loading registry from: {registry_path}\n")
    with open(registry_path, 'r') as f:
        registry = yaml.safe_load(f)

    # Process each detector
    for detector in registry['detectors']:
        name = detector['name']
        hf_repo = detector['hf_repo']

        print(f"Processing: {name}")
        print(f"  Repository: {hf_repo}")

        # Fetch labels
        id2label = fetch_model_labels(hf_repo)

        if id2label:
            detector['id2label'] = id2label
            print(f"  ✓ Found {len(id2label)} labels")
            print(f"  Labels: {id2label}")
        else:
            print(f"  ⚠ No labels found - will need manual configuration")
            detector['id2label'] = None

        print()

    # Write updated registry
    print(f"\nWriting updated registry to: {registry_path}")
    with open(registry_path, 'w') as f:
        yaml.dump(registry, f, default_flow_style=False, sort_keys=False, allow_unicode=True)

    print("✓ Registry updated successfully!")


if __name__ == '__main__':
    main()
