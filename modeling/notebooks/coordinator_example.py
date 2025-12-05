#!/usr/bin/env python3
"""
Example: 2 Coordinators Building Stake Over 12 Months
- 2 coordinators
- Build stake over first 2 months
- Run simulation for 12 months total
- Plot various metrics
"""

import crunch_modeling
import matplotlib.pyplot as plt
import numpy as np

# Configuration
MONTHS = 12
EPOCHS_PER_MONTH = 30  # ~daily epochs
TOTAL_EPOCHS = MONTHS * EPOCHS_PER_MONTH

# Emission parameters
BASE_EMISSION_PER_EPOCH = 1_000_000  # 1M tokens per epoch
MAX_EFFECTIVE_STAKE = 100_000_000  # 100M
COORDINATOR_FUND_PCT = crunch_modeling.pct_to_frac64(30)
STAKER_FUND_PCT = crunch_modeling.pct_to_frac64(70)
MIN_ACTIVE_STAKE = 100_000
MIN_ACTIVATION_SELFSTAKE = 50_000

# Initialize pool
pool = crunch_modeling.CoordinatorPool()

# Add 2 coordinators (valid Solana pubkeys)
coord1_pk = "CRD1111111111111111111111111111111111111111"
coord2_pk = "CRD2222222222222222222222222222222222222222"

coord1_idx = pool.add_coordinator(coord1_pk)
coord2_idx = pool.add_coordinator(coord2_pk)

print(f"Added Coordinator 1 at index {coord1_idx}")
print(f"Added Coordinator 2 at index {coord2_idx}")

# Set emission configs
config1 = crunch_modeling.CoordinatorEmissionConfig(
    coordinator_pct=crunch_modeling.pct_to_frac64(50),  # 50% to coordinator
    staker_pct=crunch_modeling.pct_to_frac64(40),       # 40% to stakers
    crunch_fund_pct=crunch_modeling.pct_to_frac64(10),  # 10% to crunch fund
)
config2 = crunch_modeling.CoordinatorEmissionConfig(
    coordinator_pct=crunch_modeling.pct_to_frac64(30),  # 30% to coordinator
    staker_pct=crunch_modeling.pct_to_frac64(60),       # 60% to stakers
    crunch_fund_pct=crunch_modeling.pct_to_frac64(10),  # 10% to crunch fund
)

pool.set_emission_config(coord1_idx, config1)
pool.set_emission_config(coord2_idx, config2)

# Data collection
data = {
    'epoch': [],
    'coord1_self_stake': [],
    'coord1_other_stake': [],
    'coord1_total_stake': [],
    'coord2_self_stake': [],
    'coord2_other_stake': [],
    'coord2_total_stake': [],
    'coord1_effective_stake': [],
    'coord2_effective_stake': [],
    'coord1_fund_balance': [],
    'coord2_fund_balance': [],
    'total_claimable_rewards': [],
}

# Staker pubkeys (for tracking delegations)
staker1_pk = "STK1111111111111111111111111111111111111111"
staker2_pk = "STK2222222222222222222222222222222222222222"
staker3_pk = "STK3333333333333333333333333333333333333333"

