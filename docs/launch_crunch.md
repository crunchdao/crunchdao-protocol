# Setting up a new crunch

For detailed documentation:
- [Coordinator Setup Guide](https://protocol.crunchdao.com/coordinator/setup)
- [Coordinator CLI Documentation](https://protocol.crunchdao.com/cli/coordinator)

### Create an on-chain Crunch

```bash
# Set network
NETWORK=devnet
CRUNCH_NAME=my-competition

# 1. Create config (admin only)
crunch-admin --url $NETWORK create-config '{
  "usdcMint": "B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy",
  "foundationMarginPercentage": 10,
  "burnMarginPercentage": 10,
  "foundationWallet": "./accounts/foundation_wallet.json",
  "burnWallet": "./accounts/burn_wallet.json",
  "claimExpirySeconds": 2419200
}'

# 2. Register coordinator
crunch-coordinator --url $NETWORK register "My Coordinator"

# 3. Get approved (admin only)
crunch-admin --url $NETWORK approve <COORDINATOR_ADDRESS>

# 4. Create competition
crunch-coordinator --url $NETWORK crunch create $CRUNCH_NAME 10000

# 5. Deposit rewards
crunch-coordinator --url $NETWORK crunch deposit-reward $CRUNCH_NAME 15000

# 6. Start competition
crunch-coordinator --url $NETWORK crunch start $CRUNCH_NAME
```


## Setup web-to-3

Web-to-3 only needs to sync for a new programId, to poll the correct model accounts and sync the right checkpoints.
This usually happens by restarting, web-to-3 will update the installed version of the @crunchdao/crunch-client package.
That package contains the fresh programId.
Read [here](https://github.com/crunchdao/web-to-3?tab=readme-ov-file#run-on-the-server) how to do it.
Changes that change the crunch game are done on the [orchestrator side](#setup-the-orchestrator).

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
