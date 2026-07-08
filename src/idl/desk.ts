/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/desk.json`.
 */
export type Desk = {
  "address": "8AWMpHFfWtdqtjrY5fP2WGUzKnGvrV2pkbKDpNRfhu2B",
  "metadata": {
    "name": "desk",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Programmatic Oracle Circuit Breaker Middleware"
  },
  "docs": [
    "═══════════════════════════════════════════════════════════════════════════",
    "DESK: Programmatic Oracle Circuit Breaker Middleware",
    "═══════════════════════════════════════════════════════════════════════════",
    "",
    "Architecture Pillars:",
    "I.   CU Budget Domination      — Zero-copy oracle byte slicing",
    "II.  Fixed-Point Rigidity      — 128-bit checked math, zero floats",
    "III. Temporal Isolation         — Same-slot flash loan guard",
    "IV.  Structural Alignment       — 176-byte deterministic footprint",
    "",
    "State Machine:",
    "NOMINAL (0x00) ──[warn threshold]──▶ WARNING (0x01) ──[max threshold]──▶ TRIPPED (0x02)",
    "▲                                    │                                    │",
    "└────────[variance recovery]─────────┘                                    │",
    "▲                                                                         │",
    "└────────────────────[admin reset_breaker]────────────────────────────────┘",
    ""
  ],
  "instructions": [
    {
      "name": "initializeBreaker",
      "discriminator": [
        152,
        234,
        128,
        67,
        131,
        151,
        35,
        207
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "assetMint",
          "docs": [
            "Used only as a PDA seed — no data is read or written."
          ]
        },
        {
          "name": "oracleFeed",
          "docs": [
            "The key is stored in BreakerState for validation on future calls."
          ]
        },
        {
          "name": "breakerState",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  114,
                  101,
                  97,
                  107,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "account",
                "path": "assetMint"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "maxThreshold",
          "type": "u64"
        },
        {
          "name": "warningThreshold",
          "type": "u64"
        },
        {
          "name": "initialPrice",
          "type": "u64"
        }
      ]
    },
    {
      "name": "resetBreaker",
      "discriminator": [
        76,
        102,
        147,
        41,
        41,
        213,
        230,
        221
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true
        },
        {
          "name": "breakerState",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  114,
                  101,
                  97,
                  107,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "account",
                "path": "breakerState.assetMint",
                "account": "breakerState"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "updateThreshold",
      "discriminator": [
        251,
        36,
        24,
        179,
        157,
        31,
        239,
        234
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true
        },
        {
          "name": "breakerState",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  114,
                  101,
                  97,
                  107,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              },
              {
                "kind": "account",
                "path": "breakerState.assetMint",
                "account": "breakerState"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "newMaxThreshold",
          "type": "u64"
        },
        {
          "name": "newWarningThreshold",
          "type": "u64"
        }
      ]
    },
    {
      "name": "validateAndUpdate",
      "discriminator": [
        207,
        55,
        177,
        141,
        141,
        87,
        223,
        45
      ],
      "accounts": [
        {
          "name": "caller",
          "docs": [
            "Any signer can trigger validation — this is a permissionless middleware gate."
          ],
          "signer": true
        },
        {
          "name": "oracleFeed",
          "docs": [
            "Validated via explicit key constraint against the stored `oracle_feed` pubkey.",
            "Data is read via zero-copy byte slicing at offset [32..40]."
          ]
        },
        {
          "name": "breakerState",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  114,
                  101,
                  97,
                  107,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "breakerState.authority",
                "account": "breakerState"
              },
              {
                "kind": "account",
                "path": "breakerState.assetMint",
                "account": "breakerState"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "writeOraclePrice",
      "discriminator": [
        189,
        141,
        252,
        182,
        69,
        148,
        117,
        102
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "oracleAccount",
          "docs": [
            "Must be owned by this program (enforced by `owner` constraint).",
            "In production, real oracle accounts are owned by Pyth/Switchboard,",
            "so this instruction inherently cannot affect live oracle data."
          ],
          "writable": true
        }
      ],
      "args": [
        {
          "name": "price",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "breakerState",
      "discriminator": [
        42,
        38,
        46,
        215,
        163,
        190,
        72,
        49
      ]
    }
  ],
  "events": [
    {
      "name": "breakerInitialized",
      "discriminator": [
        210,
        202,
        50,
        6,
        45,
        32,
        112,
        138
      ]
    },
    {
      "name": "breakerResetEvent",
      "discriminator": [
        248,
        226,
        35,
        214,
        230,
        174,
        120,
        91
      ]
    },
    {
      "name": "breakerTrippedEvent",
      "discriminator": [
        249,
        193,
        120,
        243,
        35,
        22,
        2,
        95
      ]
    },
    {
      "name": "breakerWarningEvent",
      "discriminator": [
        125,
        140,
        102,
        172,
        220,
        176,
        151,
        39
      ]
    },
    {
      "name": "priceUpdated",
      "discriminator": [
        154,
        72,
        87,
        150,
        246,
        230,
        23,
        217
      ]
    },
    {
      "name": "thresholdUpdated",
      "discriminator": [
        7,
        168,
        77,
        72,
        136,
        46,
        170,
        229
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "breakerTripped",
      "msg": "Market price velocity crossed maximum structural safety bounds. Circuit breaker tripped."
    },
    {
      "code": 6001,
      "name": "breakerSystemLocked",
      "msg": "Circuit execution pathways are frozen. Administrative override required to restore operations."
    },
    {
      "code": 6002,
      "name": "unauthorizedOverride",
      "msg": "Signer key identity deviations reject administrative override execution routes."
    },
    {
      "code": 6003,
      "name": "invalidOracleSource",
      "msg": "Price telemetry account key mismatch against verified state registry values."
    },
    {
      "code": 6004,
      "name": "malformedOracleData",
      "msg": "Target oracle data buffer length metrics fail to satisfy layout boundary offset checks."
    },
    {
      "code": 6005,
      "name": "sameSlotExecution",
      "msg": "Flash loan or multi-call exploit sequence detected. Execution blocked within identical slot boundary."
    },
    {
      "code": 6006,
      "name": "cpiReentrancyBlocked",
      "msg": "Cross-program invocation reentrancy vector detected. Direct transaction-level execution required."
    },
    {
      "code": 6007,
      "name": "arithmeticOverflow",
      "msg": "Arithmetic operation caused overflow or underflow in precision-critical calculation pipeline."
    },
    {
      "code": 6008,
      "name": "invalidThresholdConfig",
      "msg": "Warning threshold must be strictly less than maximum threshold for valid tier separation."
    }
  ],
  "types": [
    {
      "name": "breakerInitialized",
      "docs": [
        "Emitted once when a new circuit breaker register is provisioned via `initialize_breaker`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "breaker",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "assetMint",
            "type": "pubkey"
          },
          {
            "name": "oracleFeed",
            "type": "pubkey"
          },
          {
            "name": "maxThreshold",
            "type": "u64"
          },
          {
            "name": "warningThreshold",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "breakerResetEvent",
      "docs": [
        "Emitted when the authority invokes `reset_breaker` to restore nominal operations."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "breaker",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "slot",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "breakerState",
      "docs": [
        "Persistent Account Memory Footprint: 176 Bytes (Deterministic)",
        "",
        "┌──────────────────────┬──────────────────────┬──────────────────────┐",
        "│  Anchor Disc (8B)    │  Authority Pub (32B) │  Asset Mint Pub (32B)│",
        "├──────────────────────┼──────────────────────┼──────────────────────┤",
        "│  Oracle Feed (32B)   │  Last Price (8B)     │  Last Slot (8B)      │",
        "├──────────────────────┼──────────────────────┼──────────────────────┤",
        "│  EWMA Variance (16B) │  Max Threshold (8B)  │  Warn Thresh (8B)   │",
        "├──────────────────────┼──────────────────────┼──────────────────────┤",
        "│  Status (1B)         │  Bump (1B)           │  PADDING (22B)       │",
        "└──────────────────────┴──────────────────────┴──────────────────────┘",
        "",
        "Total: 8 + 32 + 32 + 32 + 8 + 8 + 16 + 8 + 8 + 1 + 1 + 22 = 176 bytes",
        "",
        "Status Register Encoding:",
        "0x00 = NOMINAL       — All circuits operational, variance within safe bounds",
        "0x01 = WARNING        — Soft threshold crossed, event emitted, execution continues",
        "0x02 = TRIPPED        — Hard threshold breached, all downstream execution blocked",
        "",
        "Upgrade Discipline:",
        "The 22-byte padding array is zeroed on initialization and reserved for future",
        "field expansion (e.g., dynamic alpha weights, multi-token tracking vectors).",
        "Existing field offsets remain permanently fixed to prevent state corruption",
        "across live Mainnet deployments."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "docs": [
              "The administrative authority pubkey. Also part of the PDA seed derivation.",
              "Only this key can invoke `reset_breaker` and `update_threshold`."
            ],
            "type": "pubkey"
          },
          {
            "name": "assetMint",
            "docs": [
              "The SPL token mint address this circuit breaker monitors.",
              "Immutable after initialization. Part of the PDA seed derivation."
            ],
            "type": "pubkey"
          },
          {
            "name": "oracleFeed",
            "docs": [
              "The on-chain oracle price feed account (e.g., Pyth, Switchboard).",
              "Validated on every `validate_and_update` call via explicit key constraint."
            ],
            "type": "pubkey"
          },
          {
            "name": "lastPrice",
            "docs": [
              "The last committed price reading from the oracle, stored as raw u64.",
              "Used to compute the price delta on the next validation cycle."
            ],
            "type": "u64"
          },
          {
            "name": "lastSlot",
            "docs": [
              "The network slot index of the last successful `validate_and_update` execution.",
              "Enforces the same-slot temporal isolation guard against flash loan vectors."
            ],
            "type": "u64"
          },
          {
            "name": "ewmaVariance",
            "docs": [
              "Exponentially Weighted Moving Average (EWMA) of price velocity variance.",
              "Stored in 128-bit space with 6-decimal fixed-point scaling (×1,000,000).",
              "Formula: σ²_t = (velocity × α + σ²_{t-1} × β) / 1,000,000"
            ],
            "type": "u128"
          },
          {
            "name": "maxThreshold",
            "docs": [
              "Hard threshold ceiling. If `ewma_variance` exceeds this value,",
              "the circuit breaker enters TRIPPED state (status = 0x02)."
            ],
            "type": "u64"
          },
          {
            "name": "warningThreshold",
            "docs": [
              "Soft threshold floor. If `ewma_variance` exceeds this value but stays",
              "below `max_threshold`, the system enters WARNING state (status = 0x01)."
            ],
            "type": "u64"
          },
          {
            "name": "status",
            "docs": [
              "Circuit breaker status register. See Status Register Encoding above."
            ],
            "type": "u8"
          },
          {
            "name": "bump",
            "docs": [
              "PDA bump seed cached for efficient re-derivation in account constraints."
            ],
            "type": "u8"
          },
          {
            "name": "padding",
            "docs": [
              "Reserved upgrade padding. Zero-filled on initialization.",
              "Future parameters unpack into these bytes without shifting existing offsets."
            ],
            "type": {
              "array": [
                "u8",
                22
              ]
            }
          }
        ]
      }
    },
    {
      "name": "breakerTrippedEvent",
      "docs": [
        "Emitted when the EWMA variance crosses `max_threshold`.",
        "The circuit breaker enters TRIPPED state (0x02). All subsequent",
        "`validate_and_update` calls will fail with `BreakerSystemLocked`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "breaker",
            "type": "pubkey"
          },
          {
            "name": "variance",
            "type": "u128"
          },
          {
            "name": "maxThreshold",
            "type": "u64"
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "slot",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "breakerWarningEvent",
      "docs": [
        "Emitted when the EWMA variance crosses the `warning_threshold` but stays",
        "below `max_threshold`. The system enters WARNING state (0x01) but does NOT",
        "block downstream execution. This gives protocols early warning to hedge."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "breaker",
            "type": "pubkey"
          },
          {
            "name": "variance",
            "type": "u128"
          },
          {
            "name": "warningThreshold",
            "type": "u64"
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "slot",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "priceUpdated",
      "docs": [
        "Emitted on every successful `validate_and_update` cycle.",
        "Off-chain indexers (Helius, Yellowstone geyser) subscribe to this for real-time dashboards."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "breaker",
            "type": "pubkey"
          },
          {
            "name": "price",
            "type": "u64"
          },
          {
            "name": "variance",
            "type": "u128"
          },
          {
            "name": "slot",
            "type": "u64"
          },
          {
            "name": "status",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "thresholdUpdated",
      "docs": [
        "Emitted when the authority reconfigures the volatility threshold parameters."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "breaker",
            "type": "pubkey"
          },
          {
            "name": "maxThreshold",
            "type": "u64"
          },
          {
            "name": "warningThreshold",
            "type": "u64"
          }
        ]
      }
    }
  ]
};
