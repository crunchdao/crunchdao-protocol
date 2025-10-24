---
"@crunchdao/sdk": major
---

Introduced StakingClient, this is the class clients should use to access staking functionality.
First phase moved depositAmount and withdrawAmount to StakingClient
Added getClaimableRewards

Also a lot of internal changes and refactorings, eg. introducing pdas.ts for all pda calculation
