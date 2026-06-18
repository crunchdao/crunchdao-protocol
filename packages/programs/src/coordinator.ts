/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/coordinator.json`.
 */
export type Coordinator = {
  "address": "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN",
  "metadata": {
    "name": "coordinator",
    "version": "2.0.0",
    "spec": "0.1.0",
    "description": "Coordinator program for CrunchDAO"
  },
  "instructions": [
    {
      "name": "acceptCoordinatorAuthority",
      "discriminator": [
        236,
        35,
        149,
        237,
        106,
        67,
        58,
        219
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "addModel",
      "discriminator": [
        229,
        104,
        246,
        12,
        52,
        255,
        70,
        192
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "cruncher",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "checkpointClaimRecord",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  97,
                  121,
                  111,
                  117,
                  116,
                  95,
                  99,
                  104,
                  101,
                  99,
                  107,
                  112,
                  111,
                  105,
                  110,
                  116,
                  95,
                  99,
                  108,
                  97,
                  105,
                  109,
                  95,
                  114,
                  101,
                  99,
                  111,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "account",
                "path": "cruncher"
              }
            ]
          }
        },
        {
          "name": "model",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  111,
                  100,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "cruncher"
              },
              {
                "kind": "arg",
                "path": "modelId"
              }
            ]
          }
        },
        {
          "name": "crunchModels",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "crunchModelsZeroCopy",
          "writable": true,
          "optional": true
        },
        {
          "name": "crunchModelsConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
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
          "name": "crunchName",
          "type": "string"
        },
        {
          "name": "modelId",
          "type": "string"
        },
        {
          "name": "signature",
          "type": "string"
        },
        {
          "name": "submissionId",
          "type": "string"
        },
        {
          "name": "resourceId",
          "type": "string"
        },
        {
          "name": "hardwareType",
          "type": "string"
        },
        {
          "name": "desiredState",
          "type": "string"
        },
        {
          "name": "metadata",
          "type": {
            "option": "bytes"
          }
        }
      ]
    },
    {
      "name": "addOrUpdateModel",
      "discriminator": [
        232,
        108,
        203,
        147,
        185,
        23,
        199,
        163
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "cruncher",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "checkpointClaimRecord",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  97,
                  121,
                  111,
                  117,
                  116,
                  95,
                  99,
                  104,
                  101,
                  99,
                  107,
                  112,
                  111,
                  105,
                  110,
                  116,
                  95,
                  99,
                  108,
                  97,
                  105,
                  109,
                  95,
                  114,
                  101,
                  99,
                  111,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "account",
                "path": "cruncher"
              }
            ]
          }
        },
        {
          "name": "model",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  111,
                  100,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "cruncher"
              },
              {
                "kind": "arg",
                "path": "modelId"
              }
            ]
          }
        },
        {
          "name": "crunchModels",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "crunchModelsZeroCopy",
          "writable": true,
          "optional": true
        },
        {
          "name": "crunchModelsConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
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
          "name": "crunchName",
          "type": "string"
        },
        {
          "name": "modelId",
          "type": "string"
        },
        {
          "name": "signature",
          "type": "string"
        },
        {
          "name": "submissionId",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "resourceId",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "hardwareType",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "desiredState",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "metadata",
          "type": {
            "option": "bytes"
          }
        }
      ]
    },
    {
      "name": "approveCoordinator",
      "discriminator": [
        178,
        181,
        209,
        117,
        58,
        199,
        93,
        123
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "coordinatorAuthority"
              }
            ]
          }
        },
        {
          "name": "coordinatorAuthority"
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "checkpointAddPrizes",
      "discriminator": [
        67,
        1,
        67,
        58,
        228,
        237,
        100,
        91
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          },
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "checkpoint",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  97,
                  121,
                  111,
                  117,
                  116,
                  95,
                  99,
                  104,
                  101,
                  99,
                  107,
                  112,
                  111,
                  105,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "arg",
                "path": "checkpointIndex"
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
          "name": "crunchName",
          "type": "string"
        },
        {
          "name": "checkpointIndex",
          "type": "u16"
        },
        {
          "name": "prizes",
          "type": {
            "vec": {
              "defined": {
                "name": "checkpointPrizeRequest"
              }
            }
          }
        },
        {
          "name": "isLastBatch",
          "type": "bool"
        }
      ]
    },
    {
      "name": "checkpointClaim",
      "discriminator": [
        21,
        7,
        15,
        21,
        40,
        128,
        72,
        94
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "cruncher",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "checkpoint",
          "writable": true
        },
        {
          "name": "checkpointClaimRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  97,
                  121,
                  111,
                  117,
                  116,
                  95,
                  99,
                  104,
                  101,
                  99,
                  107,
                  112,
                  111,
                  105,
                  110,
                  116,
                  95,
                  99,
                  108,
                  97,
                  105,
                  109,
                  95,
                  114,
                  101,
                  99,
                  111,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "account",
                "path": "cruncher"
              }
            ]
          }
        },
        {
          "name": "cruncherWalletAta",
          "writable": true
        },
        {
          "name": "rewardVault",
          "writable": true,
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "rewardVaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "checkpointInitialize",
      "discriminator": [
        241,
        17,
        110,
        241,
        179,
        118,
        1,
        226
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          },
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "checkpoint",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        },
        {
          "name": "prizes",
          "type": {
            "vec": {
              "defined": {
                "name": "checkpointPrizeRequest"
              }
            }
          }
        },
        {
          "name": "isLastBatch",
          "type": "bool"
        }
      ]
    },
    {
      "name": "coordinatorFoundationTakeover",
      "discriminator": [
        103,
        157,
        14,
        193,
        120,
        200,
        24,
        197
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "coordinator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "config.coordinator_admin_authority",
                "account": "coordinatorConfig"
              }
            ]
          }
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "createCrunch",
      "discriminator": [
        96,
        32,
        216,
        154,
        159,
        140,
        229,
        59
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "name"
              }
            ]
          }
        },
        {
          "name": "rewardVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "rewardVaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "payoutAmount",
          "type": "u64"
        },
        {
          "name": "maxModelsPerCruncher",
          "type": "u8"
        }
      ]
    },
    {
      "name": "createCruncher",
      "discriminator": [
        19,
        121,
        103,
        195,
        168,
        103,
        183,
        221
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "cruncher",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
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
          "name": "name",
          "type": "string"
        }
      ]
    },
    {
      "name": "createHotkeyForCoordinator",
      "discriminator": [
        46,
        95,
        48,
        7,
        62,
        220,
        216,
        213
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinatorConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "smpHotkey",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  109,
                  112,
                  95,
                  104,
                  111,
                  116,
                  107,
                  101,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "coordinator.owner",
                "account": "coordinator"
              }
            ]
          }
        },
        {
          "name": "coordinator"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "hotkey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "createHotkeyForCruncher",
      "discriminator": [
        222,
        28,
        253,
        68,
        43,
        218,
        123,
        54
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinatorConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "smpHotkey",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  109,
                  112,
                  95,
                  104,
                  111,
                  116,
                  107,
                  101,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "cruncher.wallet",
                "account": "cruncher"
              }
            ]
          }
        },
        {
          "name": "cruncher"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "hotkey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "drainUsdc",
      "discriminator": [
        28,
        238,
        28,
        152,
        4,
        223,
        68,
        146
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          },
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "rewardVault",
          "writable": true
        },
        {
          "name": "rewardVaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "userAta",
          "writable": true
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "checkpoint",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  97,
                  121,
                  111,
                  117,
                  116,
                  95,
                  99,
                  104,
                  101,
                  99,
                  107,
                  112,
                  111,
                  105,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "account",
                "path": "crunch.last_checkpoint_index",
                "account": "crunch"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "endCrunch",
      "discriminator": [
        238,
        38,
        65,
        251,
        204,
        128,
        177,
        229
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          },
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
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
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "initConfig",
      "discriminator": [
        23,
        235,
        115,
        232,
        168,
        96,
        1,
        231
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "config",
          "type": {
            "defined": {
              "name": "coordinatorConfig"
            }
          }
        }
      ]
    },
    {
      "name": "initCrunchRegistrationState",
      "discriminator": [
        234,
        196,
        153,
        228,
        108,
        139,
        142,
        190
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinatorConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "crunch",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "crunchRegistrationState",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  114,
                  101,
                  103,
                  105,
                  115,
                  116,
                  114,
                  97,
                  116,
                  105,
                  111,
                  110,
                  95,
                  115,
                  116,
                  97,
                  116,
                  101,
                  95,
                  50
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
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
          "name": "crunchName",
          "type": "string"
        },
        {
          "name": "nextIndex",
          "type": "u16"
        }
      ]
    },
    {
      "name": "payoutMargin",
      "discriminator": [
        144,
        85,
        135,
        192,
        182,
        206,
        90,
        59
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          },
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "foundationWalletAta",
          "writable": true
        },
        {
          "name": "burnWalletAta",
          "writable": true
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "rewardVault",
          "writable": true,
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "rewardVaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "proposeCoordinatorAuthority",
      "discriminator": [
        200,
        31,
        76,
        98,
        228,
        240,
        175,
        1
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "pubKey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "registerCoordinator",
      "discriminator": [
        121,
        226,
        32,
        53,
        224,
        85,
        180,
        163
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "smpHotkey",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  109,
                  112,
                  95,
                  104,
                  111,
                  116,
                  107,
                  101,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "name",
          "type": "string"
        },
        {
          "name": "hotkey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "registerCruncher",
      "discriminator": [
        240,
        148,
        38,
        204,
        41,
        66,
        44,
        67
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "cruncher",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "payoutClaimRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  97,
                  121,
                  111,
                  117,
                  116,
                  95,
                  99,
                  104,
                  101,
                  99,
                  107,
                  112,
                  111,
                  105,
                  110,
                  116,
                  95,
                  99,
                  108,
                  97,
                  105,
                  109,
                  95,
                  114,
                  101,
                  99,
                  111,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "account",
                "path": "cruncher"
              }
            ]
          }
        },
        {
          "name": "crunchRegistrationState",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  114,
                  101,
                  103,
                  105,
                  115,
                  116,
                  114,
                  97,
                  116,
                  105,
                  111,
                  110,
                  95,
                  115,
                  116,
                  97,
                  116,
                  101,
                  95,
                  50
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "smpHotkey",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  109,
                  112,
                  95,
                  104,
                  111,
                  116,
                  107,
                  101,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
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
          "name": "crunchName",
          "type": "string"
        },
        {
          "name": "name",
          "type": "string"
        },
        {
          "name": "smpHotkey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "rejectCoordinator",
      "discriminator": [
        15,
        37,
        115,
        61,
        138,
        215,
        196,
        94
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "coordinatorAuthority"
              }
            ]
          }
        },
        {
          "name": "coordinatorAuthority"
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "rescueFunds",
      "discriminator": [
        238,
        204,
        8,
        81,
        89,
        43,
        193,
        103
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          },
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "crunch",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "rewardVaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "strayTokenAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "rewardVaultAuthority"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "usdcMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "rewardVault",
          "writable": true,
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        },
        {
          "name": "closeStrayAccount",
          "type": "bool"
        }
      ]
    },
    {
      "name": "resetCrunchCrunchers",
      "discriminator": [
        79,
        6,
        77,
        179,
        140,
        145,
        55,
        234
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinatorConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "resetHotkey",
      "discriminator": [
        19,
        94,
        107,
        56,
        97,
        219,
        107,
        62
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "smpHotkey",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  109,
                  112,
                  95,
                  104,
                  111,
                  116,
                  107,
                  101,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "signer"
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
          "name": "hotkey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "setCoordinatorCertificate",
      "discriminator": [
        223,
        56,
        79,
        68,
        15,
        68,
        146,
        20
      ],
      "accounts": [
        {
          "name": "signer",
          "docs": [
            "The coordinator owner who must sign"
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "docs": [
            "The coordinator account — must be owned by the signer and approved"
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "coordinatorCertificate",
          "docs": [
            "The certificate account, derived from coordinator owner"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114,
                  95,
                  99,
                  101,
                  114,
                  116,
                  105,
                  102,
                  105,
                  99,
                  97,
                  116,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "signer"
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
          "name": "certHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "slot",
          "type": "u8"
        }
      ]
    },
    {
      "name": "setupCrunchModels",
      "discriminator": [
        137,
        80,
        218,
        167,
        200,
        25,
        124,
        67
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "crunchModelsConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "crunchModels",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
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
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "setupCrunchModelsZerocopy",
      "discriminator": [
        249,
        213,
        22,
        156,
        127,
        215,
        175,
        83
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "crunchModelsConfig",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "crunchModels",
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "crunchModelsZeroCopy",
          "writable": true,
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "startCrunch",
      "discriminator": [
        156,
        215,
        54,
        144,
        94,
        4,
        59,
        219
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          },
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "rewardVault",
          "writable": true,
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "rewardVaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "sweepTokenAccounts",
      "discriminator": [
        42,
        177,
        103,
        23,
        222,
        245,
        203,
        41
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinator",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  111,
                  114,
                  100,
                  105,
                  110,
                  97,
                  116,
                  111,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          },
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "usdcMint"
        },
        {
          "name": "crunch",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "rewardVaultAuthority",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116,
                  95,
                  97,
                  117,
                  116,
                  104,
                  111,
                  114,
                  105,
                  116,
                  121
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "rewardVault",
          "writable": true,
          "relations": [
            "crunch"
          ]
        },
        {
          "name": "sourceTokenAccount",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "crunchName",
          "type": "string"
        }
      ]
    },
    {
      "name": "updateBurnMarginPercentage",
      "discriminator": [
        121,
        118,
        144,
        172,
        59,
        244,
        111,
        65
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "burnMarginPercentage",
          "type": "u8"
        }
      ]
    },
    {
      "name": "updateBurnWallet",
      "discriminator": [
        118,
        5,
        254,
        117,
        118,
        67,
        107,
        243
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "burnWallet",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "updateClaimExpirySeconds",
      "discriminator": [
        237,
        91,
        212,
        109,
        217,
        2,
        12,
        116
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "claimExpirySeconds",
          "type": "u32"
        }
      ]
    },
    {
      "name": "updateFoundationMarginPercentage",
      "discriminator": [
        83,
        224,
        145,
        237,
        45,
        56,
        136,
        162
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "foundationMarginPercentage",
          "type": "u8"
        }
      ]
    },
    {
      "name": "updateFoundationWallet",
      "discriminator": [
        148,
        197,
        253,
        104,
        223,
        0,
        217,
        175
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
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
          "name": "foundationWallet",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "upsertModel",
      "discriminator": [
        96,
        245,
        65,
        232,
        233,
        158,
        40,
        157
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104
                ]
              },
              {
                "kind": "arg",
                "path": "crunchName"
              }
            ]
          }
        },
        {
          "name": "cruncher",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "checkpointClaimRecord",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  97,
                  121,
                  111,
                  117,
                  116,
                  95,
                  99,
                  104,
                  101,
                  99,
                  107,
                  112,
                  111,
                  105,
                  110,
                  116,
                  95,
                  99,
                  108,
                  97,
                  105,
                  109,
                  95,
                  114,
                  101,
                  99,
                  111,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "account",
                "path": "cruncher"
              }
            ]
          }
        },
        {
          "name": "model",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  111,
                  100,
                  101,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "cruncher"
              },
              {
                "kind": "arg",
                "path": "modelId"
              }
            ]
          }
        },
        {
          "name": "crunchModels",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        },
        {
          "name": "crunchModelsZeroCopy",
          "writable": true,
          "optional": true
        },
        {
          "name": "crunchModelsConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  117,
                  110,
                  99,
                  104,
                  95,
                  109,
                  111,
                  100,
                  101,
                  108,
                  115,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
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
          "name": "crunchName",
          "type": "string"
        },
        {
          "name": "modelId",
          "type": "string"
        },
        {
          "name": "signature",
          "type": "string"
        },
        {
          "name": "submissionId",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "resourceId",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "hardwareType",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "desiredState",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "metadata",
          "type": {
            "option": "bytes"
          }
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "checkpoint",
      "discriminator": [
        199,
        62,
        186,
        186,
        98,
        119,
        211,
        139
      ]
    },
    {
      "name": "checkpointClaimRecord",
      "discriminator": [
        238,
        107,
        71,
        10,
        67,
        183,
        122,
        119
      ]
    },
    {
      "name": "coordinator",
      "discriminator": [
        234,
        133,
        61,
        140,
        173,
        3,
        10,
        188
      ]
    },
    {
      "name": "coordinatorCertificate",
      "discriminator": [
        220,
        64,
        8,
        146,
        23,
        171,
        158,
        0
      ]
    },
    {
      "name": "coordinatorConfig",
      "discriminator": [
        172,
        64,
        171,
        72,
        168,
        230,
        93,
        208
      ]
    },
    {
      "name": "crunch",
      "discriminator": [
        93,
        242,
        143,
        57,
        202,
        120,
        98,
        39
      ]
    },
    {
      "name": "crunchModels",
      "discriminator": [
        242,
        169,
        218,
        113,
        199,
        15,
        159,
        109
      ]
    },
    {
      "name": "crunchModelsConfig",
      "discriminator": [
        208,
        34,
        14,
        45,
        189,
        220,
        230,
        55
      ]
    },
    {
      "name": "crunchModelsZeroCopy",
      "discriminator": [
        195,
        138,
        116,
        191,
        30,
        245,
        29,
        49
      ]
    },
    {
      "name": "crunchRegistrationState",
      "discriminator": [
        89,
        6,
        107,
        46,
        254,
        107,
        173,
        8
      ]
    },
    {
      "name": "cruncher",
      "discriminator": [
        11,
        79,
        234,
        93,
        197,
        78,
        203,
        37
      ]
    },
    {
      "name": "model",
      "discriminator": [
        152,
        221,
        247,
        122,
        185,
        125,
        223,
        151
      ]
    },
    {
      "name": "smpHotkey",
      "discriminator": [
        230,
        240,
        235,
        169,
        128,
        86,
        199,
        231
      ]
    }
  ],
  "events": [
    {
      "name": "crunchEnded",
      "discriminator": [
        146,
        22,
        222,
        11,
        208,
        215,
        108,
        102
      ]
    },
    {
      "name": "crunchPaidout",
      "discriminator": [
        61,
        117,
        193,
        27,
        89,
        13,
        234,
        28
      ]
    },
    {
      "name": "crunchStarted",
      "discriminator": [
        139,
        116,
        227,
        58,
        40,
        70,
        113,
        23
      ]
    },
    {
      "name": "crunchUpdated",
      "discriminator": [
        115,
        208,
        67,
        115,
        153,
        80,
        230,
        63
      ]
    },
    {
      "name": "cruncherMarginsPaidout",
      "discriminator": [
        158,
        184,
        224,
        242,
        223,
        147,
        189,
        46
      ]
    },
    {
      "name": "cruncherWalletPaidout",
      "discriminator": [
        231,
        32,
        184,
        83,
        67,
        121,
        151,
        95
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "onlyAdminAllowed",
      "msg": "Only Admin Can Access This Functionality"
    },
    {
      "code": 6001,
      "name": "onlyAdminCanManageCoordinator",
      "msg": "Only Admin Can Manage Coordinator"
    },
    {
      "code": 6002,
      "name": "onlyApprovedCoordinatorsAllowed",
      "msg": "Only Approved Coordinators are allowed"
    },
    {
      "code": 6003,
      "name": "cruncherNotRegisteredForCrunch",
      "msg": "Cruncher Not Registered For Crunch"
    },
    {
      "code": 6004,
      "name": "cruncherAlreadyHasMaxModels",
      "msg": "Cruncher already has the maximum number of models"
    },
    {
      "code": 6005,
      "name": "invalidCrunchStateToEnd",
      "msg": "Crunch is not in the started state"
    },
    {
      "code": 6006,
      "name": "invalidCrunchStateToPayoutMargin",
      "msg": "Crunch is not in end state"
    },
    {
      "code": 6007,
      "name": "onlyAdminCanStartTheCrunch",
      "msg": "Only Crunch Authority can start a crunch"
    },
    {
      "code": 6008,
      "name": "invalidCrunchStateToStart",
      "msg": "Crunch is not in the created state"
    },
    {
      "code": 6009,
      "name": "rewardVaultInsufficientFunds",
      "msg": "Reward vault has insufficient funds"
    },
    {
      "code": 6010,
      "name": "crunchMarginNotPaidout",
      "msg": "Crunch margins are not paid out yet"
    },
    {
      "code": 6011,
      "name": "onlyAdminCanWithdrawUsdcTheCrunch",
      "msg": "Only Crunch Authority can withdraw USDC"
    },
    {
      "code": 6012,
      "name": "modelToUpdateNotFound",
      "msg": "Model to update not found"
    },
    {
      "code": 6013,
      "name": "onlyCrunchOwnerCanManagePayoutCheckpoint",
      "msg": "Only the crunch owner can manage a payout checkpoint"
    },
    {
      "code": 6014,
      "name": "tooManyPrizes",
      "msg": "Too many prizes"
    },
    {
      "code": 6015,
      "name": "noPrizes",
      "msg": "No prizes"
    },
    {
      "code": 6016,
      "name": "onlyOwnerCanUpdateModel",
      "msg": "Only owner can update the model"
    },
    {
      "code": 6017,
      "name": "crunchMustBeStarted",
      "msg": "Crunch must be started"
    },
    {
      "code": 6018,
      "name": "nameTooLong",
      "msg": "Name must be less than or equal to 32 characters"
    },
    {
      "code": 6019,
      "name": "metadataTooLong",
      "msg": "Metadata must be less than or equal to 1000 bytes"
    },
    {
      "code": 6020,
      "name": "noProposedAdmin",
      "msg": "No proposed admin"
    },
    {
      "code": 6021,
      "name": "onlyProposedAdminCanAccept",
      "msg": "Only proposed admin can accept"
    },
    {
      "code": 6022,
      "name": "invalidBurnMarginPercentage",
      "msg": "Invalid burn margin percentage"
    },
    {
      "code": 6023,
      "name": "invalidFoundationMarginPercentage",
      "msg": "Invalid foundation margin percentage"
    },
    {
      "code": 6024,
      "name": "prizesAlreadyLoaded",
      "msg": "Prizes already loaded"
    },
    {
      "code": 6025,
      "name": "checkpointTooYoung",
      "msg": "Checkpoint too young"
    },
    {
      "code": 6026,
      "name": "oneClaimablePrizePerCheckpointPerCruncher",
      "msg": "One claimable prize per checkpoint per cruncher"
    },
    {
      "code": 6027,
      "name": "invalidCheckpointIndex",
      "msg": "Invalid checkpoint index"
    },
    {
      "code": 6028,
      "name": "zeroCopyCrunchModelsAlreadySetup",
      "msg": "zero copy crunch models account already setup"
    },
    {
      "code": 6029,
      "name": "activeModelsOverflow",
      "msg": "Active models overflow"
    },
    {
      "code": 6030,
      "name": "crunchModelsAccountMissing",
      "msg": "Crunch models account missing"
    },
    {
      "code": 6031,
      "name": "crunchModelsZeroCopyAccountMissing",
      "msg": "Crunch models zero copy account missing"
    },
    {
      "code": 6032,
      "name": "crunchModelsConfigMismatch",
      "msg": "Crunch models configuration mismatch"
    },
    {
      "code": 6033,
      "name": "crunchModelsMismatch",
      "msg": "Crunch models account mismatch"
    },
    {
      "code": 6034,
      "name": "invalidHotkey",
      "msg": "Invalid hotkey"
    },
    {
      "code": 6035,
      "name": "sweepTokenAccountsInvalidTokenAccount",
      "msg": "Invalid token account in sweep_token_accounts"
    },
    {
      "code": 6036,
      "name": "sweepTokenAccountsInvalidTokenAccountOwner",
      "msg": "Invalid token account owner in sweep_token_accounts"
    },
    {
      "code": 6037,
      "name": "sweepTokenAccountsMintMismatch",
      "msg": "Invalid mint in sweep_token_accounts"
    },
    {
      "code": 6038,
      "name": "onlyCoordinatorOwnerCanSetCertificate",
      "msg": "Only the coordinator owner can set the certificate"
    },
    {
      "code": 6039,
      "name": "invalidCertificateSlot",
      "msg": "Invalid certificate slot (must be 0 or 1)"
    },
    {
      "code": 6040,
      "name": "invalidCertificateHash",
      "msg": "Invalid certificate hash (must not be all zeros)"
    },
    {
      "code": 6041,
      "name": "cannotRescueIntoSelf",
      "msg": "Cannot rescue funds into the same account"
    },
    {
      "code": 6042,
      "name": "onlyCoordinatorCanRescueFunds",
      "msg": "Only the coordinator can rescue funds"
    }
  ],
  "types": [
    {
      "name": "checkpoint",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "checkpointStatus"
              }
            }
          },
          {
            "name": "crunch",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "coordinator",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u16"
          },
          {
            "name": "timestamp",
            "type": "i64"
          },
          {
            "name": "prizes",
            "type": {
              "vec": {
                "defined": {
                  "name": "checkpointPrize"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "checkpointClaimRecord",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "cruncherIndex",
            "type": "u16"
          },
          {
            "name": "crunch",
            "type": "pubkey"
          },
          {
            "name": "checkpointIndex",
            "type": "u16"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "checkpointPrize",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "prize",
            "type": "u64"
          },
          {
            "name": "cruncherIndex",
            "type": "u16"
          },
          {
            "name": "claimed",
            "type": "bool"
          }
        ]
      }
    },
    {
      "name": "checkpointPrizeRequest",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "prize",
            "type": "u64"
          },
          {
            "name": "cruncherIndex",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "checkpointStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "loadingPrizes"
          },
          {
            "name": "loadedPrizes"
          },
          {
            "name": "fullyClaimed"
          }
        ]
      }
    },
    {
      "name": "coordinator",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "state",
            "type": {
              "defined": {
                "name": "coordinatorState"
              }
            }
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "name",
            "type": "string"
          }
        ]
      }
    },
    {
      "name": "coordinatorCertificate",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "coordinator",
            "docs": [
              "The coordinator's wallet (owner)"
            ],
            "type": "pubkey"
          },
          {
            "name": "certHash",
            "docs": [
              "SHA-256 hash of the primary certificate's DER-encoded public key"
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "certHashSecondary",
            "docs": [
              "SHA-256 hash of the secondary certificate (for rotation). All zeros if not set."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "primaryUpdatedAt",
            "docs": [
              "Timestamp when the primary cert was last updated"
            ],
            "type": "i64"
          },
          {
            "name": "secondaryUpdatedAt",
            "docs": [
              "Timestamp when the secondary cert was last updated"
            ],
            "type": "i64"
          },
          {
            "name": "bump",
            "docs": [
              "PDA bump"
            ],
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "coordinatorConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "coordinatorAdminAuthority",
            "type": "pubkey"
          },
          {
            "name": "proposedCoordinatorAdminAuthority",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "rewardProgramAuthority",
            "type": "pubkey"
          },
          {
            "name": "slashCustody",
            "type": "pubkey"
          },
          {
            "name": "usdcMint",
            "type": "pubkey"
          },
          {
            "name": "burnMarginPercentage",
            "type": "u8"
          },
          {
            "name": "foundationMarginPercentage",
            "type": "u8"
          },
          {
            "name": "foundationWallet",
            "type": "pubkey"
          },
          {
            "name": "burnWallet",
            "type": "pubkey"
          },
          {
            "name": "claimExpirySeconds",
            "type": "u32"
          }
        ]
      }
    },
    {
      "name": "coordinatorState",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "pending"
          },
          {
            "name": "approved"
          },
          {
            "name": "rejected"
          }
        ]
      }
    },
    {
      "name": "crunch",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "coordinator",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "rewardVaultAuthorityBump",
            "type": "u8"
          },
          {
            "name": "rewardVault",
            "type": "pubkey"
          },
          {
            "name": "rewardVaultBump",
            "type": "u8"
          },
          {
            "name": "state",
            "type": {
              "defined": {
                "name": "crunchState"
              }
            }
          },
          {
            "name": "lastCheckpointIndex",
            "type": "u16"
          },
          {
            "name": "maxModelsPerCruncher",
            "type": "u8"
          },
          {
            "name": "payoutAmount",
            "type": "u64"
          },
          {
            "name": "coordinatorNodeIp",
            "type": "string"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "crunchers",
            "type": {
              "vec": "pubkey"
            }
          }
        ]
      }
    },
    {
      "name": "crunchEnded",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunchPubkey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "crunchModels",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "initialized",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "crunchId",
            "type": "pubkey"
          },
          {
            "name": "models",
            "type": {
              "vec": {
                "defined": {
                  "name": "coordinator::state::crunch_models::ActiveModel"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "crunchModelsConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "crunchModelsZerocopyAddress",
            "type": {
              "option": "pubkey"
            }
          }
        ]
      }
    },
    {
      "name": "crunchModelsZeroCopy",
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunchId",
            "type": "pubkey"
          },
          {
            "name": "nextModelIndex",
            "type": "u16"
          },
          {
            "name": "models",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "coordinator::state::crunch_models_zerocopy::ActiveModel"
                  }
                },
                5000
              ]
            }
          }
        ]
      }
    },
    {
      "name": "crunchPaidout",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunchPubkey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "crunchRegistrationState",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "crunch",
            "type": "pubkey"
          },
          {
            "name": "nextIndex",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "crunchStarted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunchPubkey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "crunchState",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "created"
          },
          {
            "name": "started"
          },
          {
            "name": "ended"
          },
          {
            "name": "marginPaidout"
          },
          {
            "name": "drained"
          }
        ]
      }
    },
    {
      "name": "crunchUpdated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunchPubkey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "cruncher",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "initialized",
            "type": "bool"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "wallet",
            "type": "pubkey"
          },
          {
            "name": "name",
            "type": "string"
          }
        ]
      }
    },
    {
      "name": "cruncherMarginsPaidout",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "cruncherPubkey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "cruncherWalletPaidout",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "cruncherPubkey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "desiredState",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "start"
          },
          {
            "name": "stop"
          }
        ]
      }
    },
    {
      "name": "hardwareType",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "cpu"
          },
          {
            "name": "gpu"
          }
        ]
      }
    },
    {
      "name": "model",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "initialized",
            "type": "bool"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "modelHost",
            "type": {
              "defined": {
                "name": "modelHost"
              }
            }
          },
          {
            "name": "hardwareType",
            "type": {
              "defined": {
                "name": "hardwareType"
              }
            }
          },
          {
            "name": "submissionId",
            "type": "string"
          },
          {
            "name": "resourceId",
            "type": "string"
          },
          {
            "name": "id",
            "type": "string"
          },
          {
            "name": "signature",
            "type": "string"
          },
          {
            "name": "metadata",
            "type": "bytes"
          }
        ]
      }
    },
    {
      "name": "modelHost",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "phala"
          },
          {
            "name": "awsecs"
          }
        ]
      }
    },
    {
      "name": "smpHotkey",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "hotkey",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "coordinator::state::crunch_models::ActiveModel",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "modelKey",
            "type": "pubkey"
          },
          {
            "name": "desiredState",
            "type": {
              "defined": {
                "name": "desiredState"
              }
            }
          },
          {
            "name": "cruncherIndex",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "coordinator::state::crunch_models_zerocopy::ActiveModel",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "modelKey",
            "type": "pubkey"
          },
          {
            "name": "desiredState",
            "type": "u8"
          },
          {
            "name": "padding1",
            "type": "u8"
          },
          {
            "name": "cruncherIndex",
            "type": "u16"
          },
          {
            "name": "padding2",
            "type": "u16"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "checkpointClaimRecordSeed",
      "type": "string",
      "value": "\"payout_checkpoint_claim_record\""
    },
    {
      "name": "checkpointSeed",
      "type": "string",
      "value": "\"payout_checkpoint\""
    },
    {
      "name": "configSeed",
      "type": "string",
      "value": "\"config\""
    },
    {
      "name": "coordinatorCertificateSeed",
      "type": "string",
      "value": "\"coordinator_certificate\""
    },
    {
      "name": "coordinatorSeed",
      "type": "string",
      "value": "\"coordinator\""
    },
    {
      "name": "cruncherSeed",
      "type": "string",
      "value": "\"cruncher\""
    },
    {
      "name": "crunchAuthoritySeed",
      "type": "string",
      "value": "\"crunch_deposit_authority\""
    },
    {
      "name": "crunchModelsConfigSeed",
      "type": "string",
      "value": "\"crunch_models_config\""
    },
    {
      "name": "crunchModelsSeed",
      "type": "string",
      "value": "\"crunch_models\""
    },
    {
      "name": "crunchRegistrationStateSeed",
      "type": "string",
      "value": "\"crunch_registration_state_2\""
    },
    {
      "name": "crunchSeed",
      "type": "string",
      "value": "\"crunch\""
    },
    {
      "name": "crunchVaultSeed",
      "type": "string",
      "value": "\"crunch_vault\""
    },
    {
      "name": "leaderboardSeed",
      "type": "string",
      "value": "\"leaderboard\""
    },
    {
      "name": "maxBurnMarginPercentage",
      "type": "u8",
      "value": "10"
    },
    {
      "name": "maxCoordinatorNameLength",
      "type": "u8",
      "value": "32"
    },
    {
      "name": "maxCruncherNameLength",
      "type": "u8",
      "value": "32"
    },
    {
      "name": "maxCrunchNameLength",
      "type": "u8",
      "value": "32"
    },
    {
      "name": "maxFoundationMarginPercentage",
      "type": "u8",
      "value": "10"
    },
    {
      "name": "maxMetadataFieldLength",
      "type": "u16",
      "value": "1000"
    },
    {
      "name": "maxModelFieldLength",
      "type": "u8",
      "value": "40"
    },
    {
      "name": "maxPrizesInBatch",
      "type": "u8",
      "value": "60"
    },
    {
      "name": "maxPrizesInCheckpoint",
      "type": "u16",
      "value": "920"
    },
    {
      "name": "modelSeed",
      "type": "string",
      "value": "\"model\""
    },
    {
      "name": "smpHotkey",
      "type": "string",
      "value": "\"smp_hotkey\""
    }
  ]
};
