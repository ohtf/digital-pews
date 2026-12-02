// SPDX-FileCopyrightText: 2026 Open Health Technology Foundation contributors
// SPDX-License-Identifier: LGPL-3.0-or-later

// ED-PEWS scoring configuration - PROVISIONAL development policy.
//
// ED_POLICY is GENERATED from the canonical ED source of truth,
// spec/ed-pews-scoring-spec.json, by scripts/generate-scoring.mjs. Do not edit
// the generated block by hand; edit the JSON and run `npm run generate:scoring`.
// test/ed-pews/ed-config-matches-spec.test.js guards against drift.
//
// This module is deliberately independent of npews-scoring-config.js. The ED
// and inpatient profiles currently share most numeric bands, but each owns its
// clinical policy so that either can change without silently changing the
// other. Display axes below are hand-authored presentation settings.

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

// <<< GENERATED ED-PEWS POLICY START - do not edit by hand; run `npm run generate:scoring` >>>
const ED_POLICY = deepFreeze({
  "profile": "ed-pews",
  "revision": "2026-12-02-provisional",
  "ageBands": [
    "0-11m",
    "1-4y",
    "5-12y",
    "13+y"
  ],
  "ageBandBounds": {
    "0-11m": {
      "minAgeYears": 0,
      "maxAgeYears": 1
    },
    "1-4y": {
      "minAgeYears": 1,
      "maxAgeYears": 5
    },
    "5-12y": {
      "minAgeYears": 5,
      "maxAgeYears": 13
    },
    "13+y": {
      "minAgeYears": 13,
      "maxAgeYears": null
    }
  },
  "ageBandLabels": {
    "0-11m": "0 to 11 months",
    "1-4y": "1 to 4 years",
    "5-12y": "5 to 12 years",
    "13+y": "≥ 13 years"
  },
  "scoringBands": {
    "0-11m": {
      "respiratoryRate": [
        {
          "min": 0,
          "max": 9.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 10,
          "max": 19.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 20,
          "max": 29.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 30,
          "max": 49.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 50,
          "max": 59.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 60,
          "max": 69.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 70,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "heartRate": [
        {
          "min": 0,
          "max": 79.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 80,
          "max": 89.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 90,
          "max": 109.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 110,
          "max": 149.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 150,
          "max": 169.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 170,
          "max": 179.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 180,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "bloodPressureSystolic": [
        {
          "min": 0,
          "max": 49.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 50,
          "max": 59.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 60,
          "max": 69.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 70,
          "max": 89.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 90,
          "max": 99.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 100,
          "max": 109.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 110,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "oxygenSaturation": [
        {
          "min": 0,
          "max": 91,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 91.01,
          "max": 94.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 95,
          "max": 100,
          "score": 0,
          "color": "white"
        }
      ],
      "oxygenDeliveryPercent": [
        {
          "min": 0,
          "max": 15.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 16,
          "max": 29.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 30,
          "max": 49.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 50,
          "max": 100,
          "score": 4,
          "color": "pink"
        }
      ],
      "oxygenDeliveryLpm": [
        {
          "min": 0,
          "max": 0.009,
          "score": 0,
          "color": "white"
        },
        {
          "min": 0.01,
          "max": 1.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 2,
          "max": 5.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 6,
          "max": 20,
          "score": 4,
          "color": "pink"
        }
      ]
    },
    "1-4y": {
      "respiratoryRate": [
        {
          "min": 0,
          "max": 9.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 10,
          "max": 19.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 20,
          "max": 39.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 40,
          "max": 49.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 50,
          "max": 59.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 60,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "heartRate": [
        {
          "min": 0,
          "max": 59.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 60,
          "max": 69.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 70,
          "max": 89.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 90,
          "max": 139.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 140,
          "max": 149.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 150,
          "max": 169.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 170,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "bloodPressureSystolic": [
        {
          "min": 0,
          "max": 49.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 50,
          "max": 59.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 60,
          "max": 79.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 80,
          "max": 99.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 100,
          "max": 119.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 120,
          "max": 129.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 130,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "oxygenSaturation": [
        {
          "min": 0,
          "max": 91,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 91.01,
          "max": 94.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 95,
          "max": 100,
          "score": 0,
          "color": "white"
        }
      ],
      "oxygenDeliveryPercent": [
        {
          "min": 0,
          "max": 15.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 16,
          "max": 29.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 30,
          "max": 49.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 50,
          "max": 100,
          "score": 4,
          "color": "pink"
        }
      ],
      "oxygenDeliveryLpm": [
        {
          "min": 0,
          "max": 0.009,
          "score": 0,
          "color": "white"
        },
        {
          "min": 0.01,
          "max": 1.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 2,
          "max": 5.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 6,
          "max": 20,
          "score": 4,
          "color": "pink"
        }
      ]
    },
    "5-12y": {
      "respiratoryRate": [
        {
          "min": 0,
          "max": 9.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 10,
          "max": 14.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 15,
          "max": 19.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 20,
          "max": 24.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 25,
          "max": 39.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 40,
          "max": 49.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 50,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "heartRate": [
        {
          "min": 0,
          "max": 59.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 60,
          "max": 69.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 70,
          "max": 79.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 80,
          "max": 119.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 120,
          "max": 139.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 140,
          "max": 159.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 160,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "bloodPressureSystolic": [
        {
          "min": 0,
          "max": 69.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 70,
          "max": 79.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 80,
          "max": 89.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 90,
          "max": 109.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 110,
          "max": 119.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 120,
          "max": 129.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 130,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "oxygenSaturation": [
        {
          "min": 0,
          "max": 91,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 91.01,
          "max": 94.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 95,
          "max": 100,
          "score": 0,
          "color": "white"
        }
      ],
      "oxygenDeliveryPercent": [
        {
          "min": 0,
          "max": 15.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 16,
          "max": 29.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 30,
          "max": 49.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 50,
          "max": 100,
          "score": 4,
          "color": "pink"
        }
      ],
      "oxygenDeliveryLpm": [
        {
          "min": 0,
          "max": 0.009,
          "score": 0,
          "color": "white"
        },
        {
          "min": 0.01,
          "max": 1.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 2,
          "max": 5.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 6,
          "max": 20,
          "score": 4,
          "color": "pink"
        }
      ]
    },
    "13+y": {
      "respiratoryRate": [
        {
          "min": 0,
          "max": 9.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 10,
          "max": 14.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 15,
          "max": 24.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 25,
          "max": 29.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 30,
          "max": 39.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 40,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "heartRate": [
        {
          "min": 0,
          "max": 49.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 50,
          "max": 59.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 60,
          "max": 69.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 70,
          "max": 99.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 100,
          "max": 119.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 120,
          "max": 129.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 130,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "bloodPressureSystolic": [
        {
          "min": 0,
          "max": 79.99,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 80,
          "max": 89.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 90,
          "max": 99.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 100,
          "max": 119.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 120,
          "max": 129.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 130,
          "max": 139.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 140,
          "max": 999,
          "score": 4,
          "color": "pink"
        }
      ],
      "oxygenSaturation": [
        {
          "min": 0,
          "max": 91,
          "score": 4,
          "color": "pink"
        },
        {
          "min": 91.01,
          "max": 94.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 95,
          "max": 100,
          "score": 0,
          "color": "white"
        }
      ],
      "oxygenDeliveryPercent": [
        {
          "min": 0,
          "max": 15.99,
          "score": 0,
          "color": "white"
        },
        {
          "min": 16,
          "max": 29.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 30,
          "max": 49.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 50,
          "max": 100,
          "score": 4,
          "color": "pink"
        }
      ],
      "oxygenDeliveryLpm": [
        {
          "min": 0,
          "max": 0.009,
          "score": 0,
          "color": "white"
        },
        {
          "min": 0.01,
          "max": 1.99,
          "score": 1,
          "color": "yellow"
        },
        {
          "min": 2,
          "max": 5.99,
          "score": 2,
          "color": "orange"
        },
        {
          "min": 6,
          "max": 20,
          "score": 4,
          "color": "pink"
        }
      ]
    }
  },
  "phases": {
    "order": [
      "initial",
      "ongoing"
    ],
    "initial": {
      "label": "Triage, assessment and initial observations",
      "shortLabel": "Initial",
      "carerQuestion": {
        "prompt": "How is your child different since the decision to bring them here?",
        "responses": [
          "W",
          "S",
          "B"
        ]
      },
      "bloodPressure": "warning-zones",
      "requiredParameters": [
        "respiratoryRate",
        "respiratoryDistress",
        "oxygenSaturation",
        "oxygen",
        "heartRate",
        "capillaryRefill"
      ]
    },
    "ongoing": {
      "label": "Ongoing observations",
      "shortLabel": "Ongoing",
      "carerQuestion": {
        "prompt": "How is your child different since I last saw them?",
        "responses": [
          "W",
          "S",
          "B",
          "A",
          "U"
        ]
      },
      "bloodPressure": "scored",
      "requiredParameters": [
        "respiratoryRate",
        "respiratoryDistress",
        "oxygenSaturation",
        "oxygen",
        "heartRate",
        "bloodPressure",
        "capillaryRefill"
      ]
    }
  },
  "triageBloodPressureZones": {
    "0-11m": {
      "below": 50,
      "atOrAbove": 110
    },
    "1-4y": {
      "below": 50,
      "atOrAbove": 110
    },
    "5-12y": {
      "below": 70,
      "atOrAbove": 130
    },
    "13+y": {
      "below": 80,
      "atOrAbove": 140
    }
  },
  "bloodPressureDerogations": [
    {
      "printedCode": "NCO",
      "label": "Not attempted (no concern)",
      "attempted": false,
      "concern": false,
      "score": 0
    },
    {
      "printedCode": "U0",
      "label": "Unsuccessful attempt (no concern)",
      "attempted": true,
      "concern": false,
      "score": 0
    },
    {
      "printedCode": "U4",
      "label": "Unsuccessful attempt (concern)",
      "attempted": true,
      "concern": true,
      "score": 4
    },
    {
      "printedCode": null,
      "label": "Not attempted (concern)",
      "attempted": false,
      "concern": true,
      "score": 4
    }
  ],
  "respiratoryDistress": {
    "none": 0,
    "mild": 1,
    "moderate": 2,
    "severe": 4
  },
  "capillaryRefill": {
    "thresholdSeconds": 3,
    "score": 2,
    "wholeSeconds": true
  },
  "oxygen": {
    "highFlowDevices": [
      "HF",
      "BiP",
      "CP"
    ],
    "levelDevices": [
      "NP",
      "FM",
      "HB",
      "NRB"
    ],
    "deviceOverride": true,
    "highFlowScore": 4
  },
  "temperature": {
    "hotZoneFrom": 38,
    "coldZoneTo": 36
  },
  "avpu": {
    "triggers": {
      "V": "high",
      "P": "emergency",
      "U": "emergency"
    },
    "gcsPrompt": [
      "V",
      "P",
      "U"
    ]
  },
  "abnormalPupillaryResponse": "emergency",
  "newSepsisSuspicion": {
    "sepsis": "medium",
    "septic-shock": "high"
  },
  "escalationLevels": [
    {
      "level": "low",
      "min": 1,
      "max": 4,
      "label": "Low"
    },
    {
      "level": "medium",
      "min": 5,
      "max": 8,
      "label": "Medium"
    },
    {
      "level": "high",
      "min": 9,
      "max": 12,
      "label": "High"
    },
    {
      "level": "emergency",
      "min": 13,
      "max": null,
      "label": "Emergency"
    }
  ],
  "incompleteSet": {
    "showPartialTotal": true,
    "partialTotalEscalates": true
  }
});
// <<< GENERATED ED-PEWS POLICY END >>>

// Plot axes per age band. Presentation only: these never affect a score. The
// ranges follow the printed ED chart scales so every scoring band is visible.
const CHART_AXES = {
  '0-11m': {
    respiratoryRate:       { label: 'Respiratory Rate', unit: 'breaths/min', yMin: 0,  yMax: 90,  step: 10 },
    heartRate:             { label: 'Heart Rate',       unit: 'bpm',         yMin: 40, yMax: 200, step: 20 },
    bloodPressureSystolic: { label: 'Blood Pressure',   unit: 'mmHg',        yMin: 20, yMax: 140, step: 20 },
    oxygenSaturation:      { label: 'O2 Saturation',    unit: '%',           yMin: 80, yMax: 100, step: 5  },
    temperature:           { label: 'Temperature',      unit: '°C',          yMin: 34, yMax: 41,  step: 1  },
    oxygenDelivery:        { label: 'O2 Delivery',      unit: '% / L/min',   yMin: 0,  yMax: 100, step: 20 },
  },
  '1-4y': {
    respiratoryRate:       { label: 'Respiratory Rate', unit: 'breaths/min', yMin: 0,  yMax: 70,  step: 10 },
    heartRate:             { label: 'Heart Rate',       unit: 'bpm',         yMin: 40, yMax: 200, step: 20 },
    bloodPressureSystolic: { label: 'Blood Pressure',   unit: 'mmHg',        yMin: 20, yMax: 140, step: 20 },
    oxygenSaturation:      { label: 'O2 Saturation',    unit: '%',           yMin: 80, yMax: 100, step: 5  },
    temperature:           { label: 'Temperature',      unit: '°C',          yMin: 34, yMax: 41,  step: 1  },
    oxygenDelivery:        { label: 'O2 Delivery',      unit: '% / L/min',   yMin: 0,  yMax: 100, step: 20 },
  },
  '5-12y': {
    respiratoryRate:       { label: 'Respiratory Rate', unit: 'breaths/min', yMin: 0,  yMax: 60,  step: 10 },
    heartRate:             { label: 'Heart Rate',       unit: 'bpm',         yMin: 40, yMax: 200, step: 20 },
    bloodPressureSystolic: { label: 'Blood Pressure',   unit: 'mmHg',        yMin: 20, yMax: 160, step: 20 },
    oxygenSaturation:      { label: 'O2 Saturation',    unit: '%',           yMin: 80, yMax: 100, step: 5  },
    temperature:           { label: 'Temperature',      unit: '°C',          yMin: 34, yMax: 41,  step: 1  },
    oxygenDelivery:        { label: 'O2 Delivery',      unit: '% / L/min',   yMin: 0,  yMax: 100, step: 20 },
  },
  '13+y': {
    respiratoryRate:       { label: 'Respiratory Rate', unit: 'breaths/min', yMin: 0,  yMax: 60,  step: 10 },
    heartRate:             { label: 'Heart Rate',       unit: 'bpm',         yMin: 40, yMax: 160, step: 20 },
    bloodPressureSystolic: { label: 'Blood Pressure',   unit: 'mmHg',        yMin: 20, yMax: 180, step: 20 },
    oxygenSaturation:      { label: 'O2 Saturation',    unit: '%',           yMin: 80, yMax: 100, step: 5  },
    temperature:           { label: 'Temperature',      unit: '°C',          yMin: 34, yMax: 41,  step: 1  },
    oxygenDelivery:        { label: 'O2 Delivery',      unit: '% / L/min',   yMin: 0,  yMax: 100, step: 20 },
  },
};

// Renderer-facing age-band table, in the shape the chart engine expects.
const ED_AGE_BANDS = deepFreeze(Object.fromEntries(ED_POLICY.ageBands.map((ageBand) => [ageBand, {
  label: ED_POLICY.ageBandLabels[ageBand],
  chartConfig: CHART_AXES[ageBand],
  scoringBands: ED_POLICY.scoringBands[ageBand],
}])));

const ED_AGE_BAND_BOUNDS = ED_POLICY.ageBandBounds;

// Escalation presentation. The level colours match the existing --esc-* tokens;
// the ED chart prints no escalation responses, so no ward actions are implied.
const LEVEL_COLOURS = {
  low:       { color: '#1d70b8', textColor: '#fff' },
  medium:    { color: '#ffdd00', textColor: '#0b0c0c' },
  high:      { color: '#f47738', textColor: '#fff' },
  emergency: { color: '#d4351c', textColor: '#fff' },
};

const ED_ESCALATION_META = deepFreeze(Object.fromEntries(ED_POLICY.escalationLevels.map((level) => [level.level, {
  label: level.label,
  ...LEVEL_COLOURS[level.level],
  pewsRange: level.max === null ? `${level.min}+` : `${level.min}-${level.max}`,
  action: 'Follow local ED escalation guidance.',
}])));

export { ED_POLICY, ED_AGE_BANDS, ED_AGE_BAND_BOUNDS, ED_ESCALATION_META };
