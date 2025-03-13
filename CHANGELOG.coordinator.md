# Coordinator program

## 0.8.1

### Patch Changes

- Fixed the owner check in withdraw_usdc_from_crunch to be on coordinator not on signer
- Added has_one constraint on crunch.reward_vault

## 0.8.0

- Split out the payer and signer in cruncher instruction, to be able to work with a fee relayer


## 0.7.1

### Patch Changes

- added length validation on all string arguments