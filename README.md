
# CrunchDAO Protocol

CrunchDAO Protocol enables decentralised coordination for data science competitions. The platform consists of two main components:

1. **Coordinator Program**: Manages the registration and organization of "Crunches" (data science competitions). Coordinators can sign up to create and manage competitions on the platform.

2. **Staking Program**: Handles staking pools and reward emissions, allowing participants to stake tokens and earn rewards based on their contributions and performance.

The platform is built using:
- Solana blockchain for decentralized execution
- Anchor framework for smart contract development
- React-based frontend for user interaction
- CLI tools for administrative functions


## Project Structure

```root
├── .github
│   └── workflows: Contains GitHub Actions workflow configurations
├── programs: Contains the Solana programs/smart contracts
│   └── coordinator: Coordinator app to sign up coordinators and organise Crunches
│   └── staking: Staking pools and reward emissions
├── tests: Integration tests and e2e tests
├── cli: Command-line interface tools
│   ├── commands: CLI command implementations
│   └── utils: CLI utility functions
├── app: Frontend application code
│   ├── setup: Setup scripts for provisioning contracts
│   └── utils: Client side utility functions
├── accounts: Canned accounts and keys used for testing and devneet
├── scripts: Utility scripts
└── target: Build output directory
```


## Install

### Prerequisites
* Node v18.18.0 or higher
* Rust v1.84.0 or higher
* Anchor CLI 0.31.0 or higher
* Solana CLI 2.1.16 or higher
* Add Prettier and Prettier - Code formatter (Rust) to your IDE. 
* PNPM ([install instructions](https://pnpm.io/installation))


### Setup

```shell
pnpm install
```

### Running Tests
```shell
anchor test
```

## Local debugging of js package

1. in the root dir: npm link
2. in the client root dir: npm link @crunchdao/crunch-client
3. build the js package: yarn tsup
4. start the client application
5. make changes, run 3 again
 
 * yarn tsup: build js dist
 * yarn changeset: create a new js client changeset

## Release rust onchain coordinator program on devnet

If you want a new programId run step 2 and step 6

> [!WARNING] 
>
> When deploying with a new program id, update the github secret containing the keypair of the program, 
> PROGRAM_ADDRESS_KEYPAIR here https://github.com/crunchdao/crunchdao-protocol/settings/secrets/actions
> 
> see https://github.com/solana-developers/github-workflows/issues/2



1. create a branch/pr
2.
```
sh scripts/new_coordinator_programId.sh
```
3. update CHANGELOG.coordinator.md
4. update version in programs/coordinator/Cargo.toml
5. merge pr
6. potentially update PROGRAM_ADDRESS_KEYPAIR github secret, see warning
7. airdrop on the the deploy keypar
```
solana airdrop 5 4xnqERu669swTYSTn37XU5ou44Bn9B8HrKXt2XfjcDvj
```
8. run github action, https://github.com/crunchdao/crunchdao-protocol/actions/workflows/release_devnet.yml


## Release js package

1. https://github.com/crunchdao/crunchdao-protocol/actions/workflows/release_coordinator_client.yml
2. A release version PR should have been created
3. Merge if you like it
4. run 1 again, it will release the package

# After releasing a new programId



## Setup the game onchain

1. set env vars
```
NETWORK=devnet
CRUNCH_NAME=bird-game
```

2. create the crunch config, run
```
crunch-admin --url $NETWORK create-config '{
  "usdcMint": "B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy",
  "foundationMarginPercentage": 10,
  "burnMarginPercentage": 10,
  "foundationWallet": "./accounts/foundation_wallet.json",
  "burnWallet": "./accounts/burn_wallet.json",
  "claimExpirySeconds": 2419200
}'
```

3. get the crunch address
```
crunch-coordinator --url $NETWORK --wallet accounts/coordinator.json crunch address $CRUNCH_NAME
```

4. set the coordinator address
```
COORDINATOR_ADDRESS=$(solana-keygen pubkey ./accounts/coordinator.json)
```

5. airdrop on the coordinator
```
solana airdrop 5  $COORDINATOR_ADDRESS
```

6. register as coordinator
```
crunch-coordinator --url $NETWORK --wallet accounts/coordinator.json register "Bird game Coordinator"
```

7. Approve coordinator
```
crunch-admin --url $NETWORK --wallet accounts/deploy-keypair.json approve $COORDINATOR_ADDRESS
```

8. Create crunch
```
crunch-coordinator --url $NETWORK --wallet accounts/coordinator.json crunch create $CRUNCH_NAME 10000
```

9. Deposit USDC
```
crunch-coordinator --url $NETWORK --wallet accounts/coordinator.json crunch deposit-reward $CRUNCH_NAME 15000
```

10. Start the crunch
```
crunch-coordinator --url $NETWORK --wallet accounts/coordinator.json crunch start $CRUNCH_NAME
```

## Setup the fee relayers
We use TurnKey for fee relaying.
Basically, the cruncher’s transactions get paid from the foundation’s wallet.

In TurnKey, policies are set up to handle this fee relaying, and they’re filtered by program ID.
That way, we only cover fees for the deployed CrunchDAO coordinator program.

Whenever we deploy a new program, we just need to update the program ID in the policies.

* [The staging policy](https://app.turnkey.com/dashboard/security/policies/detail?id=039b8973-246d-461c-9a4d-bfb46f149a9b)
* [The prod policy](https://app.turnkey.com/dashboard/security/policies/detail?id=0a6688c8-780e-4119-aa23-19874d9aa27e)

## Setup web-to-3

Web-to-3 only needs to sync for a new programId, to poll the correct model accounts and sync the right checkpoints.
This usually happens by restarting, web-to-3 will update the installed version of the @crunchdao/crunch-client package.
That package contains the fresh programId.
Read [here](https://github.com/crunchdao/web-to-3?tab=readme-ov-file#run-on-the-server) how to do it.
Changes that change the crunch game are done on the [orchestrator side](#setup-the-orchestrator).

# Setting up a new birdgame

Address of birdgame can change when:
1. New version/round of birdgame onchain is launched
2. When coordinator programId changes

In both cases the crunch address will change

## Setup the tournament site

1. Deploy the tournament hub with the updated package version of @crunchdao/crunch-client (only when coordinatorprogramId changes)

2. Depending on environemnt activate either tournament_staging_competition_service or tournament_competition_service database

3. Update competion.onchain_id

```
update `competitions` 
set `on_chain_id`=<CRUNCH_ADDRESS> where competition_id = 14;
```

4. Reset all user registrations in the tournament database

Unregister everybody
```
DELETE FROM `participants` WHERE `competition_id` = (SELECT id FROM `competitions` where name = 'bird-game');
```

5. Delete all the payouts from deprecated checkpoints

```
SET FOREIGN_KEY_CHECKS = 0;
delete FROM payouts where type = 'checkpoint' and competition_id = 14;
delete from payout_recipients where payout_id not in (select id from payouts);
DELETE FROM payout_details WHERE recipient_id NOT in (select id from payout_recipients)
```

## Setup the orchestrator

In the orchestrator service update the config in /home/ec2-user/data/orchestrator.yml
Update the name of the crunch to the new name.

```
crunches:
- id: "bird-game"
  name: "bird game"
  infrastructure:
    zone: "eu-west-1"
    cpu-config:
      vcpus: 1
      memory: 2048
    gpu-config:
      vcpus: 1
      memory: 2048
      gpus: 1
      instances-types:
      - "g4dn.8xlarge"
```

## Inform Beta testers

Send a message to the beta testers in the birdgame test Discord channel












