/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/staking.json`.
 */
export type Staking = {
  "address": "H27C7y9p3rrotWJUULg6prrp8fCqxbFhNqdfeapHEvHc",
  "metadata": {
    "name": "staking",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "advanceStakingPoolRecord",
      "docs": [
        "Advance Staking Pool Record"
      ],
      "discriminator": [
        89,
        165,
        239,
        126,
        40,
        199,
        22,
        232
      ],
      "accounts": [
        {
          "name": "stakingPool",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "createStakeAccount",
      "docs": [
        "Creating a stake account"
      ],
      "discriminator": [
        105,
        24,
        131,
        19,
        201,
        250,
        157,
        73
      ],
      "accounts": [
        {
          "name": "payer",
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
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "crunchMint"
        },
        {
          "name": "depositAuthority",
          "docs": [
            "CHECK not used"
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
                "path": "stakingAccount"
              }
            ]
          }
        },
        {
          "name": "userDeposit",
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
                "path": "payer"
              }
            ]
          }
        },
        {
          "name": "stakingAccount",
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
                "path": "payer"
              }
            ]
          }
        },
        {
          "name": "rent",
          "address": "SysvarRent111111111111111111111111111111111"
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
      "args": []
    },
    {
      "name": "createStakingPool",
      "docs": [
        "Pool Creation"
      ],
      "discriminator": [
        104,
        58,
        70,
        37,
        225,
        212,
        145,
        93
      ],
      "accounts": [
        {
          "name": "stakingAccount"
        },
        {
          "name": "stakingPool",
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
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "arg",
                "path": "coordinator"
              }
            ]
          }
        },
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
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
              "name": "stakingConfig"
            }
          }
        }
      ]
    },
    {
      "name": "setCoordinatorStakeAccount",
      "discriminator": [
        249,
        39,
        43,
        237,
        53,
        62,
        246,
        142
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "stakingAccount"
        }
      ],
      "args": [
        {
          "name": "coordinatorPda",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "stake",
      "docs": [
        "Staking"
      ],
      "discriminator": [
        206,
        176,
        202,
        18,
        200,
        209,
        179,
        108
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "stakingAccount",
          "writable": true
        },
        {
          "name": "stakingPositions",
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
                  112,
                  111,
                  115,
                  105,
                  116,
                  105,
                  111,
                  110,
                  115
                ]
              },
              {
                "kind": "account",
                "path": "stakingAccount"
              }
            ]
          }
        },
        {
          "name": "stakingPool",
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
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "arg",
                "path": "coordinator"
              }
            ]
          }
        },
        {
          "name": "stakerTokenAccount",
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
          "name": "coordinator",
          "type": "pubkey"
        },
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "unstake",
      "discriminator": [
        90,
        95,
        107,
        42,
        205,
        124,
        50,
        225
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "stakingAccount",
          "writable": true
        },
        {
          "name": "stakingPositions",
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
                  112,
                  111,
                  115,
                  105,
                  116,
                  105,
                  111,
                  110,
                  115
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
          "name": "stakingPool",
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
                  112,
                  111,
                  111,
                  108
                ]
              },
              {
                "kind": "arg",
                "path": "coordinator"
              }
            ]
          }
        },
        {
          "name": "stakerTokenAccount",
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
          "name": "coordinator",
          "type": "pubkey"
        },
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "updateConfig",
      "discriminator": [
        29,
        158,
        252,
        191,
        10,
        83,
        219,
        99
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
              "name": "stakingConfig"
            }
          }
        }
      ]
    },
    {
      "name": "withdraw",
      "discriminator": [
        183,
        18,
        70,
        156,
        148,
        109,
        161,
        34
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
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
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "crunchMint"
        },
        {
          "name": "depositAuthority",
          "docs": [
            "CHECK not used"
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
                "path": "stakingAccount"
              }
            ]
          }
        },
        {
          "name": "userWallet",
          "writable": true
        },
        {
          "name": "userDeposit",
          "writable": true
        },
        {
          "name": "stakingAccount",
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
    },
    {
      "name": "stakingPool",
      "discriminator": [
        203,
        19,
        214,
        220,
        220,
        154,
        24,
        102
      ]
    },
    {
      "name": "stakingPositions",
      "discriminator": [
        131,
        122,
        43,
        21,
        211,
        48,
        120,
        64
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "insufficientCrnchTokens",
      "msg": "Insufficient CRNCH Tokens"
    },
    {
      "code": 6001,
      "name": "insufficientShares",
      "msg": "Insufficient Shares"
    },
    {
      "code": 6002,
      "name": "onlyAdminCanUpdateConfig",
      "msg": "Only Admin Can Update Config"
    },
    {
      "code": 6003,
      "name": "stakingPoolNotFound",
      "msg": "Staking Pool Not Found"
    },
    {
      "code": 6004,
      "name": "stakingPoolPositionNotFound",
      "msg": "Staking Pool Position Not Found"
    },
    {
      "code": 6005,
      "name": "genericOverflow",
      "msg": "An arithmetic operation unexpectedly overflowed"
    }
  ],
  "types": [
    {
      "name": "stakeTarget",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "coordinator"
          },
          {
            "name": "governance"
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
            "name": "crnchGovernanceRealm",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "stakingPool",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "coordinator",
            "type": "pubkey"
          },
          {
            "name": "coordinatorStakingAccount",
            "type": "pubkey"
          },
          {
            "name": "totalStaked",
            "type": "u64"
          },
          {
            "name": "totalSelfStaked",
            "type": "u64"
          },
          {
            "name": "totalShares",
            "type": "u64"
          },
          {
            "name": "totalSelfShares",
            "type": "u64"
          },
          {
            "name": "positions",
            "type": {
              "vec": {
                "defined": {
                  "name": "stakingPoolShares"
                }
              }
            }
          },
          {
            "name": "payoutEvents",
            "type": {
              "vec": {
                "defined": {
                  "name": "stakingPoolPayoutEvent"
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
      "name": "stakingPoolPayoutEvent",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "crunch",
            "type": "pubkey"
          },
          {
            "name": "checkpointIndex",
            "type": "u8"
          },
          {
            "name": "totalCrnchDistributed",
            "type": "u64"
          },
          {
            "name": "totalCrnchStaked",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "stakingPoolShares",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "stakingAccountKey",
            "type": "pubkey"
          },
          {
            "name": "shares",
            "type": "u64"
          },
          {
            "name": "crnchStaked",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "stakingPosition",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "stakingPoolKey",
            "type": "pubkey"
          },
          {
            "name": "crnchStaked",
            "type": "u64"
          },
          {
            "name": "sharesAquired",
            "type": "u64"
          },
          {
            "name": "target",
            "type": {
              "defined": {
                "name": "stakeTarget"
              }
            }
          }
        ]
      }
    },
    {
      "name": "stakingPositions",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "stakeAccountKey",
            "type": "pubkey"
          },
          {
            "name": "positions",
            "type": {
              "vec": {
                "defined": {
                  "name": "stakingPosition"
                }
              }
            }
          },
          {
            "name": "totalCrnchStaked",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ],
  "constants": [
    {
      "name": "depositAuthoritySeed",
      "type": "string",
      "value": "\"deposit_authority\""
    },
    {
      "name": "depositSeed",
      "type": "string",
      "value": "\"deposit\""
    },
    {
      "name": "maxVoterRecordSeed",
      "type": "string",
      "value": "\"max_voter_record\""
    },
    {
      "name": "sqrtBondingCurveScale",
      "type": "u64",
      "value": "5000000000000"
    },
    {
      "name": "stakingAccountSeed",
      "type": "string",
      "value": "\"staking_account\""
    },
    {
      "name": "stakingConfigSeed",
      "type": "string",
      "value": "\"staking_config\""
    },
    {
      "name": "stakingPoolSeed",
      "type": "string",
      "value": "\"staking_pool\""
    },
    {
      "name": "stakingPositionsSeed",
      "type": "string",
      "value": "\"staking_positions\""
    },
    {
      "name": "tolerance",
      "type": "u64",
      "value": "1000000"
    },
    {
      "name": "voterRecordSeed",
      "type": "string",
      "value": "\"voter_record\""
    }
  ]
};