# Simulate 12 months
for epoch in range(TOTAL_EPOCHS):
    month = epoch // EPOCHS_PER_MONTH

    # Build stake during first 2 months
    if month == 0:  # Month 1
        # Coordinator 1: Add self-stake and delegations
        if epoch == 0:
            pool.add_delegation(coord1_pk, coord1_pk, 100_000)  # Self-stake
        if epoch % 10 == 0:
            pool.add_delegation(coord1_pk, staker1_pk, 50_000)  # Delegator

        # Coordinator 2: Add self-stake and delegations
        if epoch == 5:
            pool.add_delegation(coord2_pk, coord2_pk, 150_000)  # Self-stake
        if epoch % 10 == 5:
            pool.add_delegation(coord2_pk, staker2_pk, 75_000)  # Delegator

    elif month == 1:  # Month 2
        # Continue building
        if epoch % 15 == 0:
            pool.add_delegation(coord1_pk, staker3_pk, 30_000)
        if epoch % 15 == 7:
            pool.add_delegation(coord2_pk, staker3_pk, 40_000)

    # Advance epoch
    pool.advance_epoch(
        base_emission=BASE_EMISSION_PER_EPOCH,
        current_epoch=epoch + 1,
        max_effective_stake=MAX_EFFECTIVE_STAKE,
        coordinator_fund_pct=COORDINATOR_FUND_PCT,
        staker_fund_pct=STAKER_FUND_PCT,
        coordinator_min_activation_selfstake=MIN_ACTIVATION_SELFSTAKE,
        coordinator_min_active_stake=MIN_ACTIVE_STAKE,
    )

    # Collect data
    coord1_self = pool.get_self_delegation_state(coord1_idx)
    coord1_other = pool.get_delegation_state(coord1_idx)
    coord2_self = pool.get_self_delegation_state(coord2_idx)
    coord2_other = pool.get_delegation_state(coord2_idx)

    coord1_budget = pool.get_fund_budget(coord1_idx)
    coord2_budget = pool.get_fund_budget(coord2_idx)

    coord1_eff = pool.calculate_coordinator_effective_stake(coord1_idx, MAX_EFFECTIVE_STAKE)
    coord2_eff = pool.calculate_coordinator_effective_stake(coord2_idx, MAX_EFFECTIVE_STAKE)

    data['epoch'].append(epoch + 1)
    data['coord1_self_stake'].append(coord1_self.total_delegation)
    data['coord1_other_stake'].append(coord1_other.total_delegation)
    data['coord1_total_stake'].append(coord1_self.total_delegation + coord1_other.total_delegation)
    data['coord2_self_stake'].append(coord2_self.total_delegation)
    data['coord2_other_stake'].append(coord2_other.total_delegation)
    data['coord2_total_stake'].append(coord2_self.total_delegation + coord2_other.total_delegation)
    data['coord1_effective_stake'].append(coord1_eff)
    data['coord2_effective_stake'].append(coord2_eff)
    data['coord1_fund_balance'].append(coord1_budget.total_balance())
    data['coord2_fund_balance'].append(coord2_budget.total_balance())
    data['total_claimable_rewards'].append(pool.claimable_rewards)

print(f"\nSimulation complete: {TOTAL_EPOCHS} epochs ({MONTHS} months)")
print(f"Total events: {pool.num_events}")

# Convert epochs to months for plotting
months_array = np.array(data['epoch']) / EPOCHS_PER_MONTH

# Create comprehensive plots
fig, axes = plt.subplots(2, 2, figsize=(16, 12))
fig.suptitle('Coordinator Pool Simulation: 2 Coordinators Over 12 Months', fontsize=16, fontweight='bold')

# Plot 1: Total Stake Over Time
ax1 = axes[0, 0]
ax1.plot(months_array, data['coord1_total_stake'], label='Coordinator 1 Total', linewidth=2, color='#1f77b4')
ax1.plot(months_array, data['coord2_total_stake'], label='Coordinator 2 Total', linewidth=2, color='#ff7f0e')
ax1.fill_between(months_array, data['coord1_self_stake'], alpha=0.3, label='Coord 1 Self-Stake', color='#1f77b4')
ax1.fill_between(months_array, data['coord2_self_stake'], alpha=0.3, label='Coord 2 Self-Stake', color='#ff7f0e')
ax1.set_xlabel('Month', fontsize=12)
ax1.set_ylabel('Stake Amount (tokens)', fontsize=12)
ax1.set_title('Total Stake Over Time', fontsize=14, fontweight='bold')
ax1.legend()
ax1.grid(True, alpha=0.3)
ax1.axvspan(0, 2, alpha=0.1, color='green', label='Stake Building Period')

