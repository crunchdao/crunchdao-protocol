/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/coordinator_pool.json`.
 */
export type CoordinatorPool = {
  "address": "CR5swbhX9CQQG59Bs9No2UEM7nqgTWW9LYKb8dtbHSvS",
  "metadata": {
    "name": "coordinatorPool",
    "version": "1.0.3",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "acceptRewardProgramAuthority",
      "discriminator": [
        125,
        25,
        55,
        59,
        36,
        103,
        102,
        61
      ],
      "accounts": [
        {
          "name": "proposedAuthority",
          "signer": true
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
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
      "name": "addCoordinator",
      "discriminator": [
        99,
        176,
        86,
        130,
        54,
        165,
        66,
        69
      ],
      "accounts": [
        {
          "name": "stakingAdminAuthority",
          "signer": true
        },
        {
          "name": "configAccount",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                202,
                79,
                162,
                214,
                0,
                103,
                140,
                93,
                112,
                225,
                254,
                194,
                108,
                113,
                202,
                248,
                183,
                255,
                110,
                86,
                23,
                64,
                127,
                228,
                48,
                80,
                185,
                69,
                252,
                94,
                35
              ]
            }
          }
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        }
      ],
      "args": [
        {
          "name": "coordinator",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "addCrunchModel",
      "discriminator": [
        212,
        25,
        119,
        210,
        100,
        93,
        81,
        140
      ],
      "accounts": [
        {
          "name": "payer",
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
                "path": "payer"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "crunch"
        },
        {
          "name": "crunchModels"
        },
        {
          "name": "model"
        },
        {
          "name": "payoutClaimRecord",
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
                "path": "model.owner",
                "account": "model"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "crunchModelPool",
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
                  95,
                  112,
                  111,
                  111,
                  108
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
          "name": "currentShard",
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
                  95,
                  112,
                  111,
                  111,
                  108,
                  95,
                  115,
                  104,
                  97,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunchModelPool"
              },
              {
                "kind": "arg",
                "path": "modelShardIndex"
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
          "name": "modelShardIndex",
          "type": "u8"
        }
      ]
    },
    {
      "name": "addEmissionCheckpoint",
      "discriminator": [
        199,
        71,
        38,
        40,
        156,
        223,
        249,
        223
      ],
      "accounts": [
        {
          "name": "signer",
          "docs": [
            "The coordinator creating the emission checkpoint (must be a signer)"
          ],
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
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "crunch"
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinatorPoolData",
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "emissionCheckpointsBuffer",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "addressIndexMap",
          "relations": [
            "poolConfig"
          ]
        }
      ],
      "args": [
        {
          "name": "cruncherRewards",
          "type": {
            "vec": {
              "defined": {
                "name": "cruncherRewardRequest"
              }
            }
          }
        },
        {
          "name": "computeProviderRewards",
          "type": {
            "vec": {
              "defined": {
                "name": "providerRewardRequest"
              }
            }
          }
        },
        {
          "name": "dataProviderRewards",
          "type": {
            "vec": {
              "defined": {
                "name": "providerRewardRequest"
              }
            }
          }
        }
      ]
    },
    {
      "name": "advanceEpoch",
      "discriminator": [
        93,
        138,
        234,
        218,
        241,
        230,
        132,
        38
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "coordinatorPoolConfig"
          ]
        },
        {
          "name": "emissionCheckpointsBuffer",
          "writable": true,
          "relations": [
            "coordinatorPoolConfig"
          ]
        },
        {
          "name": "coordinatorPoolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "seasons",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  97,
                  115,
                  111,
                  110,
                  115
                ]
              }
            ]
          }
        },
        {
          "name": "coordinatorPoolRewardCustody",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "coordinatorPoolConfig"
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
                "path": "coordinator_pool_config.crnch_mint",
                "account": "coordinatorPoolConfig"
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
        }
      ],
      "args": []
    },
    {
      "name": "claim",
      "discriminator": [
        62,
        198,
        214,
        193,
        213,
        159,
        108,
        210
      ],
      "accounts": [
        {
          "name": "payer",
          "docs": [
            "Pays rent for delegation records; does not need to own the stake account.",
            "This instruction needs to be permissionless so that the pool authority can claim on behalf of any delegator.",
            "Needed to merge positions and to process slashes.",
            "CHECK : This AccountInfo is safe because it's a signer"
          ],
          "writable": true,
          "signer": true
        },
        {
          "name": "stakePositions",
          "writable": true
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "poolRewardCustody",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "poolConfig"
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
                "path": "pool_config.crnch_mint",
                "account": "coordinatorPoolConfig"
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
          "name": "stakeAccountCustody",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "stake_account.user_key",
                "account": "stakingAccount"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                202,
                79,
                162,
                214,
                0,
                103,
                140,
                93,
                112,
                225,
                254,
                194,
                108,
                113,
                202,
                248,
                183,
                255,
                110,
                86,
                23,
                64,
                127,
                228,
                48,
                80,
                185,
                69,
                252,
                94,
                35
              ]
            }
          }
        },
        {
          "name": "coordinator",
          "docs": [
            "CHECK : The coordinator will be checked against data in the coordinator_pool_data"
          ]
        },
        {
          "name": "stakeAccount"
        },
        {
          "name": "delegationRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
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
                "path": "coordinator"
              },
              {
                "kind": "account",
                "path": "stakeAccount"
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
      "args": [],
      "returns": "u64"
    },
    {
      "name": "claimCrunchEmissions",
      "discriminator": [
        221,
        211,
        130,
        201,
        73,
        162,
        64,
        122
      ],
      "accounts": [
        {
          "name": "payer",
          "signer": true
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "poolRewardCustody",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "poolConfig"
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
                "path": "pool_config.crnch_mint",
                "account": "coordinatorPoolConfig"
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
          "name": "epochEmissionCustody",
          "writable": true
        },
        {
          "name": "coordinator",
          "docs": [
            "CHECK : The coordinator will be checked against data in the coordinator_pool_data"
          ]
        },
        {
          "name": "epochClaimRecordMaybe",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  112,
                  111,
                  99,
                  104,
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
                "path": "coordinator"
              },
              {
                "kind": "account",
                "path": "payer"
              }
            ]
          }
        },
        {
          "name": "epochClaimRecordProviderMaybe",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  112,
                  111,
                  99,
                  104,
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
                  100,
                  95,
                  112,
                  114,
                  111,
                  118,
                  105,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "coordinator"
              },
              {
                "kind": "account",
                "path": "payer"
              }
            ]
          }
        },
        {
          "name": "addressIndexMapItem",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  100,
                  100,
                  114,
                  101,
                  115,
                  115,
                  95,
                  105,
                  110,
                  100,
                  101,
                  120,
                  95,
                  109,
                  97,
                  112,
                  95,
                  105,
                  116,
                  101,
                  109
                ]
              },
              {
                "kind": "account",
                "path": "payer"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [],
      "returns": "u64"
    },
    {
      "name": "claimModelRewards",
      "discriminator": [
        157,
        101,
        190,
        188,
        23,
        60,
        18,
        214
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch"
        },
        {
          "name": "cruncher"
        },
        {
          "name": "crunchModelRewards",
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
                  95,
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "account",
                "path": "model_rewards_claim_record.last_epoch",
                "account": "crunchModelRewardsClaimRecord"
              }
            ]
          }
        },
        {
          "name": "modelRewardsClaimRecord",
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
          "name": "payoutClaimRecord",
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
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "poolRewardCustody",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "poolConfig"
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
                "path": "pool_config.crnch_mint",
                "account": "coordinatorPoolConfig"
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
          "name": "stakingConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakeAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  97,
                  99,
                  99,
                  111,
                  117,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "stakeAccountOwner"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakePositions",
          "writable": true
        },
        {
          "name": "stakeAccountOwner"
        },
        {
          "name": "depositAuthority",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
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
                "path": "stakeAccount"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "depositCustody",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "stakeAccountOwner"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "slashCustody",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "stakingProgram",
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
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
      "name": "createSeason",
      "discriminator": [
        38,
        108,
        29,
        127,
        60,
        126,
        101,
        3
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "seasons",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  97,
                  115,
                  111,
                  110,
                  115
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "startEpoch",
          "type": "u64"
        },
        {
          "name": "endEpoch",
          "type": "u64"
        },
        {
          "name": "epochEmission",
          "type": "u64"
        }
      ]
    },
    {
      "name": "createSlashEvent",
      "discriminator": [
        7,
        214,
        12,
        127,
        239,
        247,
        253,
        117
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "writable": true,
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinator",
          "docs": [
            "CHECK : The coordinator will be checked against data in the pool_data"
          ]
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "slashEvent",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  108,
                  97,
                  115,
                  104,
                  45,
                  101,
                  118,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "coordinator"
              },
              {
                "kind": "arg",
                "path": "index"
              }
            ]
          }
        },
        {
          "name": "slashCustody",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "index",
          "type": "u64"
        },
        {
          "name": "slashRatio",
          "type": "u64"
        },
        {
          "name": "delegateSlashRatio",
          "type": "u64"
        }
      ]
    },
    {
      "name": "crunchModelAdvance",
      "discriminator": [
        107,
        17,
        90,
        2,
        23,
        166,
        106,
        183
      ],
      "accounts": [
        {
          "name": "coordinator",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch"
        },
        {
          "name": "crunchModelPool",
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
                  95,
                  112,
                  111,
                  111,
                  108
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
          "name": "crunchModelRewards",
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
                  95,
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              },
              {
                "kind": "account",
                "path": "crunch_model_pool.last_updated_epoch",
                "account": "crunchModelPool"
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
          "name": "crunchModelInput",
          "type": {
            "vec": {
              "defined": {
                "name": "cruncherModelAdvanceRequest"
              }
            }
          }
        }
      ]
    },
    {
      "name": "delegate",
      "discriminator": [
        90,
        147,
        75,
        178,
        85,
        88,
        4,
        137
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinator"
        },
        {
          "name": "configAccount",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakeAccount",
          "docs": [
            "CHECK : This AccountInfo is safe because it's a checked PDA"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  97,
                  99,
                  99,
                  111,
                  117,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakePositions",
          "docs": [
            "CHECK : This AccountInfo is safe because it will checked in staking program"
          ],
          "writable": true
        },
        {
          "name": "stakeAccountCustody",
          "docs": [
            "CHECK : This AccountInfo is safe because it will checked in staking program"
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakingProgram",
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "initialiseSeasons",
      "discriminator": [
        17,
        156,
        201,
        93,
        55,
        97,
        107,
        111
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "seasons",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  97,
                  115,
                  111,
                  110,
                  115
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
      "name": "initializeCrunchModelPool",
      "discriminator": [
        250,
        179,
        122,
        193,
        28,
        23,
        197,
        162
      ],
      "accounts": [
        {
          "name": "payer",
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
                "path": "payer"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "crunchModelPool",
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
                  95,
                  112,
                  111,
                  111,
                  108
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
          "name": "firstShard",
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
                  95,
                  112,
                  111,
                  111,
                  108,
                  95,
                  115,
                  104,
                  97,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunchModelPool"
              },
              {
                "kind": "const",
                "value": [
                  0
                ]
              }
            ]
          }
        },
        {
          "name": "crunch"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "stakingThreshold",
          "type": "u64"
        },
        {
          "name": "cFac",
          "type": "u64"
        },
        {
          "name": "mmFac",
          "type": "u64"
        }
      ]
    },
    {
      "name": "initializePool",
      "discriminator": [
        95,
        180,
        10,
        172,
        84,
        174,
        232,
        40
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "configAccount",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                202,
                79,
                162,
                214,
                0,
                103,
                140,
                93,
                112,
                225,
                254,
                194,
                108,
                113,
                202,
                248,
                183,
                255,
                110,
                86,
                23,
                64,
                127,
                228,
                48,
                80,
                185,
                69,
                252,
                94,
                35
              ]
            }
          }
        },
        {
          "name": "coordinatorPoolData",
          "writable": true
        },
        {
          "name": "emissionCheckpointsBuffer",
          "writable": true
        },
        {
          "name": "addressIndexMap",
          "writable": true
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "slashCustody"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "rewardProgramAuthority",
          "type": "pubkey"
        },
        {
          "name": "baseEmission",
          "type": "u64"
        },
        {
          "name": "coordinatorMinActivationSelfstake",
          "type": "u64"
        },
        {
          "name": "coordinatorMinActiveStake",
          "type": "u64"
        },
        {
          "name": "coordinatorMaxEffectiveStake",
          "type": "u64"
        },
        {
          "name": "coordinatorFundPct",
          "type": "u64"
        },
        {
          "name": "stakerFundPct",
          "type": "u64"
        }
      ]
    },
    {
      "name": "lockSeason",
      "discriminator": [
        55,
        157,
        55,
        131,
        130,
        140,
        215,
        79
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinatorPoolData",
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "seasons",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  97,
                  115,
                  111,
                  110,
                  115
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "seasonIndex",
          "type": "u64"
        },
        {
          "name": "coordinators",
          "type": {
            "vec": "u64"
          }
        }
      ]
    },
    {
      "name": "mapAddressToNextIndex",
      "discriminator": [
        38,
        233,
        207,
        53,
        9,
        221,
        40,
        205
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch"
        },
        {
          "name": "payoutClaimRecord"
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
                "path": "payer"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinatorPoolData",
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "addressIndexMap",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "addressIndexMapItem",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  100,
                  100,
                  114,
                  101,
                  115,
                  115,
                  95,
                  105,
                  110,
                  100,
                  101,
                  120,
                  95,
                  109,
                  97,
                  112,
                  95,
                  105,
                  116,
                  101,
                  109
                ]
              },
              {
                "kind": "arg",
                "path": "address"
              }
            ]
          }
        },
        {
          "name": "epochClaimRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  112,
                  111,
                  99,
                  104,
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
                "path": "payer"
              },
              {
                "kind": "arg",
                "path": "address"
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
          "name": "address",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "mergeDelegationPositions",
      "discriminator": [
        111,
        59,
        199,
        177,
        50,
        231,
        133,
        228
      ],
      "accounts": [
        {
          "name": "owner",
          "docs": [
            "CHECK : This instruction is permissionless, this account will be checked against",
            "stake_account in the CPI"
          ],
          "writable": true
        },
        {
          "name": "coordinatorPoolData",
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinator",
          "docs": [
            "CHECK : The coordinator will be checked against data in the pool_data"
          ]
        },
        {
          "name": "delegationRecord",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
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
                "path": "coordinator"
              },
              {
                "kind": "account",
                "path": "stakeAccount"
              }
            ]
          }
        },
        {
          "name": "configAccount",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakeAccountPositions",
          "docs": [
            "CHECK : This AccountInfo is safe because it will checked in staking program"
          ],
          "writable": true
        },
        {
          "name": "stakeAccount",
          "docs": [
            "CHECK : This AccountInfo is safe because it will checked in staking program"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  97,
                  99,
                  99,
                  111,
                  117,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakingProgram",
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
        }
      ],
      "args": []
    },
    {
      "name": "proposeRewardProgramAuthority",
      "discriminator": [
        123,
        190,
        163,
        65,
        101,
        14,
        152,
        167
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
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
          "name": "proposedAuthority",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "registerProvider",
      "discriminator": [
        254,
        209,
        54,
        184,
        46,
        197,
        109,
        78
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch"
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
                "path": "payer"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "epochClaimRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  101,
                  112,
                  111,
                  99,
                  104,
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
                  100,
                  95,
                  112,
                  114,
                  111,
                  118,
                  105,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "payer"
              },
              {
                "kind": "arg",
                "path": "address"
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
          "name": "address",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "setCoordinatorEmissionConfig",
      "discriminator": [
        152,
        130,
        37,
        221,
        80,
        81,
        176,
        208
      ],
      "accounts": [
        {
          "name": "signer",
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
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "seasons",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  101,
                  97,
                  115,
                  111,
                  110,
                  115
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "coordinatorPct",
          "type": "u64"
        },
        {
          "name": "stakerPct",
          "type": "u64"
        },
        {
          "name": "crunchFundPct",
          "type": "u64"
        }
      ]
    },
    {
      "name": "setCrunchFundConfig",
      "discriminator": [
        195,
        48,
        112,
        221,
        126,
        142,
        193,
        174
      ],
      "accounts": [
        {
          "name": "signer",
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
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "crunch"
        },
        {
          "name": "poolData",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "cruncherPct",
          "type": "u64"
        },
        {
          "name": "dataproviderPct",
          "type": "u64"
        },
        {
          "name": "computeProviderPct",
          "type": "u64"
        }
      ]
    },
    {
      "name": "slash",
      "discriminator": [
        204,
        141,
        18,
        161,
        8,
        177,
        92,
        142
      ],
      "accounts": [
        {
          "name": "executor",
          "writable": true,
          "signer": true
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "coordinator",
          "relations": [
            "slashEvent"
          ]
        },
        {
          "name": "slashEvent",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  108,
                  97,
                  115,
                  104,
                  45,
                  101,
                  118,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "coordinator"
              },
              {
                "kind": "arg",
                "path": "index"
              }
            ]
          }
        },
        {
          "name": "delegationRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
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
                "path": "coordinator"
              },
              {
                "kind": "account",
                "path": "stakeAccount"
              }
            ]
          }
        },
        {
          "name": "stakingConfig",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakeAccount",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  97,
                  99,
                  99,
                  111,
                  117,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "stakeAccountOwner"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakePositions",
          "writable": true
        },
        {
          "name": "stakeAccountOwner",
          "docs": [
            "Owner of the stake account being slashed"
          ]
        },
        {
          "name": "depositAuthority",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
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
                "path": "stakeAccount"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "depositCustody",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "stakeAccountOwner"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "slashCustody",
          "writable": true
        },
        {
          "name": "stakingProgram",
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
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
          "name": "index",
          "type": "u64"
        }
      ]
    },
    {
      "name": "stakeOnModel",
      "discriminator": [
        97,
        158,
        158,
        133,
        134,
        170,
        21,
        152
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch"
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
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "model"
        },
        {
          "name": "crunchModelPool",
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
                  95,
                  112,
                  111,
                  111,
                  108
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
          "name": "crunchModelShard",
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
                  95,
                  112,
                  111,
                  111,
                  108,
                  95,
                  115,
                  104,
                  97,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunchModelPool"
              },
              {
                "kind": "arg",
                "path": "modelShardIndex"
              }
            ]
          }
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "configAccount",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "modelRewardsClaimRecord",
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
          "name": "stakePositions",
          "docs": [
            "CHECK : This AccountInfo is safe because it will checked in staking program"
          ],
          "writable": true
        },
        {
          "name": "stakeAccount",
          "docs": [
            "CHECK : This AccountInfo is safe because it's a checked PDA"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  97,
                  99,
                  99,
                  111,
                  117,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakeAccountCustody",
          "docs": [
            "CHECK : This AccountInfo is safe because it will checked in staking program"
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakingProgram",
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "modelShardIndex",
          "type": "u8"
        },
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "undelegate",
      "discriminator": [
        131,
        148,
        180,
        198,
        91,
        104,
        42,
        238
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "coordinatorPoolData",
          "writable": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "coordinator"
        },
        {
          "name": "configAccount",
          "docs": [
            "CHECK : This AccountInfo is safe because it's a checked PDA"
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakePositions",
          "docs": [
            "CHECK : This AccountInfo is safe because it will checked in staking program"
          ],
          "writable": true
        },
        {
          "name": "stakeAccount",
          "docs": [
            "CHECK : This AccountInfo is safe because it's a checked PDA"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  97,
                  99,
                  99,
                  111,
                  117,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakeAccountCustody",
          "docs": [
            "CHECK : This AccountInfo is safe because it's a checked PDA"
          ],
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  112,
                  111,
                  115,
                  105,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakingProgram",
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "positionIndex",
          "type": "u8"
        },
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "unstakeOnModel",
      "discriminator": [
        51,
        52,
        167,
        16,
        255,
        152,
        32,
        241
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "crunch"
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
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "model"
        },
        {
          "name": "crunchModelPool",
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
                  95,
                  112,
                  111,
                  111,
                  108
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
          "name": "crunchModelShard",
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
                  95,
                  112,
                  111,
                  111,
                  108,
                  95,
                  115,
                  104,
                  97,
                  114,
                  100
                ]
              },
              {
                "kind": "account",
                "path": "crunchModelPool"
              },
              {
                "kind": "arg",
                "path": "modelShardIndex"
              }
            ]
          }
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "configAccount",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  52
                ]
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakePositions",
          "docs": [
            "CHECK : This AccountInfo is safe because it will checked in staking program"
          ],
          "writable": true
        },
        {
          "name": "stakeAccount",
          "docs": [
            "CHECK : This AccountInfo is safe because it's a checked PDA"
          ],
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  97,
                  107,
                  105,
                  110,
                  103,
                  95,
                  97,
                  99,
                  99,
                  111,
                  117,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "signer"
              }
            ],
            "program": {
              "kind": "account",
              "path": "stakingProgram"
            }
          }
        },
        {
          "name": "stakingProgram",
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "positionIndex",
          "type": "u8"
        },
        {
          "name": "modelShardIndex",
          "type": "u8"
        },
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateBaseEmission",
      "discriminator": [
        128,
        40,
        209,
        171,
        109,
        204,
        26,
        41
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "slashCustody"
        },
        {
          "name": "crnchMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "baseEmission",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateCoordinatorFundPct",
      "discriminator": [
        74,
        123,
        49,
        234,
        20,
        24,
        147,
        103
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "slashCustody"
        },
        {
          "name": "crnchMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "coordinatorFundPct",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateCoordinatorMaxEffectiveStake",
      "discriminator": [
        50,
        94,
        214,
        223,
        176,
        71,
        141,
        109
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "slashCustody"
        },
        {
          "name": "crnchMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "coordinatorMaxEffectiveStake",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateCoordinatorMinActivationSelfstake",
      "discriminator": [
        209,
        60,
        112,
        115,
        97,
        121,
        50,
        39
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "slashCustody"
        },
        {
          "name": "crnchMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "coordinatorMinActivationSelfstake",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateCoordinatorMinActiveStake",
      "discriminator": [
        14,
        60,
        119,
        121,
        179,
        215,
        128,
        26
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "slashCustody"
        },
        {
          "name": "crnchMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "coordinatorMinActiveStake",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateModelPoolCFac",
      "discriminator": [
        106,
        70,
        184,
        133,
        186,
        29,
        86,
        56
      ],
      "accounts": [
        {
          "name": "payer",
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
                "path": "payer"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "crunch"
        },
        {
          "name": "crunchModelPool",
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
                  95,
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "cFac",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateModelPoolMmFac",
      "discriminator": [
        179,
        144,
        47,
        66,
        130,
        204,
        190,
        200
      ],
      "accounts": [
        {
          "name": "payer",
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
                "path": "payer"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "crunch"
        },
        {
          "name": "crunchModelPool",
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
                  95,
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "mmFac",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateModelPoolStakingThreshold",
      "discriminator": [
        253,
        199,
        128,
        37,
        29,
        94,
        38,
        182
      ],
      "accounts": [
        {
          "name": "payer",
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
                "path": "payer"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                169,
                168,
                64,
                17,
                32,
                236,
                229,
                232,
                159,
                68,
                110,
                254,
                208,
                135,
                241,
                45,
                163,
                104,
                128,
                72,
                85,
                242,
                41,
                236,
                200,
                5,
                13,
                7,
                71,
                177,
                7,
                197
              ]
            }
          }
        },
        {
          "name": "crunch"
        },
        {
          "name": "crunchModelPool",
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
                  95,
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "account",
                "path": "crunch"
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "stakingThreshold",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateSlashCustody",
      "discriminator": [
        107,
        161,
        6,
        85,
        217,
        97,
        14,
        91
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "slashCustody"
        },
        {
          "name": "crnchMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "updateStakerFundPct",
      "discriminator": [
        238,
        197,
        201,
        176,
        139,
        76,
        213,
        15
      ],
      "accounts": [
        {
          "name": "rewardProgramAuthority",
          "signer": true,
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        },
        {
          "name": "slashCustody"
        },
        {
          "name": "crnchMint"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "stakerFundPct",
          "type": "u64"
        }
      ]
    },
    {
      "name": "validateMinStake",
      "discriminator": [
        31,
        146,
        240,
        94,
        13,
        234,
        114,
        8
      ],
      "accounts": [
        {
          "name": "coordinatorPoolData",
          "relations": [
            "poolConfig"
          ]
        },
        {
          "name": "poolConfig",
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
                  112,
                  111,
                  111,
                  108,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103,
                  95,
                  118,
                  51
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "coordinator",
          "type": "pubkey"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "addressIndexMapItem",
      "discriminator": [
        93,
        155,
        98,
        53,
        196,
        95,
        209,
        24
      ]
    },
    {
      "name": "addressIndexMapper",
      "discriminator": [
        103,
        59,
        10,
        167,
        154,
        88,
        202,
        162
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
      "name": "coordinatorPoolConfig",
      "discriminator": [
        124,
        199,
        111,
        60,
        32,
        22,
        155,
        244
      ]
    },
    {
      "name": "coordinatorPoolData",
      "discriminator": [
        25,
        156,
        116,
        240,
        144,
        159,
        241,
        182
      ]
    },
    {
      "name": "crunchModelPool",
      "discriminator": [
        101,
        230,
        62,
        125,
        47,
        85,
        234,
        30
      ]
    },
    {
      "name": "crunchModelRewards",
      "discriminator": [
        224,
        69,
        38,
        108,
        17,
        165,
        223,
        76
      ]
    },
    {
      "name": "crunchModelRewardsClaimRecord",
      "discriminator": [
        97,
        114,
        234,
        205,
        179,
        107,
        207,
        219
      ]
    },
    {
      "name": "crunchModelShard",
      "discriminator": [
        187,
        118,
        75,
        72,
        85,
        220,
        173,
        96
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
      "name": "delegationRecord",
      "discriminator": [
        203,
        185,
        161,
        226,
        129,
        251,
        132,
        155
      ]
    },
    {
      "name": "emissionCheckpointsBuffer",
      "discriminator": [
        149,
        151,
        61,
        127,
        86,
        42,
        143,
        176
      ]
    },
    {
      "name": "epochClaimRecord",
      "discriminator": [
        204,
        109,
        103,
        202,
        173,
        184,
        170,
        16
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
      "name": "positionData",
      "discriminator": [
        85,
        195,
        241,
        79,
        124,
        192,
        79,
        11
      ]
    },
    {
      "name": "seasons",
      "discriminator": [
        146,
        66,
        244,
        105,
        235,
        8,
        9,
        156
      ]
    },
    {
      "name": "slashEvent",
      "discriminator": [
        60,
        32,
        32,
        44,
        93,
        234,
        234,
        89
      ]
    },
    {
      "name": "stakingAccount",
      "discriminator": [
        52,
        178,
        251,
        157,
        180,
        186,
        98,
        234
      ]
    },
    {
      "name": "stakingConfig",
      "discriminator": [
        45,
        134,
        252,
        82,
        37,
        57,
        84,
        25
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "coordinatorNotFound"
    },
    {
      "code": 6001,
      "name": "coordinatorOrRewardAuthorityNeedsToSign"
    },
    {
      "code": 6002,
      "name": "stakeAccountOwnerNeedsToSign"
    },
    {
      "code": 6003,
      "name": "outdatedCoordinatorAccounting"
    },
    {
      "code": 6004,
      "name": "tooManyCoordinator"
    },
    {
      "code": 6005,
      "name": "unexpectedPositionState"
    },
    {
      "code": 6006,
      "name": "poolDataAlreadyUpToDate"
    },
    {
      "code": 6007,
      "name": "outdatedCoordinatorCaps"
    },
    {
      "code": 6008,
      "name": "outdatedDelegatorAccounting"
    },
    {
      "code": 6009,
      "name": "currentStakeAccountShouldBeUndelegated"
    },
    {
      "code": 6010,
      "name": "newStakeAccountShouldBeUndelegated"
    },
    {
      "code": 6011,
      "name": "coordinatorStakeAccountMismatch"
    },
    {
      "code": 6012,
      "name": "thisCodeShouldBeUnreachable"
    },
    {
      "code": 6013,
      "name": "insufficientRewards"
    },
    {
      "code": 6014,
      "name": "invalidStartEpoch",
      "msg": "Start epoch of the reward program is before the current epoch"
    },
    {
      "code": 6015,
      "name": "unverifiedCoordinatorCaps"
    },
    {
      "code": 6016,
      "name": "invalidSlashEventIndex",
      "msg": "Slash event indexes must be sequential and start at 0"
    },
    {
      "code": 6017,
      "name": "invalidRewardProgramAuthority"
    },
    {
      "code": 6018,
      "name": "invalidPoolDataAccount"
    },
    {
      "code": 6019,
      "name": "wrongSlashEventOrder",
      "msg": "Slashes must be executed in order of slash event index"
    },
    {
      "code": 6020,
      "name": "coordinatorCustodyAccountRequired",
      "msg": "Coordinator custody account required"
    },
    {
      "code": 6021,
      "name": "invalidDelegationFee",
      "msg": "Delegation fee must not be greater than 100%"
    },
    {
      "code": 6022,
      "name": "invalidCoordinator"
    },
    {
      "code": 6023,
      "name": "invalidCrunch",
      "msg": "Invalid crunch: crunch pubkey cannot be default"
    },
    {
      "code": 6024,
      "name": "tooMuchExposureToCoordinatorPool",
      "msg": "Too much exposure to coordinator pool"
    },
    {
      "code": 6025,
      "name": "invalidSlashCustodyAccount"
    },
    {
      "code": 6026,
      "name": "stakingAdminAuthorityRequired",
      "msg": "Only staking admin authority can perform this action"
    },
    {
      "code": 6027,
      "name": "coordinatorAlreadyExists"
    },
    {
      "code": 6028,
      "name": "invalidEpochRange",
      "msg": "Invalid epoch range: end epoch must be greater than start epoch"
    },
    {
      "code": 6029,
      "name": "tooManySeasons",
      "msg": "Maximum number of seasons (12) reached"
    },
    {
      "code": 6030,
      "name": "seasonOverlap",
      "msg": "Season overlaps with an existing season"
    },
    {
      "code": 6031,
      "name": "invalidSeasonIndex",
      "msg": "Invalid season index"
    },
    {
      "code": 6032,
      "name": "seasonAlreadyLocked",
      "msg": "Season is already locked with coordinators"
    },
    {
      "code": 6033,
      "name": "noCoordinatorsToLock",
      "msg": "No coordinators available to lock for the season"
    },
    {
      "code": 6034,
      "name": "tooManyCoordinatorsForSeason",
      "msg": "Too many coordinators for season (max 20)"
    },
    {
      "code": 6035,
      "name": "maxCrunchSlotsReached",
      "msg": "Maximum crunch slots reached per coordinator (max 5)"
    },
    {
      "code": 6036,
      "name": "noActiveSeason",
      "msg": "No active season"
    },
    {
      "code": 6037,
      "name": "noProposedRewardAuthority",
      "msg": "No proposed reward program authority has been set"
    },
    {
      "code": 6038,
      "name": "onlyProposedRewardAuthorityCanAccept",
      "msg": "Only the proposed reward program authority can accept"
    },
    {
      "code": 6039,
      "name": "genericOverflow",
      "msg": "An arithmetic operation unexpectedly overflowed"
    },
    {
      "code": 6040,
      "name": "invalidStakePositionsAccount",
      "msg": "Stake positions account does not match the staking account owner"
    },
    {
      "code": 6041,
      "name": "invalidSlashCustody",
      "msg": "Invalid slash custody token account"
    },
    {
      "code": 6042,
      "name": "invalidSlashRatio",
      "msg": "Slash ratio must be between 0 and 1,000,000 (0-100%)"
    },
    {
      "code": 6043,
      "name": "invalidMint",
      "msg": "Invalid CRNCH mint"
    },
    {
      "code": 6044,
      "name": "invalidCrnchTokenAccountOwner",
      "msg": "Invalid token account owner"
    },
    {
      "code": 6045,
      "name": "slashEventExpired",
      "msg": "Slash event has expired (epoch window passed)"
    },
    {
      "code": 6046,
      "name": "coordinatorMinActivationAmountViolation",
      "msg": "Coordinator's active stake is below the minimum required amount"
    },
    {
      "code": 6047,
      "name": "insufficientSelfStakeForCoordinator",
      "msg": "Insufficient self-stake for coordinator activation"
    },
    {
      "code": 6048,
      "name": "genericUnderflow",
      "msg": "An arithmetic operation unexpectedly underflowed"
    },
    {
      "code": 6049,
      "name": "baseEmissionTooHigh",
      "msg": "Base emission value is too high"
    },
    {
      "code": 6050,
      "name": "crunchEmissionAmountExceedsMax",
      "msg": "Crunch emission amount exceeds maximum allowed"
    },
    {
      "code": 6051,
      "name": "invalidEmissionConfig",
      "msg": "Invalid emission config: percentages must sum to 100%"
    },
    {
      "code": 6052,
      "name": "invalidEmissionPercentage",
      "msg": "Invalid crunch fund percentage: cruncher, data provider, and compute provider percentages must sum to 100%"
    },
    {
      "code": 6053,
      "name": "seasonIsLocked",
      "msg": "Season is locked"
    },
    {
      "code": 6054,
      "name": "missingCrunchFundConfig",
      "msg": "Crunch needs fund config"
    },
    {
      "code": 6055,
      "name": "invalidCoordinatorInSlashEvent",
      "msg": "Invalid coordinator in slash event"
    },
    {
      "code": 6056,
      "name": "tooManyCrunchers",
      "msg": "Too many crunchers for checkpoint"
    },
    {
      "code": 6057,
      "name": "tooManyComputeProviders",
      "msg": "Too many compute providers for checkpoint"
    },
    {
      "code": 6058,
      "name": "tooManyDataProviders",
      "msg": "Too many data providers for checkpoint"
    },
    {
      "code": 6059,
      "name": "rewardProgramAuthorityRequired",
      "msg": "Only reward program authority can perform this action"
    },
    {
      "code": 6060,
      "name": "invalidEmissionCheckpointsAccount",
      "msg": "Invalid emission checkpoints account"
    },
    {
      "code": 6061,
      "name": "invalidCrunchState",
      "msg": "Crunch must be in Started state"
    },
    {
      "code": 6062,
      "name": "mismatchedCruncherArrayLengths",
      "msg": "Cruncher pubkeys and rewards arrays must have the same length"
    },
    {
      "code": 6063,
      "name": "mismatchedComputeProviderArrayLengths",
      "msg": "Compute provider pubkeys and rewards arrays must have the same length"
    },
    {
      "code": 6064,
      "name": "mismatchedDataProviderArrayLengths",
      "msg": "Data provider pubkeys and rewards arrays must have the same length"
    },
    {
      "code": 6065,
      "name": "invalidCoordinatorForCrunch",
      "msg": "The coordinator does not own this crunch"
    },
    {
      "code": 6066,
      "name": "checkpointBufferNeedsAdvancing",
      "msg": "Advance epoch before adding more emission checkpoints"
    },
    {
      "code": 6067,
      "name": "onlyApprovedCoordinatorsAllowed",
      "msg": "Only Approved Coordinators are allowed"
    },
    {
      "code": 6068,
      "name": "onlyValidCrunchersAllowed",
      "msg": "Only valid crunchers are allowed"
    },
    {
      "code": 6069,
      "name": "invalidAddressIndexMap",
      "msg": "Invalid address index map"
    },
    {
      "code": 6070,
      "name": "invalidAccountOwner",
      "msg": "Invalid owner of account"
    },
    {
      "code": 6071,
      "name": "invalidAddressIndexOverflow",
      "msg": "Ran out of address index space"
    },
    {
      "code": 6072,
      "name": "invalidCruncherIndex",
      "msg": "Invalid cruncher index"
    },
    {
      "code": 6073,
      "name": "unmappedCruncherIndex",
      "msg": "Unmapped cruncher index"
    },
    {
      "code": 6074,
      "name": "invalidDataProviderIndex",
      "msg": "Invalid data provider index"
    },
    {
      "code": 6075,
      "name": "unmappedDataProviderIndex",
      "msg": "Unmapped data provider index"
    },
    {
      "code": 6076,
      "name": "invalidComputeProviderIndex",
      "msg": "Invalid compute provider index"
    },
    {
      "code": 6077,
      "name": "unmappedComputeProviderIndex",
      "msg": "Unmapped compute provider index"
    },
    {
      "code": 6078,
      "name": "invalidClaimRecord",
      "msg": "Invalid checkpoint claim record"
    },
    {
      "code": 6079,
      "name": "invalidClaimRecordOwner",
      "msg": "Invalid checkpoint claim record owner"
    },
    {
      "code": 6080,
      "name": "cruncherNotRegisteredForCrunch",
      "msg": "Cruncher not registered for this crunch"
    },
    {
      "code": 6081,
      "name": "dataProviderNotRegisteredForCrunch",
      "msg": "Data provider not registered for this crunch"
    },
    {
      "code": 6082,
      "name": "computeProviderNotRegisteredForCrunch",
      "msg": "Compute provider not registered for this crunch"
    },
    {
      "code": 6083,
      "name": "epochClaimNeedsAdvance",
      "msg": "Cannot claim future epoch"
    },
    {
      "code": 6084,
      "name": "missingCruncherClaimRecord",
      "msg": "Cruncher claim record is missing"
    },
    {
      "code": 6085,
      "name": "coordinatorNotActive",
      "msg": "Coordinator must be active"
    },
    {
      "code": 6086,
      "name": "delegationUnderflow"
    },
    {
      "code": 6087,
      "name": "delegationOverflow"
    },
    {
      "code": 6088,
      "name": "modelNotFound",
      "msg": "Model not found in shard"
    },
    {
      "code": 6089,
      "name": "modelNotFoundInCrunch",
      "msg": "Model not found in crunch"
    },
    {
      "code": 6090,
      "name": "wrongShardAddress",
      "msg": "Wrong Shard address"
    },
    {
      "code": 6091,
      "name": "shardFull",
      "msg": "Shard is full"
    },
    {
      "code": 6092,
      "name": "wrongShardIndex",
      "msg": "Wrong shard index"
    },
    {
      "code": 6093,
      "name": "outdatedCrunchModelAccounting",
      "msg": "Outdated crunch model accounting, needs advance"
    },
    {
      "code": 6094,
      "name": "invalidCrunchModels",
      "msg": "Crunch does not own the models"
    },
    {
      "code": 6095,
      "name": "notModelOwner",
      "msg": "Non model owner cannot stake on model"
    },
    {
      "code": 6096,
      "name": "shardAccountNotProvided",
      "msg": "Shard account not provided in remaining accounts"
    },
    {
      "code": 6097,
      "name": "failedToDeserializeShard",
      "msg": "Failed to deserialize shard account"
    },
    {
      "code": 6098,
      "name": "failedToSerializeShard",
      "msg": "Failed to serialize shard account"
    },
    {
      "code": 6099,
      "name": "modelNotFoundInShard",
      "msg": "Model not found in shard"
    },
    {
      "code": 6100,
      "name": "invalidStakeAccountOwner",
      "msg": "Stake account owner does not match the cruncher wallet"
    },
    {
      "code": 6101,
      "name": "invalidCrunchRewards",
      "msg": "invalid crunch rewards combination"
    },
    {
      "code": 6102,
      "name": "tooManyModels",
      "msg": "Too many models in advance request"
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
      "name": "addressIndexMapItem",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "index",
            "type": "u32"
          },
          {
            "name": "address",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "addressIndexMapper",
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "nextIndex",
            "type": "u32"
          },
          {
            "name": "index",
            "type": {
              "array": [
                "u32",
                10000
              ]
            }
          },
          {
            "name": "address",
            "type": {
              "array": [
                "pubkey",
                10000
              ]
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
      "name": "coordinatorEmissionConfig",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "coordinatorPct",
            "type": "u64"
          },
          {
            "name": "stakerPct",
            "type": "u64"
          },
          {
            "name": "crunchFundPct",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "coordinatorEventData",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "selfRewardRatio",
            "type": "u64"
          },
          {
            "name": "otherRewardRatio",
            "type": "u64"
          },
          {
            "name": "crunchRewards",
            "type": {
              "defined": {
                "name": "crunchRewards"
              }
            }
          }
        ]
      }
    },
    {
      "name": "coordinatorPoolConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "coordinatorPoolData",
            "type": "pubkey"
          },
          {
            "name": "emissionCheckpointsBuffer",
            "type": "pubkey"
          },
          {
            "name": "addressIndexMap",
            "type": "pubkey"
          },
          {
            "name": "rewardProgramAuthority",
            "type": "pubkey"
          },
          {
            "name": "proposedRewardProgramAuthority",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "crnchMint",
            "type": "pubkey"
          },
          {
            "name": "baseEmission",
            "type": "u64"
          },
          {
            "name": "slashCustody",
            "type": "pubkey"
          },
          {
            "name": "coordinatorMinActivationSelfstake",
            "type": "u64"
          },
          {
            "name": "coordinatorMinActiveStake",
            "type": "u64"
          },
          {
            "name": "coordinatorMaxEffectiveStake",
            "type": "u64"
          },
          {
            "name": "coordinatorFundPct",
            "type": "u64"
          },
          {
            "name": "stakerFundPct",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "coordinatorPoolData",
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "lastUpdatedEpoch",
            "type": "u64"
          },
          {
            "name": "claimableRewards",
            "type": "u64"
          },
          {
            "name": "coordinators",
            "type": {
              "array": [
                "pubkey",
                30
              ]
            }
          },
          {
            "name": "delState",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "delegationState"
                  }
                },
                30
              ]
            }
          },
          {
            "name": "selfDelState",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "delegationState"
                  }
                },
                30
              ]
            }
          },
          {
            "name": "coordinatorEmissionsConfig",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "coordinatorEmissionConfig"
                  }
                },
                30
              ]
            }
          },
          {
            "name": "coordinatorCrunchFundConfig",
            "type": {
              "array": [
                {
                  "array": [
                    {
                      "defined": {
                        "name": "crunchFundConfig"
                      }
                    },
                    5
                  ]
                },
                30
              ]
            }
          },
          {
            "name": "fundBudget",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "fundBudget"
                  }
                },
                30
              ]
            }
          },
          {
            "name": "events",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "event"
                  }
                },
                52
              ]
            }
          },
          {
            "name": "numEvents",
            "type": "u64"
          },
          {
            "name": "numSlashEvents",
            "type": {
              "array": [
                "u64",
                30
              ]
            }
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
      "name": "crunchFundConfig",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "cruncherPct",
            "type": "u64"
          },
          {
            "name": "dataproviderPct",
            "type": "u64"
          },
          {
            "name": "computeProviderPct",
            "type": "u64"
          },
          {
            "name": "crunch",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "crunchModelDelegationState",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "model",
            "type": "pubkey"
          },
          {
            "name": "cruncherIndex",
            "type": "u16"
          },
          {
            "name": "totalStake",
            "type": "u64"
          },
          {
            "name": "deltaStake",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "crunchModelPool",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "lastUpdatedEpoch",
            "type": "u64"
          },
          {
            "name": "crunch",
            "type": "pubkey"
          },
          {
            "name": "stakingThreshold",
            "type": "u64"
          },
          {
            "name": "cFac",
            "type": "u64"
          },
          {
            "name": "mmFac",
            "type": "u64"
          },
          {
            "name": "numModels",
            "type": "u16"
          },
          {
            "name": "totalStake",
            "type": "u64"
          },
          {
            "name": "deltaStake",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "crunchModelReward",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "claimed",
            "type": "bool"
          },
          {
            "name": "model",
            "type": "pubkey"
          },
          {
            "name": "rewardFraction",
            "type": "i64"
          },
          {
            "name": "cruncherIndex",
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "crunchModelRewards",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "epoch",
            "type": "u64"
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
            "name": "rewards",
            "type": {
              "vec": {
                "defined": {
                  "name": "crunchModelReward"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "crunchModelRewardsClaimRecord",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "cruncherWallet",
            "type": "pubkey"
          },
          {
            "name": "lastEpoch",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "crunchModelShard",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "pool",
            "type": "pubkey"
          },
          {
            "name": "shardIndex",
            "type": "u8"
          },
          {
            "name": "models",
            "type": {
              "vec": {
                "defined": {
                  "name": "crunchModelDelegationState"
                }
              }
            }
          },
          {
            "name": "bump",
            "type": "u8"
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
      "name": "crunchRewards",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunchers",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "cruncherRewardClaim"
                  }
                },
                20
              ]
            }
          },
          {
            "name": "dataProviders",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "providerRewardClaim"
                  }
                },
                2
              ]
            }
          },
          {
            "name": "computeProviders",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "providerRewardClaim"
                  }
                },
                2
              ]
            }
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
      "name": "cruncherModelAdvanceRequest",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "model",
            "type": "pubkey"
          },
          {
            "name": "modelShardIndex",
            "type": "u8"
          },
          {
            "name": "corr",
            "type": "i64"
          },
          {
            "name": "mmc",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "cruncherReward",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "rewardPct",
            "type": "u64"
          },
          {
            "name": "cruncherIndex",
            "type": "u32"
          },
          {
            "name": "padding",
            "type": {
              "array": [
                "u8",
                4
              ]
            }
          }
        ]
      }
    },
    {
      "name": "cruncherRewardClaim",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "cruncher",
            "type": "u32"
          },
          {
            "name": "claimed",
            "type": "u8"
          },
          {
            "name": "padding2",
            "type": {
              "array": [
                "u8",
                3
              ]
            }
          }
        ]
      }
    },
    {
      "name": "cruncherRewardRequest",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "cruncherIndex",
            "type": "u32"
          },
          {
            "name": "rewardPct",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "delegationRecord",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "lastEpoch",
            "type": "u64"
          },
          {
            "name": "nextSlashEventIndex",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "delegationState",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "totalDelegation",
            "type": "u64"
          },
          {
            "name": "deltaDelegation",
            "type": "i64"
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
      "name": "emissionCheckpoint",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunch",
            "type": "pubkey"
          },
          {
            "name": "epoch",
            "type": "u64"
          },
          {
            "name": "crunchers",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "cruncherReward"
                  }
                },
                20
              ]
            }
          },
          {
            "name": "computeProviders",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "providerReward"
                  }
                },
                2
              ]
            }
          },
          {
            "name": "dataProviders",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "providerReward"
                  }
                },
                2
              ]
            }
          }
        ]
      }
    },
    {
      "name": "emissionCheckpointEvent",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "checkpointCounts",
            "type": {
              "array": [
                "u64",
                30
              ]
            }
          },
          {
            "name": "checkpoints",
            "type": {
              "array": [
                {
                  "array": [
                    {
                      "defined": {
                        "name": "emissionCheckpoint"
                      }
                    },
                    12
                  ]
                },
                30
              ]
            }
          }
        ]
      }
    },
    {
      "name": "emissionCheckpointsBuffer",
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "lastProcessedEpoch",
            "type": "u64"
          },
          {
            "name": "checkpointEvents",
            "type": {
              "defined": {
                "name": "emissionCheckpointEvent"
              }
            }
          }
        ]
      }
    },
    {
      "name": "epochClaimRecord",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "claimer",
            "type": "pubkey"
          },
          {
            "name": "lastEpoch",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "event",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "epoch",
            "type": "u64"
          },
          {
            "name": "totalEmission",
            "type": "u64"
          },
          {
            "name": "extraSpace",
            "type": {
              "array": [
                "u64",
                7
              ]
            }
          },
          {
            "name": "eventData",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "coordinatorEventData"
                  }
                },
                30
              ]
            }
          }
        ]
      }
    },
    {
      "name": "fundBudget",
      "docs": [
        "Fund budget tracking with expiring emissions (52-week rolling window)"
      ],
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunchBalance",
            "docs": [
              "Current balance available for crunch rewards"
            ],
            "type": "u64"
          },
          {
            "name": "coordinatorBalance",
            "docs": [
              "Current balance available for coordinator rewards"
            ],
            "type": "u64"
          },
          {
            "name": "delegatorBalance",
            "docs": [
              "Current balance available for delegator rewards"
            ],
            "type": "u64"
          },
          {
            "name": "numEvents",
            "docs": [
              "Total number of events ever created (monotonically increasing)"
            ],
            "type": "u64"
          },
          {
            "name": "events",
            "docs": [
              "Circular buffer of emission events (52 weeks of data)"
            ],
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "fundBudgetEvent"
                  }
                },
                52
              ]
            }
          }
        ]
      }
    },
    {
      "name": "fundBudgetEvent",
      "docs": [
        "Represents emissions for a single epoch that will expire after 52 weeks if unused"
      ],
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "epoch",
            "docs": [
              "Epoch number when these emissions were added"
            ],
            "type": "u64"
          },
          {
            "name": "crunchEmission",
            "docs": [
              "Emission allocated to crunches this epoch"
            ],
            "type": "u64"
          },
          {
            "name": "coordinatorEmission",
            "docs": [
              "Emission allocated to coordinators this epoch"
            ],
            "type": "u64"
          },
          {
            "name": "delegatorEmission",
            "docs": [
              "Emission allocated to delegators this epoch"
            ],
            "type": "u64"
          },
          {
            "name": "crunchSpent",
            "docs": [
              "Amount spent from crunch emissions"
            ],
            "type": "u64"
          },
          {
            "name": "coordinatorSpent",
            "docs": [
              "Amount spent from coordinator emissions"
            ],
            "type": "u64"
          },
          {
            "name": "delegatorSpent",
            "docs": [
              "Amount spent from delegator emissions"
            ],
            "type": "u64"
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
      "name": "positionData",
      "docs": [
        "The header of DynamicPositionArray"
      ],
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "providerReward",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "rewardPct",
            "type": "u64"
          },
          {
            "name": "provider",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "providerRewardClaim",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "wallet",
            "type": "pubkey"
          },
          {
            "name": "claimed",
            "type": "u8"
          },
          {
            "name": "padding",
            "type": {
              "array": [
                "u8",
                7
              ]
            }
          }
        ]
      }
    },
    {
      "name": "providerRewardRequest",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "provider",
            "type": "pubkey"
          },
          {
            "name": "rewardPct",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "season",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "startEpoch",
            "type": "u64"
          },
          {
            "name": "endEpoch",
            "type": "u64"
          },
          {
            "name": "epochEmission",
            "type": "u64"
          },
          {
            "name": "coordinators",
            "type": {
              "vec": "u64"
            }
          }
        ]
      }
    },
    {
      "name": "seasons",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "seasons",
            "type": {
              "vec": {
                "defined": {
                  "name": "season"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "slashEvent",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "epoch",
            "type": "u64"
          },
          {
            "name": "slashRatio",
            "type": "u64"
          },
          {
            "name": "delegateSlashRatio",
            "type": "u64"
          },
          {
            "name": "slashCustody",
            "type": "pubkey"
          },
          {
            "name": "coordinator",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "stakingAccount",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authorityBump",
            "type": "u8"
          },
          {
            "name": "userKey",
            "type": "pubkey"
          },
          {
            "name": "coordinatorKey",
            "type": "pubkey"
          },
          {
            "name": "voterBump",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "nextIndex",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "stakingConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "crnchMint",
            "type": "pubkey"
          },
          {
            "name": "stakingAdminAuthority",
            "type": "pubkey"
          },
          {
            "name": "proposedStakingAdminAuthority",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "poolAuthority",
            "type": "pubkey"
          },
          {
            "name": "crnchGovernanceRealm",
            "type": "pubkey"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "coordinatorPoolConfig",
      "type": "string",
      "value": "\"coordinator_pool_config_v3\""
    },
    {
      "name": "crunchModelClaimRecordSeed",
      "type": "string",
      "value": "\"crunch_model_claim_record\""
    },
    {
      "name": "crunchModelPoolSeed",
      "type": "string",
      "value": "\"crunch_model_pool\""
    },
    {
      "name": "crunchModelPoolShardSeed",
      "type": "string",
      "value": "\"crunch_model_pool_shard\""
    },
    {
      "name": "delegationRecord",
      "type": "string",
      "value": "\"delegation_record\""
    },
    {
      "name": "depositSeed",
      "type": "string",
      "value": "\"deposit\""
    },
    {
      "name": "epochClaimRecord",
      "type": "string",
      "value": "\"epoch_claim_record\""
    },
    {
      "name": "epochClaimRecordProvider",
      "type": "string",
      "value": "\"epoch_claim_record_provider\""
    },
    {
      "name": "slashEventSeed",
      "type": "string",
      "value": "\"slash-event\""
    }
  ]
};
