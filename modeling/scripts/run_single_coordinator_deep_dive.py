#!/usr/bin/env python3
"""
Single Coordinator Deep Dive - Generate Ultra-Detailed Visualizations
Runs the single_coordinator_detailed.yaml scenario and creates comprehensive dashboards.
"""

import sys
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use('Agg')  # Use non-interactive backend
import matplotlib.pyplot as plt
import seaborn as sns
from pathlib import Path
from matplotlib.patches import Rectangle
import matplotlib.patches as mpatches

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from crunch_sim import SimulationEngine

# Ultra-detailed visualization config
plt.style.use('seaborn-v0_8-darkgrid')
sns.set_palette("Set2")
plt.rcParams['figure.figsize'] = (24, 16)
plt.rcParams['figure.dpi'] = 120
plt.rcParams['font.size'] = 11
plt.rcParams['axes.titlesize'] = 13
plt.rcParams['axes.labelsize'] = 11

# Configure pandas
pd.set_option('display.max_columns', None)
pd.set_option('display.max_rows', 100)
pd.set_option('display.float_format', lambda x: f'{x:,.2f}')

# Constants
FRAC_64 = 1_000_000_000
WEEKS_PER_YEAR = 52
COORDINATOR_LOCK_PCT = 0.90
DELEGATOR_LOCK_PCT = 0.50
CRUNCH_LOCK_PCT = 1.00

# Enhanced color scheme
COLORS = {
    'coordinator': '#E63946',
    'delegator': '#F4A261',
    'crunch': '#2A9D8F',
    'total': '#264653',
    'self_stake': '#E76F51',
    'other_stake': '#F4A261',
    'effective_stake': '#2A9D8F',
    'emission': '#06D6A0',
    'drain': '#EF476F',
    'locked': '#118AB2',
    'immediate': '#FFD166',
    'season': '#9D4EDD',
    'inactive': '#CCCCCC',
    'active': '#06D6A0'
}

# Phase definitions
PHASES = [
    {'name': 'Inactive', 'start': 1, 'end': 5, 'color': '#FFE5E5'},
    {'name': 'Activation', 'start': 6, 'end': 6, 'color': '#E5FFE5'},
    {'name': 'Base Only', 'start': 7, 'end': 13, 'color': '#E5F5FF'},
    {'name': 'Checkpoints', 'start': 14, 'end': 39, 'color': '#F5E5FF'},
    {'name': 'Season', 'start': 40, 'end': 50, 'color': '#FFFDE5'},
    {'name': 'Post-Season', 'start': 51, 'end': 60, 'color': '#F0F0F0'}
]

def add_phase_backgrounds(ax, data, alpha=0.15):
    """Add colored background for each phase."""
    for phase in PHASES:
        phase_data = data[(data['epoch'] >= phase['start']) & (data['epoch'] <= phase['end'])]
        if len(phase_data) > 0:
            ax.axvspan(phase['start'], phase['end'], alpha=alpha, color=phase['color'], zorder=0)

def add_phase_legend(ax):
    """Add legend for phases."""
    patches = [mpatches.Patch(color=phase['color'], label=phase['name'], alpha=0.5) for phase in PHASES]
    ax.legend(handles=patches, loc='upper left', ncol=3, fontsize=9, framealpha=0.9)

