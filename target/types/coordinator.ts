/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/coordinator.json`.
 */
export type Coordinator = {
  "address": "H9SoxrGsTYonm2wsz2HTq39CVXVo3oQZFG87YGaSxnA3",
  "metadata": {
    "name": "coordinator",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Coordinator program for CrunchDAO"
  },
  "instructions": [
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
          "name": "crunch",
          "writable": true
        },
        {
          "name": "cruncher"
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
                "kind": "arg",
                "path": "coordinatorPubkey"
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
          "name": "coordinatorPubkey",
          "type": "pubkey"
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
          }
        },
        {
          "name": "crunch",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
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
      "name": "payoutCheckpointBase",
      "discriminator": [
        6,
        219,
        179,
        156,
        203,
        122,
        187,
        221
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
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
          }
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
                "kind": "const",
                "value": [
                  48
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
      "name": "payoutCheckpointInitialize",
      "discriminator": [
        135,
        198,
        72,
        10,
        221,
        188,
        236,
        21
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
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
          }
        },
        {
          "name": "previousCheckpoint"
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
          "name": "checkpointIndex",
          "type": "string"
        },
        {
          "name": "start",
          "type": "u64"
        },
        {
          "name": "end",
          "type": "u64"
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
        }
      ]
    },
    {
      "name": "payoutCheckpointTransfer",
      "discriminator": [
        128,
        95,
        233,
        211,
        15,
        132,
        64,
        65
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "writable": true
        },
        {
          "name": "cruncher"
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
          "name": "checkpoint",
          "writable": true
        },
        {
          "name": "model"
        },
        {
          "name": "cruncherWallet",
          "writable": true
        },
        {
          "name": "cruncherWalletAta",
          "writable": true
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
          "name": "checkpointIndex",
          "type": "string"
        },
        {
          "name": "priceIndex",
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
          "name": "crunch",
          "writable": true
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
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "payoutReward",
      "discriminator": [
        182,
        50,
        150,
        214,
        199,
        37,
        162,
        176
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "writable": true
        },
        {
          "name": "leaderboard",
          "writable": true
        },
        {
          "name": "cruncherWallet",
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
          "name": "cruncherWalletAta",
          "writable": true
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
          "name": "leaderboardEntryIndex",
          "type": "u8"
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
          "name": "crunch",
          "writable": true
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
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "updateCoordinatorAuthority",
      "discriminator": [
        143,
        197,
        240,
        123,
        235,
        179,
        241,
        150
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
      "name": "updateCoordinatorUsdcmint",
      "discriminator": [
        44,
        246,
        85,
        17,
        35,
        150,
        32,
        172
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
          "name": "usdcMint",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "updateLeaderboard",
      "discriminator": [
        72,
        95,
        102,
        32,
        118,
        158,
        247,
        34
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "leaderboard",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  108,
                  101,
                  97,
                  100,
                  101,
                  114,
                  98,
                  111,
                  97,
                  114,
                  100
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
          "name": "crunch",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "entries",
          "type": {
            "vec": {
              "defined": {
                "name": "leaderboardEntry"
              }
            }
          }
        }
      ]
    },
    {
      "name": "updateModel",
      "discriminator": [
        76,
        230,
        44,
        16,
        103,
        83,
        24,
        73
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch",
          "writable": true
        },
        {
          "name": "cruncher"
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
          "name": "modelId",
          "type": "string"
        },
        {
          "name": "signature",
          "type": "string"
        },
        {
          "name": "resourceId",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "submissionId",
          "type": {
            "option": "string"
          }
        },
        {
          "name": "desiredState",
          "type": {
            "option": "string"
          }
        }
      ]
    },
    {
      "name": "withdrawUsdcFromCrunch",
      "discriminator": [
        235,
        16,
        183,
        172,
        107,
        40,
        171,
        86
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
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
          "name": "crunch"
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
          "name": "amount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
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
      "name": "leaderboard",
      "discriminator": [
        247,
        186,
        238,
        243,
        194,
        30,
        9,
        36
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
      "name": "payoutCheckpoint",
      "discriminator": [
        138,
        219,
        231,
        182,
        71,
        101,
        187,
        90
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
      "name": "onlyAdminCanUpdateAuthority",
      "msg": "Only Admin Can Update Authority"
    },
    {
      "code": 6001,
      "name": "onlyOwnerCanApproveCoordinator",
      "msg": "Only Admin Can Approve Coordinator"
    },
    {
      "code": 6002,
      "name": "onlyOwnerCanRegisterCoordinator",
      "msg": "Only Owner Can Register Coordinator"
    },
    {
      "code": 6003,
      "name": "onlyApprovedCoordinatorsCanCreateCrunch",
      "msg": "Only Approved Coordinators Can Create Crunch"
    },
    {
      "code": 6004,
      "name": "cruncherNotRegisteredForCrunch",
      "msg": "Cruncher Not Registered For Crunch"
    },
    {
      "code": 6005,
      "name": "cruncherAlreadyHasMaxModels",
      "msg": "Cruncher already has the maximum number of models"
    },
    {
      "code": 6006,
      "name": "modelIndexOutOfBounds",
      "msg": "Model index out of bounds"
    },
    {
      "code": 6007,
      "name": "onlyAdminCanEndTheCrunch",
      "msg": "Only Crunch Authority can end a crunch"
    },
    {
      "code": 6008,
      "name": "invalidCrunchStateToEnd",
      "msg": "Crunch is not in the started state"
    },
    {
      "code": 6009,
      "name": "onlyAdminCanUploadLeaderboard",
      "msg": "Only Crunch Authority can upload the leaderboard"
    },
    {
      "code": 6010,
      "name": "invalidCrunchStateToUploadLeaderboard",
      "msg": "Crunch is not in the ended state"
    },
    {
      "code": 6011,
      "name": "onlyAdminCanPayoutMargin",
      "msg": "Only Crunch Authority can payout the margin"
    },
    {
      "code": 6012,
      "name": "invalidCrunchStateToPayoutMargin",
      "msg": "Crunch is not in the leaderboard uploaded state"
    },
    {
      "code": 6013,
      "name": "onlyAdminCanPayoutRewards",
      "msg": "Only Crunch Authority can payout the rewards"
    },
    {
      "code": 6014,
      "name": "invalidCrunchStateToPayoutRewards",
      "msg": "Crunch is not in the leaderboard uploaded state"
    },
    {
      "code": 6015,
      "name": "alreadyPaidout",
      "msg": "Leaderboard entry has already been paid out"
    },
    {
      "code": 6016,
      "name": "invalidCruncherWallet",
      "msg": "Invalid Cruncher Wallet"
    },
    {
      "code": 6017,
      "name": "onlyAdminCanStartTheCrunch",
      "msg": "Only Crunch Authority can start a crunch"
    },
    {
      "code": 6018,
      "name": "invalidCrunchStateToStart",
      "msg": "Crunch is not in the created state"
    },
    {
      "code": 6019,
      "name": "rewardVaultInsufficientFunds",
      "msg": "Reward vault has insuccient funds"
    },
    {
      "code": 6020,
      "name": "crunchNotDistributed",
      "msg": "Crunch rewards are not distributed yet"
    },
    {
      "code": 6021,
      "name": "onlyAdminCanWithdrawUsdcTheCrunch",
      "msg": "Only Crunch Authority can withdraw USDC"
    },
    {
      "code": 6022,
      "name": "modelToUpdateNotFound",
      "msg": "Model to update not found"
    },
    {
      "code": 6023,
      "name": "onlyCrunchOwnerCanManagePayoutCheckpoint",
      "msg": "Only the crunch owner can manage a payout checkpoint"
    },
    {
      "code": 6024,
      "name": "tooManyPrizes",
      "msg": "Too many prizes"
    },
    {
      "code": 6025,
      "name": "invalidCheckpointInterval",
      "msg": "Invalid checkpoint interval"
    },
    {
      "code": 6026,
      "name": "invalidPriceIndex",
      "msg": "Invalid price index"
    },
    {
      "code": 6027,
      "name": "invalidCheckpointStatus",
      "msg": "Invalid checkpoint status"
    },
    {
      "code": 6028,
      "name": "prizeAlreadyProcessed",
      "msg": "Prize already processed"
    },
    {
      "code": 6029,
      "name": "invalidModelId",
      "msg": "Invalid model id"
    },
    {
      "code": 6030,
      "name": "previousCheckpointNotFinished",
      "msg": "Previous checkpoint not finished"
    },
    {
      "code": 6031,
      "name": "invalidPreviousCheckpointIndex",
      "msg": "Invalid previous checkpoint index"
    }
  ],
  "types": [
    {
      "name": "activeModel",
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
      "name": "checkpointPrizeRequest",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "prize",
            "type": "u64"
          },
          {
            "name": "player",
            "type": "pubkey"
          },
          {
            "name": "externalId",
            "type": "string"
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
            "name": "initialized"
          },
          {
            "name": "running"
          },
          {
            "name": "finished"
          },
          {
            "name": "stakingRewardsProcessed"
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
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "leaderboardAuthority",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "slug",
            "type": "string"
          },
          {
            "name": "name",
            "type": "string"
          },
          {
            "name": "description",
            "type": "string"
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
            "name": "owner",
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
            "name": "lastPayoutCheckpointIndex",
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
                  "name": "activeModel"
                }
              }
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
            "name": "leaderboardUploaded"
          },
          {
            "name": "distributed"
          },
          {
            "name": "marginPaidout"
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
      "name": "leaderboard",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "totalRewards",
            "type": "u32"
          },
          {
            "name": "distributedRewards",
            "type": "u32"
          },
          {
            "name": "entries",
            "type": {
              "vec": {
                "defined": {
                  "name": "leaderboardEntry"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "leaderboardEntry",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "cruncher",
            "type": "pubkey"
          },
          {
            "name": "position",
            "type": "u8"
          },
          {
            "name": "points",
            "type": "u16"
          },
          {
            "name": "reward",
            "type": "u16"
          },
          {
            "name": "paidout",
            "type": "bool"
          },
          {
            "name": "model",
            "type": "string"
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
          }
        ]
      }
    },
    {
      "name": "payoutCheckpoint",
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
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u16"
          },
          {
            "name": "startTimestamp",
            "type": "u64"
          },
          {
            "name": "endTimestamp",
            "type": "u64"
          },
          {
            "name": "prizes",
            "type": {
              "vec": {
                "defined": {
                  "name": "payoutCheckpointPrize"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "payoutCheckpointPrize",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "prize",
            "type": "u64"
          },
          {
            "name": "player",
            "type": "pubkey"
          },
          {
            "name": "processed",
            "type": "bool"
          },
          {
            "name": "externalId",
            "type": "string"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "configSeed",
      "type": "string",
      "value": "\"config\""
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
      "name": "crunchModelsSeed",
      "type": "string",
      "value": "\"crunch_models\""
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
      "name": "modelSeed",
      "type": "string",
      "value": "\"model\""
    },
    {
      "name": "payoutCheckpointSeed",
      "type": "string",
      "value": "\"payout_checkpoint\""
    }
  ]
};
