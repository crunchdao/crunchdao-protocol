# TODOs: Staking on Models vs Implementation

- Add a model-unstake/undelegate instruction (or CPI wrapper) so stake can be reduced/closed, not only increased.
- Enforce epoch boundaries in `crunch_model_advance` so it can’t run multiple times per real epoch.
- Address the rewards storage hard cap (50) by paging, raising the limit, or enforcing a strict max input length with a clear error.
- Add a config update instruction for `staking_threshold`, `c_fac`, and `mm_fac` so coordinators can tune per crunch.
- Fix or remove the unused `total_rewards` log in `crunch_model_advance` so metrics are accurate.
- Decide where the ensembling logic should live (on-chain vs off-chain) and implement or explicitly mark it as future work.