def main():
    print("="*100)
    print("SINGLE COORDINATOR DEEP DIVE - ULTRA-DETAILED ANALYSIS")
    print("="*100)
    print("\nPhases to analyze:")
    for phase in PHASES:
        print(f"  {phase['name']:15s} Epochs {phase['start']:2d}-{phase['end']:2d}")

    # Load and run simulation
    config_path = Path(__file__).parent.parent / 'scenarios' / 'single_coordinator_detailed.yaml'
    print(f"\nLoading scenario: {config_path}")

    engine = SimulationEngine(config_path=str(config_path))
    engine.setup()

    print("\nRunning detailed simulation...")
    print("This will track every epoch transition, stake change, emission, and checkpoint\n")

    df = engine.run()

    # Extract coordinator data
    coord_name = engine.coordinators[0]['name']

    print(f"\n{'='*100}")
    print(f"SIMULATION COMPLETE: {coord_name}")
    print(f"{'='*100}")
    print(f"Total Epochs: {len(df)}")
    print(f"Base Emission: {engine.base_emission:,} CRNCH per epoch")
    print(f"Season Emission: 100,000,000 CRNCH per epoch (epochs 40-50)\n")

    # Get emission config
    emission_cfg = engine.coordinators[0].get('emission_config', {})
    coord_pct = emission_cfg.get('coordinator_percentage', 40)
    staker_pct = emission_cfg.get('staker_percentage', 50)
    crunch_pct = emission_cfg.get('crunch_fund_percentage', 10)

    print(f"Emission Distribution:")
    print(f"  Coordinator: {coord_pct}%")
    print(f"  Delegator:   {staker_pct}%")
    print(f"  Crunch Fund: {crunch_pct}%\n")

    print(f"Lock Percentages:")
    print(f"  Coordinator Fund: {COORDINATOR_LOCK_PCT*100}% locked")
    print(f"  Delegator Fund:   {DELEGATOR_LOCK_PCT*100}% locked")
    print(f"  Crunch Fund:      {CRUNCH_LOCK_PCT*100}% locked\n")

    # Build enhanced dataset with 60+ metrics per epoch
    print("Building ultra-detailed analytics dataset...")
    records = []

    for epoch_idx in range(len(df)):
        epoch = df.iloc[epoch_idx]
        epoch_num = int(epoch['epoch'])

        # Determine phase
        phase_name = "Unknown"
        for phase in PHASES:
            if phase['start'] <= epoch_num <= phase['end']:
                phase_name = phase['name']
                break

        # Current state
        self_stake = epoch['coord0_self_stake']
        other_stake = epoch['coord0_other_stake']
        total_stake = epoch['coord0_total_stake']
        effective_stake = epoch['coord0_effective_stake']

        # Emissions
        coordinator_emission = epoch['coord0_coordinator_emissions']
        delegator_emission = epoch['coord0_delegator_emissions']
        total_emission = coordinator_emission + delegator_emission

        # Fund balances
        total_balance = epoch['coord0_fund_balance']
        crunch_balance = epoch['coord0_crunch_balance']
        coordinator_balance = epoch['coord0_coordinator_balance']
        delegator_balance = epoch['coord0_delegator_balance']

        # Drains and APRs
        drain = epoch['coord0_checkpoint_drains']
        coordinator_apr = epoch['coord0_coordinator_apr']
        delegator_apr = epoch['coord0_delegator_apr']

        # Previous epoch
        if epoch_idx > 0:
            prev = df.iloc[epoch_idx - 1]
            prev_total_balance = prev['coord0_fund_balance']
            prev_crunch = prev['coord0_crunch_balance']
            prev_coordinator = prev['coord0_coordinator_balance']
            prev_delegator = prev['coord0_delegator_balance']
            prev_self_stake = prev['coord0_self_stake']
            prev_other_stake = prev['coord0_other_stake']
        else:
            prev_total_balance = prev_crunch = prev_coordinator = prev_delegator = 0
            prev_self_stake = prev_other_stake = 0

        # Changes from previous epoch
        fund_change = total_balance - prev_total_balance
        crunch_change = crunch_balance - prev_crunch
        coordinator_change = coordinator_balance - prev_coordinator
        delegator_change = delegator_balance - prev_delegator
        self_stake_change = self_stake - prev_self_stake
        other_stake_change = other_stake - prev_other_stake

        # Lock breakdown
        coord_locked = coordinator_emission * COORDINATOR_LOCK_PCT
        deleg_locked = delegator_emission * DELEGATOR_LOCK_PCT
        crunch_locked = total_emission * (crunch_pct / 100) * CRUNCH_LOCK_PCT
        total_locked = coord_locked + deleg_locked + crunch_locked

        coord_immediate = coordinator_emission * (1 - COORDINATOR_LOCK_PCT)
        deleg_immediate = delegator_emission * (1 - DELEGATOR_LOCK_PCT)
        total_immediate = coord_immediate + deleg_immediate

        # Reconciliation analysis
        simple_expected_change = total_emission - drain
        locked_expected_change = total_locked - drain
        simple_deviation = fund_change - simple_expected_change
        locked_deviation = fund_change - locked_expected_change

        # APR calculations
        if self_stake > 0:
            calculated_coord_apr = (coordinator_emission / self_stake) * WEEKS_PER_YEAR * 100
            coord_apr_diff = abs(calculated_coord_apr - coordinator_apr)
        else:
            calculated_coord_apr = 0
            coord_apr_diff = 0

        if other_stake > 0:
            calculated_deleg_apr = (delegator_emission / other_stake) * WEEKS_PER_YEAR * 100
            deleg_apr_diff = abs(calculated_deleg_apr - delegator_apr)
        else:
            calculated_deleg_apr = 0
            deleg_apr_diff = 0

        # Cumulative totals
        cumulative_emissions = df.iloc[:epoch_idx+1]['coord0_coordinator_emissions'].sum() + df.iloc[:epoch_idx+1]['coord0_delegator_emissions'].sum()
        cumulative_drains = df.iloc[:epoch_idx+1]['coord0_checkpoint_drains'].sum()

        # Activity flags
        min_active_stake = getattr(engine, 'min_active_stake', getattr(engine.pool, 'min_active_stake', 300000000))
        is_active = total_stake >= min_active_stake
        has_checkpoints = drain > 0
        in_season = 40 <= epoch_num <= 50

        # Build record
        record = {
            'epoch': epoch_num,
            'week': epoch['week'],
            'season': epoch['season'],
            'phase': phase_name,
            'is_active': is_active,
            'has_checkpoints': has_checkpoints,
            'in_season': in_season,
            'self_stake': self_stake,
            'other_stake': other_stake,
            'total_stake': total_stake,
            'effective_stake': effective_stake,
            'self_stake_change': self_stake_change,
            'other_stake_change': other_stake_change,
            'coordinator_emission': coordinator_emission,
            'delegator_emission': delegator_emission,
            'total_emission': total_emission,
            'cumulative_emissions': cumulative_emissions,
            'coord_locked': coord_locked,
            'deleg_locked': deleg_locked,
            'crunch_locked': crunch_locked,
            'total_locked': total_locked,
            'coord_immediate': coord_immediate,
            'deleg_immediate': deleg_immediate,
            'total_immediate': total_immediate,
            'total_balance': total_balance,
            'crunch_balance': crunch_balance,
            'coordinator_balance': coordinator_balance,
            'delegator_balance': delegator_balance,
            'prev_total_balance': prev_total_balance,
            'fund_change': fund_change,
            'crunch_change': crunch_change,
            'coordinator_change': coordinator_change,
            'delegator_change': delegator_change,
            'drain': drain,
            'cumulative_drains': cumulative_drains,
            'simple_expected_change': simple_expected_change,
            'locked_expected_change': locked_expected_change,
            'simple_deviation': simple_deviation,
            'locked_deviation': locked_deviation,
            'coordinator_apr': coordinator_apr,
            'delegator_apr': delegator_apr,
            'calculated_coord_apr': calculated_coord_apr,
            'calculated_deleg_apr': calculated_deleg_apr,
            'coord_apr_diff': coord_apr_diff,
            'deleg_apr_diff': deleg_apr_diff,
        }

        records.append(record)

    # Create dataframe
    data = pd.DataFrame(records)

    print(f"\nUltra-detailed dataset built: {len(data)} epochs")
    print(f"Metrics tracked: {len(data.columns)} per epoch")
    print(f"\nPhase distribution:")
    print(data['phase'].value_counts().sort_index())

    # Create output directory
    output_dir = Path(__file__).parent.parent / 'output' / 'dashboards'
    output_dir.mkdir(parents=True, exist_ok=True)

    # ========================================================================
    # Dashboard 1: Complete Journey Overview
    # ========================================================================
    print("\n" + "="*100)
    print("Generating Dashboard 1: Complete Journey Overview")
    print("="*100)

    fig = plt.figure(figsize=(26, 18))
    fig.suptitle(f'{coord_name} - Complete 60 Epoch Journey', fontsize=22, fontweight='bold', y=0.995)

    gs = fig.add_gridspec(7, 3, hspace=0.35, wspace=0.3)

    # Row 1: Stake Evolution
    ax1 = fig.add_subplot(gs[0, :])
    add_phase_backgrounds(ax1, data)
    ax1.fill_between(data['epoch'], 0, data['self_stake'], alpha=0.6,
                    color=COLORS['self_stake'], label='Self Stake')
    ax1.fill_between(data['epoch'], data['self_stake'], data['self_stake'] + data['other_stake'],
                    alpha=0.6, color=COLORS['other_stake'], label='Delegated Stake')
    ax1.plot(data['epoch'], data['effective_stake'], 'k-', linewidth=3,
            label='Effective Stake', marker='o', markersize=3)
    min_active_stake = getattr(engine, 'min_active_stake', getattr(engine.pool, 'min_active_stake', 300000000))
    ax1.axhline(y=min_active_stake, color='red', linestyle='--',
               linewidth=2, alpha=0.7, label=f'Min Active Stake ({min_active_stake/1e6:.0f}M)')
    ax1.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax1.set_ylabel('Stake (CRNCH)', fontsize=12, fontweight='bold')
    ax1.set_title('Stake Composition Evolution - Activation at Epoch 6', fontsize=14, fontweight='bold')
    ax1.legend(loc='upper left', fontsize=10)
    ax1.grid(True, alpha=0.3)
    ax1.set_xlim(0, 61)

    # Row 2: Emissions Timeline
    ax2 = fig.add_subplot(gs[1, :])
    add_phase_backgrounds(ax2, data)
    ax2.bar(data['epoch'], data['coordinator_emission'], alpha=0.7,
           color=COLORS['coordinator'], label='Coordinator Emission', width=0.8)
    ax2.bar(data['epoch'], data['delegator_emission'], bottom=data['coordinator_emission'],
           alpha=0.7, color=COLORS['delegator'], label='Delegator Emission', width=0.8)
    ax2.plot(data['epoch'], data['total_emission'], 'k-', linewidth=2.5,
            marker='o', markersize=4, label='Total Emission')
    ax2.axvline(x=40, color=COLORS['season'], linestyle='--', linewidth=2, alpha=0.8, label='Season Start')
    ax2.axvline(x=50, color=COLORS['season'], linestyle='--', linewidth=2, alpha=0.8, label='Season End')
    ax2.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax2.set_ylabel('Emissions (CRNCH)', fontsize=12, fontweight='bold')
    ax2.set_title('Emission Distribution - Season Boost Visible at Epochs 40-50', fontsize=14, fontweight='bold')
    ax2.legend(loc='upper left', fontsize=10)
    ax2.grid(True, alpha=0.3)
    ax2.set_xlim(0, 61)

    # Row 3: Fund Balance Evolution
    ax3 = fig.add_subplot(gs[2, :])
    add_phase_backgrounds(ax3, data)
    ax3.plot(data['epoch'], data['total_balance'], linewidth=3.5,
            color=COLORS['total'], label='Total Balance', marker='o', markersize=4)
    ax3.plot(data['epoch'], data['crunch_balance'], linewidth=2.5,
            color=COLORS['crunch'], label='Crunch Fund', marker='s', markersize=3)
    ax3.plot(data['epoch'], data['coordinator_balance'], linewidth=2.5,
            color=COLORS['coordinator'], label='Coordinator Fund', marker='^', markersize=3)
    ax3.plot(data['epoch'], data['delegator_balance'], linewidth=2.5,
            color=COLORS['delegator'], label='Delegator Fund', marker='v', markersize=3)
    ax3.axvline(x=14, color='purple', linestyle='--', linewidth=2, alpha=0.7, label='Checkpoints Start')
    ax3.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax3.set_ylabel('Fund Balance (CRNCH)', fontsize=12, fontweight='bold')
    ax3.set_title('Fund Balance Growth - Accumulation then Equilibrium', fontsize=14, fontweight='bold')
    ax3.legend(loc='upper left', fontsize=10)
    ax3.grid(True, alpha=0.3)
    ax3.set_xlim(0, 61)

    # Row 4: Checkpoint Drains
    ax4 = fig.add_subplot(gs[3, :])
    add_phase_backgrounds(ax4, data)
    drain_epochs = data[data['drain'] > 0]
    ax4.bar(drain_epochs['epoch'], drain_epochs['drain'], alpha=0.8,
           color=COLORS['drain'], label='Checkpoint Drains', width=0.8)
    ax4.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax4.set_ylabel('Drain Amount (CRNCH)', fontsize=12, fontweight='bold')
    ax4.set_title('Checkpoint Drains - Weekly After Epoch 14, Peak During Season', fontsize=14, fontweight='bold')
    ax4.legend(loc='upper left', fontsize=10)
    ax4.grid(True, alpha=0.3)
    ax4.set_xlim(0, 61)

    # Row 5: APR Evolution
    ax5 = fig.add_subplot(gs[4, :])
    add_phase_backgrounds(ax5, data)
    active_data = data[data['is_active']]
    ax5.plot(active_data['epoch'], active_data['coordinator_apr'], linewidth=3,
            color=COLORS['coordinator'], label='Coordinator APR', marker='o', markersize=4)
    ax5.plot(active_data['epoch'], active_data['delegator_apr'], linewidth=3,
            color=COLORS['delegator'], label='Delegator APR', marker='s', markersize=4)
    ax5.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax5.set_ylabel('APR %', fontsize=12, fontweight='bold')
    ax5.set_title('APR Evolution - Static Stake with Varying Emissions', fontsize=14, fontweight='bold')
    ax5.legend(loc='upper left', fontsize=10)
    ax5.grid(True, alpha=0.3)
    ax5.set_xlim(0, 61)

    # Row 6: Locked vs Immediate Distribution
    ax6 = fig.add_subplot(gs[5, :])
    add_phase_backgrounds(ax6, data)
    ax6.bar(data['epoch'], data['total_locked'], alpha=0.7,
           color=COLORS['locked'], label='Locked (Added to Funds)', width=0.8)
    ax6.bar(data['epoch'], data['total_immediate'], bottom=data['total_locked'],
           alpha=0.7, color=COLORS['immediate'], label='Immediate (Distributed)', width=0.8)
    ax6.plot(data['epoch'], data['total_emission'], 'k--', linewidth=2,
            marker='o', markersize=3, label='Total Emission')
    ax6.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax6.set_ylabel('Emission Amount (CRNCH)', fontsize=12, fontweight='bold')
    ax6.set_title('Locked vs Immediate Emissions - Why Fund Balance ≠ Total Emissions', fontsize=14, fontweight='bold')
    ax6.legend(loc='upper left', fontsize=10)
    ax6.grid(True, alpha=0.3)
    ax6.set_xlim(0, 61)

    # Row 7: Cumulative Analysis
    ax7 = fig.add_subplot(gs[6, :])
    add_phase_backgrounds(ax7, data)
    ax7.plot(data['epoch'], data['cumulative_emissions'], linewidth=3,
            color=COLORS['emission'], label='Cumulative Emissions', marker='o', markersize=3)
    ax7.plot(data['epoch'], data['cumulative_drains'], linewidth=3,
            color=COLORS['drain'], label='Cumulative Drains', marker='s', markersize=3)
    ax7.plot(data['epoch'], data['total_balance'], linewidth=3,
            color=COLORS['total'], label='Current Fund Balance', marker='^', markersize=3)
    ax7.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax7.set_ylabel('Cumulative Amount (CRNCH)', fontsize=12, fontweight='bold')
    ax7.set_title('Cumulative Analysis - Lifetime Totals vs Current Balance', fontsize=14, fontweight='bold')
    ax7.legend(loc='upper left', fontsize=10)
    ax7.grid(True, alpha=0.3)
    ax7.set_xlim(0, 61)

    plt.tight_layout()

    output_file = output_dir / 'single_coordinator_full_journey.png'
    fig.savefig(output_file, dpi=150, bbox_inches='tight')
    print(f"✓ Full journey dashboard saved to: {output_file}")
    plt.close()

    # ========================================================================
    # Dashboard 2: Fund Reconciliation Deep Dive
    # ========================================================================
    print("\n" + "="*100)
    print("Generating Dashboard 2: Fund Reconciliation")
    print("="*100)

    fig = plt.figure(figsize=(26, 14))
    fig.suptitle('Fund Reconciliation Analysis - Locked vs Simple Formula', fontsize=22, fontweight='bold')

    gs = fig.add_gridspec(3, 2, hspace=0.3, wspace=0.3)

    # Fund Change Comparison
    ax1 = fig.add_subplot(gs[0, :])
    add_phase_backgrounds(ax1, data)
    ax1.plot(data['epoch'], data['fund_change'], linewidth=3,
            color='blue', label='Actual Fund Change', marker='o', markersize=4)
    ax1.plot(data['epoch'], data['simple_expected_change'], linewidth=2.5,
            linestyle='--', color='red', label='Expected (Simple: Emissions - Drains)', alpha=0.7)
    ax1.plot(data['epoch'], data['locked_expected_change'], linewidth=2.5,
            linestyle='--', color='green', label='Expected (With Lock %)', alpha=0.7)
    ax1.axhline(y=0, color='black', linestyle='-', alpha=0.3)
    ax1.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax1.set_ylabel('Fund Change (CRNCH)', fontsize=12, fontweight='bold')
    ax1.set_title('Fund Balance Change per Epoch - Green Line Tracks Blue (Correct)', fontsize=14, fontweight='bold')
    ax1.legend(loc='upper left', fontsize=10)
    ax1.grid(True, alpha=0.3)
    ax1.set_xlim(0, 61)

    # Deviation Analysis - Simple
    ax2 = fig.add_subplot(gs[1, 0])
    add_phase_backgrounds(ax2, data)
    ax2.scatter(data['epoch'], data['simple_deviation'], alpha=0.7, s=50,
               color='red', label='Simple Formula Deviation', marker='x')
    ax2.axhline(y=0, color='black', linestyle='--', alpha=0.5)
    ax2.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax2.set_ylabel('Deviation (CRNCH)', fontsize=12, fontweight='bold')
    ax2.set_title('Simple Formula Error - Large Deviations Expected', fontsize=13, fontweight='bold')
    ax2.legend(loc='upper left', fontsize=10)
    ax2.grid(True, alpha=0.3)
    ax2.set_xlim(0, 61)

    # Deviation Analysis - Lock-Adjusted
    ax3 = fig.add_subplot(gs[1, 1])
    add_phase_backgrounds(ax3, data)
    ax3.scatter(data['epoch'], data['locked_deviation'], alpha=0.7, s=50,
               color='green', label='Lock-Adjusted Deviation', marker='o')
    ax3.axhline(y=0, color='black', linestyle='--', alpha=0.5)
    ax3.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax3.set_ylabel('Deviation (CRNCH)', fontsize=12, fontweight='bold')
    ax3.set_title('Lock-Adjusted Error - Much Smaller!', fontsize=13, fontweight='bold')
    ax3.legend(loc='upper left', fontsize=10)
    ax3.grid(True, alpha=0.3)
    ax3.set_xlim(0, 61)

    # Lock Breakdown by Fund
    ax4 = fig.add_subplot(gs[2, 0])
    add_phase_backgrounds(ax4, data)
    ax4.bar(data['epoch'], data['coord_locked'], alpha=0.7,
           color=COLORS['coordinator'], label=f'Coordinator Locked ({COORDINATOR_LOCK_PCT*100:.0f}%)', width=0.8)
    ax4.bar(data['epoch'], data['deleg_locked'], bottom=data['coord_locked'],
           alpha=0.7, color=COLORS['delegator'], label=f'Delegator Locked ({DELEGATOR_LOCK_PCT*100:.0f}%)', width=0.8)
    ax4.bar(data['epoch'], data['crunch_locked'],
           bottom=data['coord_locked'] + data['deleg_locked'],
           alpha=0.7, color=COLORS['crunch'], label=f'Crunch Locked ({CRUNCH_LOCK_PCT*100:.0f}%)', width=0.8)
    ax4.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax4.set_ylabel('Locked Amount (CRNCH)', fontsize=12, fontweight='bold')
    ax4.set_title('Locked Emissions by Fund Type', fontsize=13, fontweight='bold')
    ax4.legend(loc='upper left', fontsize=10)
    ax4.grid(True, alpha=0.3)
    ax4.set_xlim(0, 61)

    # Immediate Distribution
    ax5 = fig.add_subplot(gs[2, 1])
    add_phase_backgrounds(ax5, data)
    ax5.bar(data['epoch'], data['coord_immediate'], alpha=0.7,
           color=COLORS['coordinator'], label=f'Coordinator Immediate ({(1-COORDINATOR_LOCK_PCT)*100:.0f}%)', width=0.8)
    ax5.bar(data['epoch'], data['deleg_immediate'], bottom=data['coord_immediate'],
           alpha=0.7, color=COLORS['delegator'], label=f'Delegator Immediate ({(1-DELEGATOR_LOCK_PCT)*100:.0f}%)', width=0.8)
    ax5.set_xlabel('Epoch', fontsize=12, fontweight='bold')
    ax5.set_ylabel('Immediate Amount (CRNCH)', fontsize=12, fontweight='bold')
    ax5.set_title('Immediately Distributed Emissions (Never Enter Fund)', fontsize=13, fontweight='bold')
    ax5.legend(loc='upper left', fontsize=10)
    ax5.grid(True, alpha=0.3)
    ax5.set_xlim(0, 61)

    plt.tight_layout()

    output_file = output_dir / 'single_coordinator_reconciliation.png'
    fig.savefig(output_file, dpi=150, bbox_inches='tight')
    print(f"✓ Reconciliation dashboard saved to: {output_file}")
    plt.close()

    # ========================================================================
    # Dashboard 3: Phase-by-Phase Comparison
    # ========================================================================
    print("\n" + "="*100)
    print("Generating Dashboard 3: Phase-by-Phase Comparison")
    print("="*100)

    # Generate summary statistics by phase
    phase_summary = data.groupby('phase').agg({
        'epoch': 'count',
        'total_emission': ['sum', 'mean'],
        'drain': ['sum', 'mean'],
        'fund_change': ['sum', 'mean'],
        'coordinator_apr': 'mean',
        'delegator_apr': 'mean',
        'total_balance': 'last',
        'simple_deviation': lambda x: abs(x).mean(),
        'locked_deviation': lambda x: abs(x).mean()
    }).round(2)

    print("\nPhase Summary Statistics:")
    print(phase_summary)

    fig = plt.figure(figsize=(24, 12))
    fig.suptitle('Phase-by-Phase Detailed Comparison', fontsize=20, fontweight='bold')

    gs = fig.add_gridspec(2, 3, hspace=0.3, wspace=0.3)

    for idx, phase in enumerate(PHASES):
        row = idx // 3
        col = idx % 3

        ax = fig.add_subplot(gs[row, col])

        phase_data = data[(data['epoch'] >= phase['start']) & (data['epoch'] <= phase['end'])]

        if len(phase_data) > 0:
            ax.set_facecolor(phase['color'])

            # Plot key metrics
            ax2 = ax.twinx()

            ln1 = ax.plot(phase_data['epoch'], phase_data['total_emission'],
                         linewidth=2.5, color=COLORS['emission'], marker='o',
                         markersize=5, label='Emissions')
            ln2 = ax.plot(phase_data['epoch'], phase_data['drain'],
                         linewidth=2.5, color=COLORS['drain'], marker='s',
                         markersize=5, label='Drains')
            ln3 = ax2.plot(phase_data['epoch'], phase_data['total_balance'],
                          linewidth=2.5, color=COLORS['total'], marker='^',
                          markersize=5, label='Fund Balance', linestyle='--')

            ax.set_xlabel('Epoch', fontsize=11, fontweight='bold')
            ax.set_ylabel('Emissions/Drains', fontsize=11, fontweight='bold', color='black')
            ax2.set_ylabel('Fund Balance', fontsize=11, fontweight='bold', color=COLORS['total'])
            ax.set_title(f"{phase['name']} (Epochs {phase['start']}-{phase['end']})",
                        fontsize=12, fontweight='bold')

            # Combined legend
            lns = ln1 + ln2 + ln3
            labs = [l.get_label() for l in lns]
            ax.legend(lns, labs, loc='upper left', fontsize=9)

            ax.grid(True, alpha=0.3)
            ax.tick_params(axis='y', labelcolor='black')
            ax2.tick_params(axis='y', labelcolor=COLORS['total'])

    plt.tight_layout()

    output_file = output_dir / 'single_coordinator_phase_comparison.png'
    fig.savefig(output_file, dpi=150, bbox_inches='tight')
    print(f"✓ Phase comparison dashboard saved to: {output_file}")
    plt.close()

    # ========================================================================
    # Export Data
    # ========================================================================
    print("\n" + "="*100)
    print("Exporting Data")
    print("="*100)

    # Export complete dataset
    output_data_dir = Path(__file__).parent.parent / 'output'
    csv_file = output_data_dir / 'single_coordinator_detailed_data.csv'
    data.to_csv(csv_file, index=False)
    print(f"✓ Complete dataset exported to: {csv_file}")
    print(f"  Records: {len(data)}")
    print(f"  Metrics: {len(data.columns)}")

    # Export phase summary
    summary_file = output_data_dir / 'single_coordinator_phase_summary.csv'
    phase_summary.to_csv(summary_file)
    print(f"✓ Phase summary exported to: {summary_file}")

    # Print final state
    final = data.iloc[-1]

    print(f"\n{'='*100}")
    print(f"FINAL STATE (Epoch 60)")
    print(f"{'='*100}")
    print(f"\nStake:")
    print(f"  Self:        {final['self_stake']:>15,.0f} CRNCH")
    print(f"  Delegated:   {final['other_stake']:>15,.0f} CRNCH")
    print(f"  Effective:   {final['effective_stake']:>15,.0f} CRNCH")
    print(f"\nFund Balances:")
    print(f"  Total:       {final['total_balance']:>15,.0f} CRNCH")
    print(f"  Crunch:      {final['crunch_balance']:>15,.0f} CRNCH ({final['crunch_balance']/final['total_balance']*100:>5.1f}%)")
    print(f"  Coordinator: {final['coordinator_balance']:>15,.0f} CRNCH ({final['coordinator_balance']/final['total_balance']*100:>5.1f}%)")
    print(f"  Delegator:   {final['delegator_balance']:>15,.0f} CRNCH ({final['delegator_balance']/final['total_balance']*100:>5.1f}%)")
    print(f"\nLifetime Totals:")
    print(f"  Emissions:   {final['cumulative_emissions']:>15,.0f} CRNCH")
    print(f"  Drains:      {final['cumulative_drains']:>15,.0f} CRNCH")
    print(f"  Net:         {final['cumulative_emissions'] - final['cumulative_drains']:>15,.0f} CRNCH")
    print(f"\nCurrent APR:")
    print(f"  Coordinator: {final['coordinator_apr']:>15,.2f}%")
    print(f"  Delegator:   {final['delegator_apr']:>15,.2f}%")

    print(f"\n{'='*100}")
    print("✅ ALL DASHBOARDS AND DATA EXPORTS COMPLETE")
    print(f"{'='*100}")
    print(f"\nGenerated files:")
    print(f"  • {output_dir / 'single_coordinator_full_journey.png'}")
    print(f"  • {output_dir / 'single_coordinator_reconciliation.png'}")
    print(f"  • {output_dir / 'single_coordinator_phase_comparison.png'}")
    print(f"  • {csv_file}")
    print(f"  • {summary_file}")
    print()

if __name__ == '__main__':
    main()
