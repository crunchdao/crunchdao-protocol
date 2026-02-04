/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/staking.json`.
 */
export type Staking = {
  "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C",
  "metadata": {
    "name": "staking",
    "version": "1.0.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "acceptStakingAdminAuthority",
      "discriminator": [
        220,
        104,
        224,
        170,
        112,
        193,
        245,
        212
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
                  103,
                  95,
                  118,
                  52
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
      "name": "closePosition",
      "discriminator": [
        123,
        134,
        81,
        0,
        49,
        68,
        98,
        98
      ],
      "accounts": [
        {
          "name": "userKey",
          "writable": true,
          "signer": true,
          "relations": [
            "stakeAccount"
          ]
        },
        {
          "name": "stakePositions",
          "writable": true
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
                "path": "userKey"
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
            ]
          }
        },
        {
          "name": "targetAccount",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  114,
                  103,
                  101,
                  116
                ]
              },
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  105,
                  110,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "poolAuthority",
          "signer": true,
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "index",
          "type": "u8"
        },
        {
          "name": "targetWithParameters",
          "type": {
            "defined": {
              "name": "targetWithParameters"
            }
          }
        },
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "createPosition",
      "discriminator": [
        48,
        215,
        197,
        153,
        96,
        203,
        180,
        133
      ],
      "accounts": [
        {
          "name": "userKey",
          "writable": true,
          "signer": true,
          "relations": [
            "stakeAccount"
          ]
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
                "path": "userKey"
              }
            ]
          }
        },
        {
          "name": "stakePositions",
          "writable": true
        },
        {
          "name": "targetAccount",
          "writable": true,
          "optional": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  114,
                  103,
                  101,
                  116
                ]
              },
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  105,
                  110,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "stakeAccountCustody",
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
                "path": "userKey"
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
            ]
          }
        },
        {
          "name": "poolAuthority",
          "signer": true,
          "optional": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "targetWithParameters",
          "type": {
            "defined": {
              "name": "targetWithParameters"
            }
          }
        },
        {
          "name": "amount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "createStakeAccount",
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
                  103,
                  95,
                  118,
                  52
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
            "CHECK the authority of the deposit account"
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
          "name": "stakeAccountPositions",
          "writable": true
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
      "name": "createStakingGovernancePool",
      "discriminator": [
        115,
        141,
        37,
        214,
        180,
        112,
        48,
        155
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
                  103,
                  95,
                  118,
                  52
                ]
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
                  108,
                  95,
                  103,
                  111,
                  118,
                  101,
                  114,
                  110,
                  97,
                  110,
                  99,
                  101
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
      "name": "createStreamflowMetadata",
      "discriminator": [
        129,
        76,
        189,
        124,
        125,
        25,
        209,
        212
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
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
                "kind": "arg",
                "path": "streamflowOwnerWallet"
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
            ]
          }
        },
        {
          "name": "streamflowMetadata",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  115,
                  116,
                  114,
                  101,
                  97,
                  109,
                  102,
                  108,
                  111,
                  119,
                  95,
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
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
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "streamflowOwnerWallet",
          "type": "pubkey"
        },
        {
          "name": "streamflowAccountKey",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "createVoterRecord",
      "discriminator": [
        3,
        12,
        113,
        222,
        177,
        4,
        152,
        165
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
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
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "voterRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114,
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
                "path": "stakingAccount"
              }
            ]
          }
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
                  103,
                  95,
                  118,
                  52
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
      "name": "exportPositionType",
      "discriminator": [
        219,
        172,
        149,
        212,
        103,
        230,
        164,
        179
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
                  103,
                  95,
                  118,
                  52
                ]
              }
            ]
          }
        },
        {
          "name": "votingTargetMetadata",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  114,
                  103,
                  101,
                  116
                ]
              },
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  105,
                  110,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "program",
          "docs": [
            "The staking program itself"
          ],
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
        },
        {
          "name": "programData",
          "docs": [
            "The program data account containing the upgrade authority"
          ]
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "position",
          "type": {
            "defined": {
              "name": "position"
            }
          }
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
                  103,
                  95,
                  118,
                  52
                ]
              }
            ]
          }
        },
        {
          "name": "votingTargetMetadata",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  114,
                  103,
                  101,
                  116
                ]
              },
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  105,
                  110,
                  103
                ]
              }
            ]
          }
        },
        {
          "name": "program",
          "docs": [
            "The staking program itself"
          ],
          "address": "CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C"
        },
        {
          "name": "programData",
          "docs": [
            "The program data account containing the upgrade authority"
          ]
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
      "name": "markStakingAccountAsCoordinator",
      "discriminator": [
        210,
        208,
        58,
        6,
        117,
        102,
        100,
        253
      ],
      "accounts": [
        {
          "name": "signer",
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
                  103,
                  95,
                  118,
                  52
                ]
              }
            ]
          }
        },
        {
          "name": "stakingAccount",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "mergeTargetPositions",
      "discriminator": [
        21,
        136,
        57,
        2,
        204,
        219,
        242,
        141
      ],
      "accounts": [
        {
          "name": "userKey",
          "docs": [
            "CHECK : This AccountInfo is safe because it's checked against stake_account_metadata"
          ],
          "writable": true,
          "relations": [
            "stakeAccount"
          ]
        },
        {
          "name": "stakePositions",
          "writable": true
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
                "path": "userKey"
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
            ]
          }
        },
        {
          "name": "poolAuthority",
          "signer": true,
          "optional": true
        }
      ],
      "args": [
        {
          "name": "targetWithParameters",
          "type": {
            "defined": {
              "name": "targetWithParameters"
            }
          }
        }
      ]
    },
    {
      "name": "proposeStakingAdminAuthority",
      "discriminator": [
        86,
        182,
        148,
        73,
        72,
        74,
        61,
        63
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
                  103,
                  95,
                  118,
                  52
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
          "name": "proposedAdmin",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "slashAccount",
      "discriminator": [
        185,
        97,
        8,
        208,
        118,
        205,
        166,
        2
      ],
      "accounts": [
        {
          "name": "poolAuthority",
          "docs": [
            "Pool authority (coordinator pool config PDA) - required to authorize slashing"
          ],
          "signer": true,
          "relations": [
            "config"
          ]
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
                  103,
                  95,
                  118,
                  52
                ]
              }
            ]
          }
        },
        {
          "name": "stakeAccount",
          "docs": [
            "Stake account being slashed"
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
                "path": "stake_account.user_key",
                "account": "stakingAccount"
              }
            ]
          }
        },
        {
          "name": "depositAuthority",
          "docs": [
            "CHECK authority of the user deposit account"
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
                "path": "stakeAccount"
              }
            ]
          }
        },
        {
          "name": "stakePositions",
          "writable": true
        },
        {
          "name": "depositCustody",
          "docs": [
            "Custody account holding staked tokens"
          ],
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
            ]
          }
        },
        {
          "name": "slashCustody",
          "docs": [
            "Slash custody - destination for slashed tokens"
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "targetWithParameters",
          "type": {
            "defined": {
              "name": "targetWithParameters"
            }
          }
        },
        {
          "name": "slashRatio",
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
                  103,
                  95,
                  118,
                  52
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
      "name": "updateVoterWeight",
      "discriminator": [
        92,
        35,
        133,
        94,
        230,
        70,
        14,
        157
      ],
      "accounts": [
        {
          "name": "signer",
          "signer": true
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
                "path": "signer"
              }
            ]
          }
        },
        {
          "name": "stakingPositions"
        },
        {
          "name": "voterRecord",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  111,
                  116,
                  101,
                  114,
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
                "path": "stakingAccount"
              }
            ]
          }
        },
        {
          "name": "streamflowMetadata",
          "optional": true
        },
        {
          "name": "streamflowAccount",
          "optional": true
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
                  103,
                  95,
                  118,
                  52
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "action",
          "type": {
            "defined": {
              "name": "voterWeightAction"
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
                  103,
                  95,
                  118,
                  52
                ]
              }
            ]
          }
        },
        {
          "name": "stakePositions",
          "writable": true
        },
        {
          "name": "crunchMint"
        },
        {
          "name": "depositAuthority",
          "docs": [
            "CHECK authority of the user deposit account"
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
          "writable": true
        },
        {
          "name": "userWallet",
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
      "name": "stakingPoolGovernance",
      "discriminator": [
        230,
        240,
        196,
        78,
        145,
        242,
        163,
        130
      ]
    },
    {
      "name": "streamflowMetadata",
      "discriminator": [
        234,
        61,
        101,
        227,
        207,
        81,
        54,
        2
      ]
    },
    {
      "name": "targetMetadata",
      "discriminator": [
        157,
        23,
        139,
        117,
        181,
        44,
        197,
        130
      ]
    },
    {
      "name": "voterWeightRecord",
      "discriminator": [
        46,
        249,
        155,
        75,
        153,
        248,
        116,
        9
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
      "name": "onlyAdminAllowed",
      "msg": "Only Admin Allowed"
    },
    {
      "code": 6004,
      "name": "stakingPoolNotFound",
      "msg": "Staking Pool Not Found"
    },
    {
      "code": 6005,
      "name": "stakingPoolPositionNotFound",
      "msg": "Staking Pool Position Not Found"
    },
    {
      "code": 6006,
      "name": "genericOverflow",
      "msg": "An arithmetic operation unexpectedly overflowed"
    },
    {
      "code": 6007,
      "name": "genericUnderflow",
      "msg": "An arithmetic operation unexpectedly underflowed"
    },
    {
      "code": 6008,
      "name": "zeroEpochDuration",
      "msg": "Epoch duration is 0"
    },
    {
      "code": 6009,
      "name": "checkpointAlreadyPaidOut",
      "msg": "Checkpoint staking rewards has already been paid out"
    },
    {
      "code": 6010,
      "name": "checkpointCoordinatorMismatch",
      "msg": "Checkpoint coordinator does not match staking pool coordinator"
    },
    {
      "code": 6011,
      "name": "noStakersInPool",
      "msg": "No stakers in pool to distribute rewards"
    },
    {
      "code": 6012,
      "name": "streamflowAddressMismatch",
      "msg": "Streamflow address in the metadata does not match the provided account"
    },
    {
      "code": 6013,
      "name": "streamflowMetadataRequired",
      "msg": "Streamflow metadata account is required when providing a streamflow address"
    },
    {
      "code": 6014,
      "name": "invalidStreamDataSize",
      "msg": "Stream metadata account has an unexpected size"
    },
    {
      "code": 6015,
      "name": "borrowFailed",
      "msg": "Failed to borrow account data"
    },
    {
      "code": 6016,
      "name": "invalidStreamData",
      "msg": "Stream metadata data is malformed"
    },
    {
      "code": 6017,
      "name": "positionSerDe",
      "msg": "Error deserializing position"
    },
    {
      "code": 6018,
      "name": "positionOutOfBounds",
      "msg": "Position out of bounds"
    },
    {
      "code": 6019,
      "name": "tooManyPositions",
      "msg": "Number of position limit reached"
    },
    {
      "code": 6020,
      "name": "invalidSlashRatio",
      "msg": "The slash ratio should be between 0 and 1"
    },
    {
      "code": 6021,
      "name": "createEmptyPosition",
      "msg": "You cannot create an empty position"
    },
    {
      "code": 6022,
      "name": "missingTargetAccount",
      "msg": "The target account is missing"
    },
    {
      "code": 6023,
      "name": "onlyCoordinatorTargetAccountSupported",
      "msg": "Only coordinator target accounts are supported"
    },
    {
      "code": 6024,
      "name": "invalidPoolAuthority",
      "msg": "The pool authority hasn't been passed or doesn't match the target"
    },
    {
      "code": 6025,
      "name": "tooMuchExposure",
      "msg": "Too much exposure"
    },
    {
      "code": 6026,
      "name": "insufficientWithdrawableBalance",
      "msg": "Insufficient withdrawable balance"
    },
    {
      "code": 6027,
      "name": "closePositionWithZero"
    },
    {
      "code": 6028,
      "name": "unexpectedTargetAccount"
    },
    {
      "code": 6029,
      "name": "amountBiggerThanPosition"
    },
    {
      "code": 6030,
      "name": "positionNotInUse"
    },
    {
      "code": 6031,
      "name": "wrongTarget"
    },
    {
      "code": 6032,
      "name": "noProposedAdmin",
      "msg": "No proposed admin authority has been set"
    },
    {
      "code": 6033,
      "name": "onlyProposedAdminCanAccept",
      "msg": "Only the proposed admin can accept the authority"
    },
    {
      "code": 6034,
      "name": "alreadyUnlocking",
      "msg": "Position already unlocking"
    },
    {
      "code": 6035,
      "name": "invalidPositionLockingState",
      "msg": "Invalid position locking state"
    },
    {
      "code": 6036,
      "name": "invalidSlashAmount",
      "msg": "To slash amount is larger than position amount"
    },
    {
      "code": 6037,
      "name": "invalidProgramData",
      "msg": "Invalid program data account"
    },
    {
      "code": 6038,
      "name": "noUpgradeAuthority",
      "msg": "Program has no upgrade authority"
    },
    {
      "code": 6039,
      "name": "unauthorizedInitializer",
      "msg": "Only the program upgrade authority can initialize the config"
    }
  ],
  "types": [
    {
      "name": "position",
      "docs": [
        "This represents a staking position, i.e. an amount that someone has staked to a particular",
        "target. This is one of the core pieces of our staking design, and stores all",
        "of the state related to a position The voting position is a position where the",
        "target_with_parameters is VOTING"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "activationEpoch",
            "type": "u64"
          },
          {
            "name": "unlockingStart",
            "type": {
              "option": "u64"
            }
          },
          {
            "name": "targetWithParameters",
            "type": {
              "defined": {
                "name": "targetWithParameters"
              }
            }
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
    },
    {
      "name": "stakingPoolGovernance",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "totalStaked",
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
      "name": "streamflowMetadata",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "streamflowOwnerWallet",
            "type": "pubkey"
          },
          {
            "name": "streamflowAddress",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "targetMetadata",
      "docs": [
        "This represents a target that users can stake to",
        "Currently we store the last time the target account was updated, the current locked balance",
        "and the amount by which the locked balance will change in the next epoch",
        "for now this is only used for governance targets to track how much is staked to governance",
        "TODO(crunch): port the bookkeeping helpers from the reference governance staking program once",
        "voting support lands. Until then this struct is only kept for account layout compatibility."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "lastUpdateAt",
            "type": "u64"
          },
          {
            "name": "prevEpochLocked",
            "type": "u64"
          },
          {
            "name": "locked",
            "type": "u64"
          },
          {
            "name": "deltaLocked",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "targetWithParameters",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "coordinatorPool",
            "fields": [
              {
                "name": "coordinator",
                "type": "pubkey"
              }
            ]
          },
          {
            "name": "crunchModel",
            "fields": [
              {
                "name": "model",
                "type": "pubkey"
              },
              {
                "name": "crunch",
                "type": "pubkey"
              }
            ]
          },
          {
            "name": "voting"
          }
        ]
      }
    },
    {
      "name": "voterWeightAction",
      "docs": [
        "The governance action VoterWeight is evaluated for"
      ],
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "castVote"
          },
          {
            "name": "commentProposal"
          },
          {
            "name": "createGovernance"
          },
          {
            "name": "createProposal"
          },
          {
            "name": "signOffProposal"
          }
        ]
      }
    },
    {
      "name": "voterWeightRecord",
      "docs": [
        "Copied this struct from https://github.com/solana-labs/solana-program-library/blob/master/governance/addin-api/src/voter_weight.rs",
        "Anchor has a macro (vote_weight_record) that is supposed to generate this struct, but it doesn't",
        "work because the error's macros are not updated for anchor 0.22.0.",
        "Even if it did work, the type wouldn't show up in the IDL. SPL doesn't produce an API, which",
        "means that means we'd need the equivalent of this code on the client side.",
        "If Anchor fixes the macro, we might consider changing it"
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "realm",
            "docs": [
              "VoterWeightRecord discriminator sha256(\"account:VoterWeightRecord\")[..8]",
              "Note: The discriminator size must match the addin implementing program discriminator size",
              "to ensure it's stored in the private space of the account data and it's unique",
              "pub account_discriminator: [u8; 8],",
              "The Realm the VoterWeightRecord belongs to"
            ],
            "type": "pubkey"
          },
          {
            "name": "governingTokenMint",
            "docs": [
              "Governing Token Mint the VoterWeightRecord is associated with",
              "Note: The addin can take deposits of any tokens and is not restricted to the community or",
              "council tokens only"
            ],
            "type": "pubkey"
          },
          {
            "name": "governingTokenOwner",
            "docs": [
              "The owner of the governing token and voter",
              "This is the actual owner (voter) and corresponds to TokenOwnerRecord.governing_token_owner"
            ],
            "type": "pubkey"
          },
          {
            "name": "voterWeight",
            "docs": [
              "Voter's weight",
              "The weight of the voter provided by the addin for the given realm, governing_token_mint and",
              "governing_token_owner (voter)"
            ],
            "type": "u64"
          },
          {
            "name": "voterWeightExpiry",
            "docs": [
              "The slot when the voting weight expires",
              "It should be set to None if the weight never expires",
              "If the voter weight decays with time, for example for time locked based weights, then the",
              "expiry must be set As a common pattern Revise instruction to update the weight should",
              "be invoked before governance instruction within the same transaction and the expiry set",
              "to the current slot to provide up to date weight"
            ],
            "type": {
              "option": "u64"
            }
          },
          {
            "name": "weightAction",
            "docs": [
              "The governance action the voter's weight pertains to",
              "It allows to provided voter's weight specific to the particular action the weight is",
              "evaluated for When the action is provided then the governance program asserts the",
              "executing action is the same as specified by the addin"
            ],
            "type": {
              "option": {
                "defined": {
                  "name": "voterWeightAction"
                }
              }
            }
          },
          {
            "name": "weightActionTarget",
            "docs": [
              "The target the voter's weight  action pertains to",
              "It allows to provided voter's weight specific to the target the weight is evaluated for",
              "For example when addin supplies weight to vote on a particular proposal then it must",
              "specify the proposal as the action target When the target is provided then the",
              "governance program asserts the target is the same as specified by the addin"
            ],
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "reserved",
            "docs": [
              "Reserved space for future versions"
            ],
            "type": {
              "array": [
                "u8",
                8
              ]
            }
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
      "name": "stakingAccountSeed",
      "type": "string",
      "value": "\"staking_account\""
    },
    {
      "name": "stakingConfigSeed",
      "type": "string",
      "value": "\"staking_config_v4\""
    },
    {
      "name": "stakingPoolGovernanceSeed",
      "type": "string",
      "value": "\"staking_pool_governance\""
    },
    {
      "name": "stakingPoolSeed",
      "type": "string",
      "value": "\"staking_pool\""
    },
    {
      "name": "stakingPositionsSeed",
      "type": "string",
      "value": "\"staking_positions-2\""
    },
    {
      "name": "streamflowMetadataSeed",
      "type": "string",
      "value": "\"streamflow_metadata\""
    },
    {
      "name": "targetSeed",
      "type": "string",
      "value": "\"target\""
    },
    {
      "name": "voterRecordSeed",
      "type": "string",
      "value": "\"voter_record\""
    },
    {
      "name": "votingTargetSeed",
      "type": "string",
      "value": "\"voting\""
    }
  ]
};
