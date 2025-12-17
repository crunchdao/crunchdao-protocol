"""
Coordinator strategy that periodically creates emission checkpoints to drain crunch fund.
"""
import crunch_modeling
from ..base import CoordinatorStrategy


class CheckpointDrainer(CoordinatorStrategy):
    """
    Strategy that creates emission checkpoints to drain crunch fund balance.

    This simulates real usage of the tokenomics where coordinators distribute
    accumulated crunch funds to crunchers, compute providers, and data providers.

    Parameters:
    - initial_self_stake: int - Amount to self-stake at start (default: 100_000)
    - start_epoch: int - Epoch to start staking (default: 0)
    - checkpoint_frequency: int - How often to create checkpoints in epochs (default: 7)
    - checkpoint_start_epoch: int - When to start creating checkpoints (default: 14)
    - drain_percentage: float - Percentage of crunch balance to drain each checkpoint (default: 0.8)
    - num_crunchers: int - Number of crunchers to distribute to (default: 5)
    - num_compute_providers: int - Number of compute providers (default: 1)
    - num_data_providers: int - Number of data providers (default: 1)
    """

    def on_init(self, pool, coordinator_idx: int, coordinator_pk: str):
        self.coordinator_idx = coordinator_idx
        self.coordinator_pk = coordinator_pk

        # Derive stake account for self-staking
        self.stake_account, _ = crunch_modeling.derive_coordinator_accounts(coordinator_pk)

        # Parameters
        self.initial_stake = self.params.get('initial_self_stake', 100_000)
        self.start_epoch = self.params.get('start_epoch', 0)
        self.checkpoint_frequency = self.params.get('checkpoint_frequency', 7)
        self.checkpoint_start_epoch = self.params.get('checkpoint_start_epoch', 14)
        self.drain_percentage = self.params.get('drain_percentage', 0.8)
        self.num_crunchers = self.params.get('num_crunchers', 5)
        self.num_compute_providers = self.params.get('num_compute_providers', 1)
        self.num_data_providers = self.params.get('num_data_providers', 1)

        self.has_staked = False

        # Set up crunch fund configuration
        # IMPORTANT: These are ABSOLUTE AMOUNTS to allocate per checkpoint, not percentages!
        # The total (70k+20k+10k=100k) should be less than typical crunch fund balance
        # Create valid base58 pubkey (base58 alphabet: 123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz)
        # Use coordinator index + padding with '1' (valid base58)
        crunch_pubkey = f"CRUNCH{coordinator_idx+1}{'1' * (38 - len(str(coordinator_idx+1)))}"  # 44 chars total
        crunch_config = crunch_modeling.CrunchEmissionConfig(
            cruncher_emission_amount=7_000,      # 7k to crunchers per checkpoint
            dataprovider_emission_amount=1_000,   # 1k to data providers per checkpoint
            compute_provider_emission_amount=2_000, # 2k to compute providers per checkpoint
            crunch=crunch_pubkey
        )
        pool.add_crunch_fund_config(coordinator_idx, crunch_config)

    def on_epoch(self, epoch: int, pool, coordinator_idx: int, context: dict):
        # Initial stake
        if epoch >= self.start_epoch and not self.has_staked:
            if self.initial_stake > 0:
                pool.add_delegation(self.coordinator_pk, self.stake_account, self.initial_stake)
                self.has_staked = True

        # Create emission checkpoints periodically
        if epoch >= self.checkpoint_start_epoch and (epoch - self.checkpoint_start_epoch) % self.checkpoint_frequency == 0:
            budget = pool.get_fund_budget(coordinator_idx)
            crunch_balance = budget.crunch_balance

            if crunch_balance > 0:
                # Calculate amount to drain
                drain_amount = int(crunch_balance * self.drain_percentage)

                if drain_amount > 0:
                    # Create distribution lists
                    crunchers = []
                    compute_providers = []
                    data_providers = []

                    # Distribute to crunchers (70% of total)
                    cruncher_pool = int(drain_amount * 0.7)
                    if self.num_crunchers > 0:
                        cruncher_reward = cruncher_pool // self.num_crunchers
                        for i in range(self.num_crunchers):
                            crunchers.append(
                                crunch_modeling.EmissionCheckpointParticipant(
                                    f"cruncher_{coordinator_idx}_{i}",
                                    cruncher_reward
                                )
                            )

                    # Distribute to compute providers (20% of total)
                    compute_pool = int(drain_amount * 0.2)
                    if self.num_compute_providers > 0:
                        compute_reward = compute_pool // self.num_compute_providers
                        for i in range(self.num_compute_providers):
                            compute_providers.append(
                                crunch_modeling.EmissionCheckpointParticipant(
                                    f"compute_{coordinator_idx}_{i}",
                                    compute_reward
                                )
                            )

                    # Distribute to data providers (10% of total)
                    data_pool = int(drain_amount * 0.1)
                    if self.num_data_providers > 0:
                        data_reward = data_pool // self.num_data_providers
                        for i in range(self.num_data_providers):
                            data_providers.append(
                                crunch_modeling.EmissionCheckpointParticipant(
                                    f"data_{coordinator_idx}_{i}",
                                    data_reward
                                )
                            )

                    # Write checkpoint to buffer for Rust to process during advance_epoch
                    try:
                        # Calculate total to distribute
                        total_requested = sum(c.reward for c in crunchers) + \
                                        sum(c.reward for c in compute_providers) + \
                                        sum(d.reward for d in data_providers)

                        # Determine actual amount based on available balance
                        actual_drained = min(drain_amount, crunch_balance, total_requested)

                        if actual_drained > 0:
                            # IMPORTANT: Checkpoint rewards are PERCENTAGES (in frac64 format)
                            # They should sum to 100% (10_000_000) within each category
                            FRAC64_100_PERCENT = 10_000_000

                            # Prepare crunchers as (cruncher_index, reward_pct) tuples
                            # Distribute 100% equally among crunchers
                            if len(crunchers) > 0:
                                cruncher_pct = FRAC64_100_PERCENT // len(crunchers)
                                scaled_crunchers = [
                                    (i, cruncher_pct)
                                    for i in range(len(crunchers))
                                ]
                            else:
                                scaled_crunchers = []

                            # Prepare compute providers as (pubkey, reward_pct) tuples
                            # Distribute 100% equally among compute providers
                            if len(compute_providers) > 0:
                                compute_pct = FRAC64_100_PERCENT // len(compute_providers)
                                scaled_compute = [
                                    (f"COMPUTE{coordinator_idx}{i:0>36}", compute_pct)
                                    for i in range(len(compute_providers))
                                ]
                            else:
                                scaled_compute = []

                            # Prepare data providers as (pubkey, reward_pct) tuples
                            # Distribute 100% equally among data providers
                            if len(data_providers) > 0:
                                data_pct = FRAC64_100_PERCENT // len(data_providers)
                                scaled_data = [
                                    (f"DATAPROV{coordinator_idx}{i:0>35}", data_pct)
                                    for i in range(len(data_providers))
                                ]
                            else:
                                scaled_data = []

                            # Get crunch pubkey for this checkpoint (use a mock pubkey for simulation)
                            # Use valid base58 (no '0' character)
                            crunch_pubkey = f"CRUNCH{coordinator_idx+1}{'1' * (38 - len(str(coordinator_idx+1)))}"  # 44 chars

                            # Write checkpoint to buffer
                            # IMPORTANT: Use epoch+1 because advance_epoch processes checkpoints
                            # for the NEXT epoch (the epoch being advanced to)
                            if 'emission_checkpoints_buffer' in context:
                                buffer = context['emission_checkpoints_buffer']
                                buffer.add_checkpoint(
                                    coordinator_idx,
                                    crunch_pubkey,
                                    epoch + 1,  # Next epoch, matches advance_epoch(current_epoch=epoch+1)
                                    scaled_crunchers,
                                    scaled_compute,
                                    scaled_data
                                )

                                # Also store in engine for tracking/plotting
                                # Convert percentages back to absolute amounts for visualization
                                if 'engine' in context:
                                    # Calculate absolute amounts based on crunch fund config and drained amount
                                    # The Rust code will apply these percentages to the allocated bucket amounts
                                    checkpoint = crunch_modeling.EmissionCheckpoint(
                                        epoch + 1,  # Match the buffer checkpoint epoch
                                        coordinator_idx,
                                        actual_drained,  # Total amount being drained
                                        [crunch_modeling.EmissionCheckpointParticipant(f"cruncher_{i}", reward_pct)
                                         for i, reward_pct in scaled_crunchers],
                                        [crunch_modeling.EmissionCheckpointParticipant(pubkey, reward_pct)
                                         for pubkey, reward_pct in scaled_compute],
                                        [crunch_modeling.EmissionCheckpointParticipant(pubkey, reward_pct)
                                         for pubkey, reward_pct in scaled_data]
                                    )
                                    context['engine'].emission_checkpoints.append(checkpoint)

                    except Exception as e:
                        print(f"Failed to create emission checkpoint for coordinator {coordinator_idx} at epoch {epoch}: {e}")
