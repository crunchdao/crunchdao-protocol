"""
Simulation engine for running coordinator pool scenarios from YAML configs.
"""
import yaml
import pandas as pd
from typing import Dict, List, Any, Callable
import importlib
import crunch_modeling


class SimulationEngine:
    """
    Engine for running coordinator pool simulations from YAML config files.

    Supports:
    - Protocol-level parameters (emissions, percentages, min stakes)
    - Multiple coordinators with different strategies
    - Staker groups (hordes) with different strategies
    - Season scheduling with emission multipliers
    - Checkpoints for custom events/callbacks
    """

    def __init__(self, config_path: str = None, config_dict: dict = None):
        """
        Initialize simulation engine from YAML file or dict.

        Args:
            config_path: Path to YAML config file
            config_dict: Config dictionary (alternative to file)
        """
        if config_path:
            with open(config_path, 'r') as f:
                self.config = yaml.safe_load(f)
        elif config_dict:
            self.config = config_dict
        else:
            raise ValueError("Must provide either config_path or config_dict")

        # Initialize components
        self.pool = None
        self.coordinators = []  # List of {pubkey, index, strategy_instance}
        self.staker_groups = []  # List of {name, count, staker_pks, strategy_instance}
        self.checkpoints = {}  # epoch -> callback
        self.emission_checkpoints = []  # List of all emission checkpoints created
        self.data = {
            'epoch': [],
            'week': [],
            'season': [],
            'base_emission': [],
            'season_emission': [],
            'total_emission': [],
            'claimable_rewards': [],
            'event_total_emission': [],
        }

        # Parse config
        self._parse_config()

    def _parse_config(self):
        """Parse YAML config and set up simulation parameters."""
        # Protocol parameters
        self.protocol = self.config.get('protocol', {})
        self.total_epochs = self.protocol.get('total_epochs', 364)
        self.epochs_per_week = self.protocol.get('epochs_per_week', 7)

        # Emission parameters
        emissions = self.protocol.get('emissions', {})
        self.base_emission = emissions.get('base_emission_per_epoch', 1_000_000)
        self.max_effective_stake = emissions.get('max_effective_stake', 100_000_000)
        self.coordinator_fund_pct = crunch_modeling.pct_to_frac64(
            emissions.get('coordinator_fund_percentage', 30)
        )
        self.staker_fund_pct = crunch_modeling.pct_to_frac64(
            emissions.get('staker_fund_percentage', 70)
        )

        # Coordinator parameters
        coord_params = self.protocol.get('coordinator_parameters', {})
        self.min_activation_selfstake = coord_params.get('min_activation_selfstake', 50_000)
        self.min_active_stake = coord_params.get('min_active_stake', 100_000)

        # Seasons - parse into crunch_modeling.Season objects
        self.seasons = []
        for season_config in self.config.get('seasons', []):
            season = crunch_modeling.Season(
                start_epoch=season_config['start_epoch'],
                end_epoch=season_config['end_epoch'],
                epoch_emission=season_config.get('epoch_emission', 0),
                coordinators=season_config.get('coordinators', [])
            )
            self.seasons.append({
                'name': season_config.get('name', 'Unnamed Season'),
                'season_obj': season,
                'start_epoch': season_config['start_epoch'],
                'end_epoch': season_config['end_epoch'],
            })

        # Checkpoints
        checkpoint_configs = self.config.get('checkpoints', [])
        for cp in checkpoint_configs:
            epoch = cp.get('epoch')
            callback_name = cp.get('callback')
            if epoch is not None and callback_name:
                self.checkpoints[epoch] = callback_name

    def _get_current_season(self, epoch: int):
        """Get current season for given epoch, or None if no active season."""
        for season_info in self.seasons:
            if season_info['start_epoch'] <= epoch <= season_info['end_epoch']:
                return season_info
        return None

    def _instantiate_strategy(self, strategy_config: Dict[str, Any], strategy_type: str):
        """
        Instantiate a strategy class from config.

        Args:
            strategy_config: Dictionary with 'class' and 'params' keys
            strategy_type: 'coordinator' or 'staker'

        Returns:
            Strategy instance
        """
        class_name = strategy_config.get('class')
        params = strategy_config.get('params', {})

        # Import the strategy class
        if strategy_type == 'coordinator':
            module = importlib.import_module('.strategies.coordinator', package='crunch_sim')
        else:
            module = importlib.import_module('.strategies.staker', package='crunch_sim')

        strategy_class = getattr(module, class_name)
        return strategy_class(params)

    def setup(self):
        """Set up the simulation: create pool, coordinators, stakers."""
        # Create pool
        self.pool = crunch_modeling.CoordinatorPool()

        # Set up coordinators
        coordinator_configs = self.config.get('coordinators', [])

        for i, coord_config in enumerate(coordinator_configs):
            # Support both 'id' (new format) and 'pubkey' (legacy format)
            # If 'id' is provided, generate pubkey using simple_pubkey()
            if 'id' in coord_config:
                from .pubkey_utils import simple_pubkey
                pubkey = simple_pubkey(coord_config['id'])
            else:
                pubkey = coord_config.get('pubkey', f"COORD{i:040d}")

            # Add to pool
            idx = self.pool.add_coordinator(pubkey)

            # Set emission config
            emission_cfg = coord_config.get('emission_config', {})
            config = crunch_modeling.CoordinatorEmissionConfig(
                coordinator_pct=crunch_modeling.pct_to_frac64(
                    emission_cfg.get('coordinator_percentage', 40)
                ),
                staker_pct=crunch_modeling.pct_to_frac64(
                    emission_cfg.get('staker_percentage', 50)
                ),
                crunch_fund_pct=crunch_modeling.pct_to_frac64(
                    emission_cfg.get('crunch_fund_percentage', 10)
                ),
            )
            self.pool.set_emission_config(idx, config)

            # Instantiate strategy
            strategy_config = coord_config.get('strategy', {})
            strategy = self._instantiate_strategy(strategy_config, 'coordinator')
            strategy.on_init(self.pool, idx, pubkey)

            # Read checkpoint config from YAML (if present)
            checkpoint_cfg = coord_config.get('checkpoint_config', {})
            checkpoint_enabled = checkpoint_cfg.get('enabled', False)

            # Set up CrunchEmissionConfig if checkpoints are enabled
            if checkpoint_enabled:
                FRAC_64 = 1_000_000_000
                cruncher_pct = int(checkpoint_cfg.get('cruncher_percentage', 0.60) * FRAC_64)
                compute_pct = int(checkpoint_cfg.get('compute_percentage', 0.25) * FRAC_64)
                data_pct = int(checkpoint_cfg.get('data_percentage', 0.15) * FRAC_64)

                # Generate crunch pubkey
                crunch_pubkey = f"CRUNCH{idx+1}{'1' * (38 - len(str(idx+1)))}"

                crunch_config = crunch_modeling.CrunchEmissionConfig(
                    cruncher_pct=cruncher_pct,
                    dataprovider_pct=data_pct,
                    compute_provider_pct=compute_pct,
                    crunch=crunch_pubkey
                )
                self.pool.add_crunch_fund_config(idx, crunch_config)

            self.coordinators.append({
                'pubkey': pubkey,
                'index': idx,
                'strategy': strategy,
                'name': coord_config.get('name', f'Coordinator {i}'),
                'checkpoint_config': checkpoint_cfg if checkpoint_enabled else None,
            })

            # Add data columns for this coordinator
            self.data[f'coord{i}_self_stake'] = []
            self.data[f'coord{i}_other_stake'] = []
            self.data[f'coord{i}_total_stake'] = []
            self.data[f'coord{i}_effective_stake'] = []
            self.data[f'coord{i}_fund_balance'] = []
            self.data[f'coord{i}_fund_crunch_balance'] = []
            self.data[f'coord{i}_fund_coordinator_balance'] = []
            self.data[f'coord{i}_fund_delegator_balance'] = []
            self.data[f'coord{i}_coordinator_emissions'] = []
            self.data[f'coord{i}_delegator_emissions'] = []
            self.data[f'coord{i}_crunch_emissions'] = []
            self.data[f'coord{i}_coordinator_apr'] = []
            self.data[f'coord{i}_delegator_apr'] = []

        # Set up staker groups (hordes)
        staker_configs = self.config.get('staker_groups', [])
        staker_counter = 0  # Global counter for unique staker IDs

        for group_config in staker_configs:
            name = group_config.get('name', 'unknown')
            count = group_config.get('count', 1)

            # Generate staker pubkeys (44 chars like Solana pubkeys)
            # Use "DST" prefix (Delegator/Staker) which generates valid base58 pubkeys
            # Format: DST + 41 chars of 1-9 digits = 44 chars total
            staker_pks = []
            for j in range(count):
                unique_id = staker_counter + j + 1  # Start from 1, not 0
                # Convert to base-9 using digits 1-9 (no 0 to avoid base58 issues)
                if unique_id == 0:
                    id_str = "1"
                else:
                    digits = []
                    num = unique_id
                    while num > 0:
                        digit = (num % 9) + 1  # Map 0-8 to 1-9
                        digits.append(str(digit))
                        num = num // 9
                    id_str = ''.join(reversed(digits)) if digits else "1"

                # Pad with 1s to make total length 44
                padding = "1" * (41 - len(id_str))
                pk = f"DST{padding}{id_str}"
                staker_pks.append(pk)
            staker_counter += count

            # Instantiate strategy
            strategy_config = group_config.get('strategy', {})
            strategy = self._instantiate_strategy(strategy_config, 'staker')

            # Initialize strategy for each staker (they share same strategy logic)
            for pk in staker_pks:
                strategy.on_init(self.pool, pk, self.coordinators)

            self.staker_groups.append({
                'name': name,
                'count': count,
                'staker_pks': staker_pks,
                'strategy': strategy,
            })

    def run(self, callbacks: Dict[str, Callable] = None):
        """
        Run the simulation.

        Args:
            callbacks: Dictionary mapping checkpoint names to callback functions
                      Signature: callback(epoch, pool, context) -> None

        Returns:
            DataFrame with simulation results
        """
        if callbacks is None:
            callbacks = {}

        current_season_info = None

        for epoch in range(self.total_epochs):
            # Check for season change
            season_info = self._get_current_season(epoch)
            if season_info != current_season_info:
                old_season_info = current_season_info
                current_season_info = season_info

                # Notify strategies of season change
                if old_season_info is not None:
                    for coord in self.coordinators:
                        coord['strategy'].on_season_change(
                            old_season_info.get('name'),
                            season_info.get('name') if season_info else None,
                            self.pool,
                            coord['index']
                        )
                    for group in self.staker_groups:
                        for pk in group['staker_pks']:
                            group['strategy'].on_season_change(
                                old_season_info.get('name'),
                                season_info.get('name') if season_info else None,
                                self.pool,
                                pk
                            )

            # Build context for strategies
            context = {
                'epoch': epoch,
                'week': epoch / self.epochs_per_week,
                'season': season_info['name'] if season_info else 'default',
                'emission': self.base_emission,  # Base emission (season handled in Rust)
                'max_effective_stake': self.max_effective_stake,
                'engine': self,  # Pass engine reference for checkpoint tracking
            }

            # Create emission checkpoints buffer for this epoch
            # Strategies will write checkpoint data into this buffer
            emission_checkpoints_buffer = crunch_modeling.EmissionCheckpointsBuffer()
            context['emission_checkpoints_buffer'] = emission_checkpoints_buffer

            # Process YAML-defined checkpoints (independent of strategy)
            for coord in self.coordinators:
                checkpoint_cfg = coord.get('checkpoint_config')
                if checkpoint_cfg:
                    start_epoch = checkpoint_cfg.get('start_epoch', 0)
                    frequency = checkpoint_cfg.get('frequency', 7)

                    # Check if it's time to create a checkpoint
                    if epoch >= start_epoch and (epoch - start_epoch) % frequency == 0:
                        FRAC_64 = 1_000_000_000
                        coordinator_idx = coord['index']

                        # Generate crunch pubkey
                        crunch_pubkey = f"CRUNCH{coordinator_idx+1}{'1' * (38 - len(str(coordinator_idx+1)))}"

                        # Create participant lists (equal distribution within each category)
                        # For now, use defaults: 5 crunchers, 1 compute provider, 1 data provider
                        num_crunchers = 5
                        num_compute = 1
                        num_data = 1

                        cruncher_pct = FRAC_64 // num_crunchers
                        scaled_crunchers = [(i, cruncher_pct) for i in range(num_crunchers)]

                        compute_pct = FRAC_64 // num_compute
                        scaled_compute = [(f"COMPUTE{coordinator_idx}{i:0>36}", compute_pct) for i in range(num_compute)]

                        data_pct = FRAC_64 // num_data
                        scaled_data = [(f"DATAPROV{coordinator_idx}{i:0>35}", data_pct) for i in range(num_data)]

                        # Add checkpoint to buffer
                        # Use epoch+1 because advance_epoch processes checkpoints for the NEXT epoch
                        emission_checkpoints_buffer.add_checkpoint(
                            coordinator_idx,
                            crunch_pubkey,
                            epoch + 1,
                            scaled_crunchers,
                            scaled_compute,
                            scaled_data
                        )

            # Execute coordinator strategies
            for coord in self.coordinators:
                coord['strategy'].on_epoch(
                    epoch,
                    self.pool,
                    coord['index'],
                    context
                )

            # Execute staker strategies
            for group in self.staker_groups:
                for pk in group['staker_pks']:
                    group['strategy'].on_epoch(
                        epoch,
                        self.pool,
                        pk,
                        self.coordinators,
                        context
                    )

            # Process checkpoints
            if epoch in self.checkpoints:
                callback_name = self.checkpoints[epoch]
                if callback_name in callbacks:
                    callbacks[callback_name](epoch, self.pool, context)

            # Get active season object (if any)
            active_season = season_info['season_obj'] if season_info else None

            # Advance epoch with the populated buffer from context
            self.pool.advance_epoch(
                base_emission=self.base_emission,
                current_epoch=epoch + 1,
                max_effective_stake=self.max_effective_stake,
                coordinator_fund_pct=self.coordinator_fund_pct,
                staker_fund_pct=self.staker_fund_pct,
                coordinator_min_activation_selfstake=self.min_activation_selfstake,
                coordinator_min_active_stake=self.min_active_stake,
                emission_checkpoints_buffer=context['emission_checkpoints_buffer'],
                season=active_season,
            )

            
            # Collect data
            self.data['epoch'].append(epoch + 1)
            self.data['week'].append((epoch + 1) / self.epochs_per_week)
            self.data['season'].append(season_info['name'] if season_info else 'default')
            self.data['base_emission'].append(self.base_emission)
            self.data['season_emission'].append(active_season.epoch_emission if active_season else 0)
            self.data['total_emission'].append(self.base_emission + (active_season.epoch_emission if active_season else 0))
            self.data['claimable_rewards'].append(self.pool.claimable_rewards)

            # Get current event
            latest_event = self.pool.get_event(self.pool.num_events - 1)
            self.data['event_total_emission'].append(latest_event.total_emission)


            # Track emission checkpoints for this epoch
            epoch_checkpoints_by_coord = {}
            for checkpoint in self.emission_checkpoints:
                if checkpoint.epoch == epoch + 1:
                    coord_idx = checkpoint.coordinator_index
                    if coord_idx not in epoch_checkpoints_by_coord:
                        epoch_checkpoints_by_coord[coord_idx] = 0
                    epoch_checkpoints_by_coord[coord_idx] += checkpoint.total_amount

            for i, coord in enumerate(self.coordinators):
                idx = coord['index']

                # Delegation states
                self_del = self.pool.get_self_delegation_state(idx)
                other_del = self.pool.get_delegation_state(idx)

                # Fund budget (after advance_epoch)
                budget = self.pool.get_fund_budget(idx)

                # Effective stake
                effective_stake = self.pool.calculate_coordinator_effective_stake(
                    idx,
                    self.max_effective_stake
                )

                # Get checkpoint drains for this epoch
                drain_amount = epoch_checkpoints_by_coord.get(idx, 0)

                # Get emissions and APR from pool events
                coordinator_emission = 0
                delegator_emission = 0
                coordinator_apr = 0
                delegator_apr = 0

                # The event for the current epoch was just created by advance_epoch
                event_index = self.pool.num_events - 1
                if event_index >= 0:
                    event = self.pool.get_event(event_index)
                    coord_event_data = event.get_coordinator_event_data(idx)

                    # FRAC_64 is 1 billion (9 decimal places)
                    FRAC_64 = 1_000_000_000

                    #print(f"event.total_emission: {event.total_emission}")

                    # Calculate total emissions (Step 2)
                    coordinator_emission = (self_del.total_delegation * coord_event_data.self_reward_ratio) / FRAC_64
                    delegator_emission = (other_del.total_delegation * coord_event_data.other_reward_ratio) / FRAC_64

                    # Calculate crunch emissions from CrunchRewards data
                    # Sum up all cruncher, data provider, and compute provider rewards
                    crunch_emission = coord_event_data.total_crunch_expenditure()

                    self_reward_rate = coordinator_emission / self_del.total_delegation if self_del.total_delegation > 0 else 0
                    other_reward_rate = delegator_emission / other_del.total_delegation if other_del.total_delegation > 0 else 0
                    
                    coordinator_apr = self_reward_rate * 52 * 100
                    delegator_apr = other_reward_rate * 52 * 100

                # Calculate cumulative drains and emissions
                #if len(self.data[f'coord{i}_cumulative_drains']) > 0:
                #    prev_cumulative_drains = self.data[f'coord{i}_cumulative_drains'][-1]
                #    prev_cumulative_coord_emissions = self.data[f'coord{i}_cumulative_coordinator_emissions'][-1]
                #    prev_cumulative_deleg_emissions = self.data[f'coord{i}_cumulative_delegator_emissions'][-1]
