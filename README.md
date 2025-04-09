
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





