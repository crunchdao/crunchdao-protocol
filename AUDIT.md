# Radar

https://github.com/Auditware/radar

Results of a [radar audit](https://github.com/Auditware/radar) of the Crunch DAO contracts.

[Coordinator](./reports/coordinator-audit.json)  
[Staking](./reports/staking-audit.json)

# Missing ownership checks

- [ ] Coordinator:crunched:create_cruncher. Not sure who creates a cruncher
- [ ] Coordinator:aggregation:create_aggregation. Not sure who manages the  aggregations and what this aggregations do at the moment
- [ ] Coordinator:crunch:create_crunch. There is a check on coorditor state, so this one is ok. There is no owner before the crunch gets created.
- [ ] Coordinator:admin:init_config. Does not have an owner check, so not sure why it does not appear in the audit. We could add a check on the signer, to see it that is the authority keypair.

# Seeds & Bumps

## Coordinator

| Path | Seed | Bump | Signing PDA |
|------|------|------|-------------|
| coordinator:admin:InitConfig:config                 | "config" |  |  |
| coordinator:admin:UpdateCoordinatorAuthority:config | "config" | config.bump |  |
| coordinator:aggregations:CreateAggregator:aggregator | slug |  |  |
| coordinator:aggregations:CreateAggregator:crunch | crunch_slug |  |  |
| coordinator:aggregations:SetCurrenCrunchMain:crunch | crunch_seed |  |  |
| coordinator:aggregations:SetCurrenCrunchMain:aggregator | aggregator_seed |  |  |
| coordinator:cruncher:CreateCruncher:cruncher | slug |  |  |
| coordinator:crunch:create:config | "config" |  |  |
| coordinator:crunch:create:crunch | slug |  |  |
| coordinator:crunch:create:reward_vault | CRUNCH_VAULT_SEED, crunch.key() |  |  |
| coordinator:crunch:create:reward_vault_authority | CRUNCH_AUTHORITY_SEED, crunch.key() |  | * |
| coordinator:crunch:end:crunch | crunch.key() |  |  |
| coordinator:crunch:leaderboard:leaderboard | LEADERBOARD_SEED, crunch.slug |  |  |
| coordinator:crunch:leaderboard:crunch | crunch.key() |  |  |
| coordinator:crunch:payoutreward:config | "config" | config.bump |  |
| coordinator:crunch:payoutreward:reward_vault_authority | CRUNCH_AUTHORITY_SEED, crunch.key() | crunch.reward_vault_authority_bump | * |
| coordinator:crunch:start:config | "config" | config.bump |  |
| coordinator:crunch:start:reward_vault_authority | CRUNCH_AUTHORITY_SEED, crunch.key() | crunch.reward_vault_authority_bump | * |
| coordinator:crunch:withdrawusdc:config | "config" | config.bump |  |
| coordinator:crunch:withdrawusdc:reward_vault_authority | CRUNCH_AUTHORITY_SEED, crunch.key() | crunch.reward_vault_authority_bump | * |
| coordinator:register:RegisterCoordinator:coordinator | COORDINATOR_SEED, signer.key() |  |  |
| coordinator:register:ApproveCoordinator:coordinator | COORDINATOR_SEED, coordinator_pubkey | coordinator.bump |  |
| coordinator:register:ApproveCoordinator:config | "config" | config.bump |  |

## Staking
| Path | Seed | Bump | Signing PDA |
|------|------|------|-------------|
| staking:deposit:CreateStakeAccount:config | STAKING_CONFIG_SEED | config.bump |  |
| staking:deposit:CreateStakeAccount:deposit_authority | AUTHORITY_SEED, payer.key() |  | * |
| staking:deposit:CreateStakeAccount:user_deposit | DEPOSIT_SEED, payer.key() |  |  |
| staking:deposit:CreateStakeAccount:staking_account | STAKING_ACCOUNT_SEED, payer.key() |  |  |
| staking:rewards:AdvanceClaimRecord:staking_pool |  |  |  |
| staking:staking_pool:CreateStakingPool:staking_pool | STAKING_POOL_SEED, coordinator.key() |  |  |
| staking:staking_pool:AdvanceStakingPool:staking_pool |  |  |  |
| staking:staking:SetCoordinatorStakeAccount:staking_account |  |  |  |
| staking:staking:Stake:staking_positions | STAKING_POSITIONS_SEED, signer.key() |  |  |
| staking:staking:Stake:staking_pool | STAKING_POOL_SEED, coordinator.key() | staking_pool.bump |  |
| staking:staking:Stake:staker_token_account | DEPOSIT_SEED, signer.key() |  |  |
| staking:staking:Unstake:staking_positions | STAKING_POSITIONS_SEED, signer.key() |  |  |
| staking:staking:Unstake:staking_pool | STAKING_POOL_SEED, coordinator.key() | staking_pool.bump |  |
| staking:staking:Unstake:staker_token_account | DEPOSIT_SEED, signer.key() |  |  |
| staking:withdraw:Withdraw:config | STAKING_CONFIG_SEED | config.bump |  |
| staking:withdraw:Withdraw:deposit_authority | AUTHORITY_SEED, payer.key() | user_deposit_metadata.authority_bump | * |
| staking:withdraw:Withdraw:user_deposit_metadata | STAKING_ACCOUNT_SEED, payer.key() |  |  |


### Pyth does

Always store any bump in the account on initialization.

Always validate the bump on all instructions that derive the PDA.


### Claud says


In Anchor, the bump validation serves as an additional security check, even though the bump is deterministic. Validating the bump ensures:

The account was truly derived by your program
Prevents potential exploit attempts
Confirms the exact derivation method was used

The custody_bump validation confirms:

The bump matches the originally stored bump
No seed manipulation occurred
The account derives exactly as expected

It's a defensive programming practice that adds an extra layer of cryptographic verification beyond the inherent PDA derivation security.
Essentially, it's a "belt and suspenders" approach to account verification in cryptographic account generation.