#
                #    cumulative_drains = prev_cumulative_drains + drain_amount
                #    cumulative_coord_emissions = prev_cumulative_coord_emissions + coordinator_emission
                #    cumulative_deleg_emissions = prev_cumulative_deleg_emissions + delegator_emission
                #else:
                #    cumulative_drains = drain_amount
                #    cumulative_coord_emissions = coordinator_emission
                #    cumulative_deleg_emissions = delegator_emission
#
                self.data[f'coord{i}_self_stake'].append(self_del.total_delegation)
                self.data[f'coord{i}_other_stake'].append(other_del.total_delegation)
                self.data[f'coord{i}_total_stake'].append(
                    self_del.total_delegation + other_del.total_delegation
                )
                self.data[f'coord{i}_effective_stake'].append(effective_stake)
                self.data[f'coord{i}_fund_balance'].append(budget.total_balance())
                self.data[f'coord{i}_fund_crunch_balance'].append(budget.crunch_balance)
                self.data[f'coord{i}_fund_coordinator_balance'].append(budget.coordinator_balance)
                self.data[f'coord{i}_fund_delegator_balance'].append(budget.delegator_balance)
                #self.data[f'coord{i}_checkpoint_drains'].append(drain_amount)
                #self.data[f'coord{i}_cumulative_drains'].append(cumulative_drains)
                self.data[f'coord{i}_coordinator_emissions'].append(coordinator_emission)
                self.data[f'coord{i}_delegator_emissions'].append(delegator_emission)
                self.data[f'coord{i}_crunch_emissions'].append(crunch_emission)

                #self.data[f'coord{i}_cumulative_coordinator_emissions'].append(cumulative_coord_emissions)
                #self.data[f'coord{i}_cumulative_delegator_emissions'].append(cumulative_deleg_emissions)
                self.data[f'coord{i}_coordinator_apr'].append(coordinator_apr)
                self.data[f'coord{i}_delegator_apr'].append(delegator_apr)

        return pd.DataFrame(self.data)

    def get_summary(self) -> str:
        """Get a text summary of the simulation setup."""
        lines = []
        lines.append("=" * 60)
        lines.append("SIMULATION CONFIGURATION")
        lines.append("=" * 60)

        lines.append(f"\nProtocol:")
        lines.append(f"  Total Epochs:                    {self.total_epochs:>12,}")
        lines.append(f"  Epochs per Week:                 {self.epochs_per_week:>12,}")
        lines.append(f"  Total Weeks:                     {self.total_epochs // self.epochs_per_week:>12,}")

        lines.append(f"\nEmissions:")
        lines.append(f"  Base Emission per Epoch:         {self.base_emission:>12,}")
        lines.append(f"  Max Effective Stake:             {self.max_effective_stake:>12,}")
        lines.append(f"  Coordinator Fund Percentage:     {crunch_modeling.frac64_to_pct(self.coordinator_fund_pct):>12.2f}%")
        lines.append(f"  Staker Fund Percentage:          {crunch_modeling.frac64_to_pct(self.staker_fund_pct):>12.2f}%")

        lines.append(f"\nCoordinator Parameters:")
        lines.append(f"  Min Activation Self-Stake:       {self.min_activation_selfstake:>12,}")
        lines.append(f"  Min Active Stake:                {self.min_active_stake:>12,}")

        lines.append(f"\nCoordinators ({len(self.coordinators)}):")
        for coord in self.coordinators:
            lines.append(f"  {coord['name']}:")
            lines.append(f"    Pubkey:   {coord['pubkey']}")
            lines.append(f"    Strategy: {coord['strategy'].__class__.__name__}")

        lines.append(f"\nStaker Groups ({len(self.staker_groups)}):")
        for group in self.staker_groups:
            lines.append(f"  {group['name']} (x{group['count']}):")
            lines.append(f"    Strategy: {group['strategy'].__class__.__name__}")

        lines.append(f"\nSeasons ({len(self.seasons)}):")
        for season in self.seasons:
            lines.append(
                f"  {season['name']}: Epochs {season['start_epoch']}-{season['end_epoch']} "
                f"(multiplier: {season.get('emission_multiplier', 1.0)}x)"
            )

        lines.append(f"\nCheckpoints ({len(self.checkpoints)}):")
        for epoch, callback in self.checkpoints.items():
            lines.append(f"  Epoch {epoch}: {callback}")

        lines.append("=" * 60)
        return "\n".join(lines)
