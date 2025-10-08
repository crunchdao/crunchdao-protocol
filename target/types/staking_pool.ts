/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/staking_pool.json`.
 */
export type StakingPool = {
  "address": "CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN",
  "metadata": {
    "name": "stakingPool",
    "version": "1.0.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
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
          "name": "y",
          "type": "u64"
        }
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
      "name": "invalidY",
      "msg": "Y should not be greater than 1%"
    },
    {
      "code": 6024,
      "name": "invalidSlashCustodyAccount"
    }
  ]
};
