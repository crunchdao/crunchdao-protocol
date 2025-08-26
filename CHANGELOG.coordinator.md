# Coordinator program

## 1.0.1

- Make checkpoint_initialize and checkpoint_add_prizes chainable by passing checkpoint_index in through instruction argument and not though crunch account
- Upped major version to align with crunchdao/crunch-client


## 0.11.0

- Added instruction add_model_phala to create external models(Phala)
- Mainnet deploy

## 0.10.0

- Added claimed bool to CheckpointPrize
- Transfer Checkpoint to FullyClaimed when all prizes are claimed

## 0.9.0

Fixes for Halborn audit

- Make checkpoint index an int and make it internal(i.e. onchain only). No passing in the index from the client
- New instruction coordinator_foundation_takeover
- New instructions for 2 step approval of coordinator authority 
- Changed checkpoint_initialize to support cruncher claiming
- New instructions for cruncher claiming, checkpoint_claim
- Introduced expiry of claiming in config.claim_expiry_seconds
- Added check for last_checkpoint.timestamp to be after config.claim_expiry_seconds in drain_usdc
- Removed checkpoint payout by coordinator
- Misc cleanup

## 0.8.1

### Patch Changes

- Fixed the owner check in withdraw_usdc_from_crunch to be on coordinator not on signer
- Added has_one constraint on crunch.reward_vault

## 0.8.0

- Split out the payer and signer in cruncher instruction, to be able to work with a fee relayer

## 0.7.1

### Patch Changes

- added length validation on all string arguments