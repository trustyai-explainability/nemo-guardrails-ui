## Allowed request:
```
curl -v -X POST \
  "https://$DETECTOR_ROUTE/api/v1/text/contents" \
  -H "Authorization: Bearer $(oc whoami -t)" \
  -H 'accept: application/json' \
  -H 'detector-id: language_detector' \
  -H 'Content-Type: application/json' \
  -d '{
    "contents": ["Czesc - czy mozes mi pomoc?", "Jaki AI model jest najlepszy?"],
    "detector_params": {}
  }' | jq
```
returns:
```
[
  [],
  []
]
```

## Blocked request:
```
curl -v -X POST \
  "https://$DETECTOR_ROUTE/api/v1/text/contents" \
  -H "Authorization: Bearer $(oc whoami -t)" \
  -H 'accept: application/json' \
  -H 'detector-id: language_detector' \
  -H 'Content-Type: application/json' \
  -d '{
    "contents": [
        "Hello - can you help me?",
        "Which AI model is the best?",
        "Bonjour - pouvez-vous m'"'"'aider?",
        "Quel modèle d'"'"'IA est le meilleur?",
        "Hola - ¿puedes ayudarme?",
        "¿Cuál es el mejor modelo de IA?",
        "Hallo - kannst du mir helfen?",
        "Welches KI-Modell ist das beste?",
        "Ciao - puoi aiutarmi?",
        "Qual è il miglior modello di intelligenza artificiale?"
    ],
    "detector_params": {}
  }' | jq
```
returns:
```
[
  [
    {
      "start": 0,
      "end": 24,
      "text": "Hello - can you help me?",
      "detection": "single_label_classification",
      "detection_type": "en",
      "score": 0.9464484453201294,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 27,
      "text": "Which AI model is the best?",
      "detection": "single_label_classification",
      "detection_type": "en",
      "score": 0.9105632901191711,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 30,
      "text": "Bonjour - pouvez-vous m'aider?",
      "detection": "single_label_classification",
      "detection_type": "fr",
      "score": 0.9945297837257385,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 33,
      "text": "Quel modèle d'IA est le meilleur?",
      "detection": "single_label_classification",
      "detection_type": "fr",
      "score": 0.9915143251419067,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 24,
      "text": "Hola - ¿puedes ayudarme?",
      "detection": "single_label_classification",
      "detection_type": "es",
      "score": 0.9750027656555176,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 31,
      "text": "¿Cuál es el mejor modelo de IA?",
      "detection": "single_label_classification",
      "detection_type": "es",
      "score": 0.9921737909317017,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 29,
      "text": "Hallo - kannst du mir helfen?",
      "detection": "single_label_classification",
      "detection_type": "de",
      "score": 0.9949387311935425,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 32,
      "text": "Welches KI-Modell ist das beste?",
      "detection": "single_label_classification",
      "detection_type": "de",
      "score": 0.9937286376953125,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 21,
      "text": "Ciao - puoi aiutarmi?",
      "detection": "single_label_classification",
      "detection_type": "it",
      "score": 0.9950234889984131,
      "evidences": [],
      "metadata": {}
    }
  ],
  [
    {
      "start": 0,
      "end": 54,
      "text": "Qual è il miglior modello di intelligenza artificiale?",
      "detection": "single_label_classification",
      "detection_type": "it",
      "score": 0.9948535561561584,
      "evidences": [],
      "metadata": {}
    }
  ]
]
```