# Plot 2: Effective Stake
ax2 = axes[0, 1]
ax2.plot(months_array, data['coord1_effective_stake'], label='Coordinator 1', linewidth=2, color='#2ca02c')
ax2.plot(months_array, data['coord2_effective_stake'], label='Coordinator 2', linewidth=2, color='#d62728')
ax2.axhline(y=MAX_EFFECTIVE_STAKE, color='r', linestyle='--', label=f'Max Effective ({MAX_EFFECTIVE_STAKE:,})')
ax2.set_xlabel('Month', fontsize=12)
ax2.set_ylabel('Effective Stake', fontsize=12)
ax2.set_title('Effective Stake (Used for Emissions)', fontsize=14, fontweight='bold')
ax2.legend()
ax2.grid(True, alpha=0.3)

# Plot 3: Fund Balances (Accumulated Rewards)
ax3 = axes[1, 0]
ax3.plot(months_array, data['coord1_fund_balance'], label='Coordinator 1 Fund', linewidth=2, color='#9467bd')
ax3.plot(months_array, data['coord2_fund_balance'], label='Coordinator 2 Fund', linewidth=2, color='#8c564b')
ax3.set_xlabel('Month', fontsize=12)
ax3.set_ylabel('Fund Balance (tokens)', fontsize=12)
ax3.set_title('Accumulated Fund Balances', fontsize=14, fontweight='bold')
ax3.legend()
ax3.grid(True, alpha=0.3)

# Plot 4: Stake Distribution (Pie chart at final epoch)
ax4 = axes[1, 1]
final_coord1_self = data['coord1_self_stake'][-1]
final_coord1_other = data['coord1_other_stake'][-1]
final_coord2_self = data['coord2_self_stake'][-1]
final_coord2_other = data['coord2_other_stake'][-1]

sizes = [final_coord1_self, final_coord1_other, final_coord2_self, final_coord2_other]
labels = [
    f'Coord 1 Self\n({final_coord1_self:,})',
    f'Coord 1 Delegators\n({final_coord1_other:,})',
    f'Coord 2 Self\n({final_coord2_self:,})',
    f'Coord 2 Delegators\n({final_coord2_other:,})'
]
colors = ['#1f77b4', '#aec7e8', '#ff7f0e', '#ffbb78']
ax4.pie(sizes, labels=labels, colors=colors, autopct='%1.1f%%', startangle=90)
ax4.set_title('Final Stake Distribution', fontsize=14, fontweight='bold')

plt.tight_layout()
plt.savefig('/Users/philippwassibauer/workspace/crunchdao-protocol/modeling/notebooks/coordinator_simulation.png', dpi=300, bbox_inches='tight')
print("\nPlot saved to: coordinator_simulation.png")

# Print summary statistics
print("\n" + "="*60)
print("SIMULATION SUMMARY")
print("="*60)
print(f"\nCoordinator 1:")
print(f"  Final Self-Stake:     {data['coord1_self_stake'][-1]:>12,}")
print(f"  Final Delegations:    {data['coord1_other_stake'][-1]:>12,}")
print(f"  Final Total Stake:    {data['coord1_total_stake'][-1]:>12,}")
print(f"  Final Effective:      {data['coord1_effective_stake'][-1]:>12,}")
print(f"  Final Fund Balance:   {data['coord1_fund_balance'][-1]:>12,}")

print(f"\nCoordinator 2:")
print(f"  Final Self-Stake:     {data['coord2_self_stake'][-1]:>12,}")
print(f"  Final Delegations:    {data['coord2_other_stake'][-1]:>12,}")
print(f"  Final Total Stake:    {data['coord2_total_stake'][-1]:>12,}")
print(f"  Final Effective:      {data['coord2_effective_stake'][-1]:>12,}")
print(f"  Final Fund Balance:   {data['coord2_fund_balance'][-1]:>12,}")

print(f"\nGlobal:")
print(f"  Total Claimable:      {data['total_claimable_rewards'][-1]:>12,}")
print(f"  Total Events:         {pool.num_events:>12,}")
print(f"  Total Epochs:         {TOTAL_EPOCHS:>12,}")
print("="*60)

plt.show()
