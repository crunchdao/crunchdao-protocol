"""
Plotting utilities for coordinator pool simulations.
"""
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from typing import List, Optional


def plot_simulation_results(
    df: pd.DataFrame,
    coordinator_names: Optional[List[str]] = None,
    title: str = "Coordinator Pool Simulation",
    figsize: tuple = (18, 12)
):
    """
    Plot comprehensive simulation results for any number of coordinators.

    Args:
        df: DataFrame with simulation results
        coordinator_names: Optional list of coordinator names (default: Coordinator 0, 1, 2...)
        title: Main figure title
        figsize: Figure size tuple
    """
    # Detect number of coordinators
    coord_cols = [col for col in df.columns if col.startswith('coord') and col.endswith('_total_stake')]
    n_coords = len(coord_cols)

    if coordinator_names is None:
        coordinator_names = [f'Coordinator {i}' for i in range(n_coords)]

    # Create color palette
    colors = plt.cm.tab10(np.linspace(0, 1, n_coords))

    # Create figure with subplots
    fig, axes = plt.subplots(3, 2, figsize=figsize)
    fig.suptitle(title, fontsize=16, fontweight='bold')

    # Plot 1: Total Stake Over Time
    ax1 = axes[0, 0]
    for i, name in enumerate(coordinator_names):
        ax1.plot(df['week'], df[f'coord{i}_total_stake'],
                label=name, linewidth=2, color=colors[i])
    ax1.set_xlabel('Week')
    ax1.set_ylabel('Total Stake')
    ax1.set_title('Total Stake Over Time')
    ax1.legend()
    ax1.grid(True, alpha=0.3)

    # Plot 2: Delegated Stake (from others)
    ax2 = axes[0, 1]
    for i, name in enumerate(coordinator_names):
        ax2.plot(df['week'], df[f'coord{i}_other_stake'],
                label=name, linewidth=2, color=colors[i])
    ax2.set_xlabel('Week')
    ax2.set_ylabel('Delegated Stake')
    ax2.set_title('Delegated Stake from Others')
    ax2.legend()
    ax2.grid(True, alpha=0.3)

    # Plot 3: Effective Stake
    ax3 = axes[1, 0]
    for i, name in enumerate(coordinator_names):
        ax3.plot(df['week'], df[f'coord{i}_effective_stake'],
                label=name, linewidth=2, color=colors[i])
    ax3.set_xlabel('Week')
    ax3.set_ylabel('Effective Stake')
    ax3.set_title('Effective Stake')
    ax3.legend()
    ax3.grid(True, alpha=0.3)

    # Plot 4: Fund Balances with Checkpoint Drains
    ax4 = axes[1, 1]
    for i, name in enumerate(coordinator_names):
        ax4.plot(df['week'], df[f'coord{i}_fund_balance'],
                label=name, linewidth=2, color=colors[i])

        # Add checkpoint drains if available
        if f'coord{i}_checkpoint_drains' in df.columns:
            drain_weeks = df[df[f'coord{i}_checkpoint_drains'] > 0]['week']
            drain_amounts = df[df[f'coord{i}_checkpoint_drains'] > 0][f'coord{i}_checkpoint_drains']
            if len(drain_weeks) > 0:
                ax4.scatter(drain_weeks, drain_amounts,
                           marker='v', s=100, color=colors[i], alpha=0.7,
                           edgecolors='black', linewidth=1.5, zorder=5)

    ax4.set_xlabel('Week')
    ax4.set_ylabel('Fund Balance')
    ax4.set_title('Fund Balances (▼ = Checkpoint Drains)')
    ax4.legend()
    ax4.grid(True, alpha=0.3)

    # Plot 5: Self vs Delegated Stake (Final)
    ax5 = axes[2, 0]
    x = np.arange(n_coords)
    width = 0.35
    self_stakes = [df[f'coord{i}_self_stake'].iloc[-1] for i in range(n_coords)]
    other_stakes = [df[f'coord{i}_other_stake'].iloc[-1] for i in range(n_coords)]

    ax5.bar(x - width/2, self_stakes, width, label='Self-Stake', alpha=0.8)
    ax5.bar(x + width/2, other_stakes, width, label='Delegations', alpha=0.8)
    ax5.set_xlabel('Coordinator')
    ax5.set_ylabel('Stake Amount')
    ax5.set_title('Final Stake Distribution')
    ax5.set_xticks(x)
    ax5.set_xticklabels(coordinator_names, rotation=15 if n_coords > 3 else 0, ha='right' if n_coords > 3 else 'center')
    ax5.legend()
    ax5.grid(True, alpha=0.3, axis='y')

    # Plot 6: Fund Breakdown (Final, Stacked)
    ax6 = axes[2, 1]
    crunch_balances = [df[f'coord{i}_fund_crunch_balance'].iloc[-1] for i in range(n_coords)]
    coord_balances = [df[f'coord{i}_fund_coordinator_balance'].iloc[-1] for i in range(n_coords)]
    delegator_balances = [df[f'coord{i}_fund_delegator_balance'].iloc[-1] for i in range(n_coords)]

    ax6.bar(x, crunch_balances, width*1.5, label='Crunch Fund', alpha=0.8)
    ax6.bar(x, coord_balances, width*1.5, bottom=crunch_balances, label='Coordinator Fund', alpha=0.8)
    bottom_coord = [c + d for c, d in zip(crunch_balances, coord_balances)]
    ax6.bar(x, delegator_balances, width*1.5, bottom=bottom_coord, label='Delegator Fund', alpha=0.8)
    ax6.set_xlabel('Coordinator')
    ax6.set_ylabel('Balance')
    ax6.set_title('Final Fund Breakdown (Stacked)')
    ax6.set_xticks(x)
    ax6.set_xticklabels(coordinator_names, rotation=15 if n_coords > 3 else 0, ha='right' if n_coords > 3 else 'center')
    ax6.legend()
    ax6.grid(True, alpha=0.3, axis='y')

    plt.tight_layout()
    return fig, axes


def plot_stake_composition(
    df: pd.DataFrame,
    coordinator_names: Optional[List[str]] = None,
    title: str = "Stake Composition Over Time",
    figsize: tuple = (16, 6)
):
    """
    Plot self-stake vs delegated stake composition for all coordinators.

    Args:
        df: DataFrame with simulation results
        coordinator_names: Optional list of coordinator names
        title: Figure title
        figsize: Figure size tuple
    """
    # Detect number of coordinators
    coord_cols = [col for col in df.columns if col.startswith('coord') and col.endswith('_total_stake')]
    n_coords = len(coord_cols)

    if coordinator_names is None:
        coordinator_names = [f'Coordinator {i}' for i in range(n_coords)]

    fig, axes = plt.subplots(1, n_coords, figsize=figsize, sharey=True)
    if n_coords == 1:
        axes = [axes]

    fig.suptitle(title, fontsize=14, fontweight='bold')

    for i, (ax, name) in enumerate(zip(axes, coordinator_names)):
        ax.fill_between(df['week'], 0, df[f'coord{i}_self_stake'],
                       label='Self-Stake', alpha=0.6)
        ax.fill_between(df['week'], df[f'coord{i}_self_stake'],
                       df[f'coord{i}_total_stake'],
                       label='Delegations', alpha=0.6)
        ax.set_xlabel('Week')
        if i == 0:
            ax.set_ylabel('Stake Amount')
        ax.set_title(name)
        ax.legend()
        ax.grid(True, alpha=0.3)

    plt.tight_layout()
    return fig, axes


def plot_comparative_metrics(
    df: pd.DataFrame,
    coordinator_names: Optional[List[str]] = None,
    title: str = "Comparative Coordinator Metrics",
    figsize: tuple = (16, 10)
):
    """
    Plot comparative metrics across coordinators.

    Args:
        df: DataFrame with simulation results
        coordinator_names: Optional list of coordinator names
        title: Figure title
        figsize: Figure size tuple
    """
    # Detect number of coordinators
    coord_cols = [col for col in df.columns if col.startswith('coord') and col.endswith('_total_stake')]
    n_coords = len(coord_cols)

    if coordinator_names is None:
        coordinator_names = [f'Coordinator {i}' for i in range(n_coords)]

    fig, axes = plt.subplots(2, 2, figsize=figsize)
    fig.suptitle(title, fontsize=14, fontweight='bold')

    colors = plt.cm.tab10(np.linspace(0, 1, n_coords))
    x = np.arange(n_coords)

    # Final metrics comparison
    ax1 = axes[0, 0]
    total_stakes = [df[f'coord{i}_total_stake'].iloc[-1] for i in range(n_coords)]
    effective_stakes = [df[f'coord{i}_effective_stake'].iloc[-1] for i in range(n_coords)]

    width = 0.35
    ax1.bar(x - width/2, total_stakes, width, label='Total Stake', alpha=0.8, color=colors)
    ax1.bar(x + width/2, effective_stakes, width, label='Effective Stake', alpha=0.8, color=colors, edgecolor='black', linewidth=1.5)
    ax1.set_ylabel('Stake Amount')
    ax1.set_title('Final Total vs Effective Stake')
    ax1.set_xticks(x)
    ax1.set_xticklabels(coordinator_names, rotation=15 if n_coords > 3 else 0, ha='right' if n_coords > 3 else 'center')
    ax1.legend()
    ax1.grid(True, alpha=0.3, axis='y')

    # Delegation ratio
    ax2 = axes[0, 1]
    delegation_ratios = []
    for i in range(n_coords):
        total = df[f'coord{i}_total_stake'].iloc[-1]
        self_stake = df[f'coord{i}_self_stake'].iloc[-1]
        if self_stake > 0:
            ratio = total / self_stake
        else:
            ratio = 0
        delegation_ratios.append(ratio)

    ax2.bar(x, delegation_ratios, color=colors, alpha=0.8)
    ax2.set_ylabel('Ratio (Total/Self)')
    ax2.set_title('Delegation Leverage (Total Stake / Self-Stake)')
    ax2.set_xticks(x)
    ax2.set_xticklabels(coordinator_names, rotation=15 if n_coords > 3 else 0, ha='right' if n_coords > 3 else 'center')
    ax2.axhline(y=1, color='r', linestyle='--', alpha=0.5, label='1x (no delegation)')
    ax2.legend()
    ax2.grid(True, alpha=0.3, axis='y')

    # Total rewards earned
    ax3 = axes[1, 0]
    total_funds = [df[f'coord{i}_fund_balance'].iloc[-1] for i in range(n_coords)]
    ax3.bar(x, total_funds, color=colors, alpha=0.8)
    ax3.set_ylabel('Total Balance')
    ax3.set_title('Total Accumulated Rewards')
    ax3.set_xticks(x)
    ax3.set_xticklabels(coordinator_names, rotation=15 if n_coords > 3 else 0, ha='right' if n_coords > 3 else 'center')
    ax3.grid(True, alpha=0.3, axis='y')

    # Growth rate (stake growth over time)
    ax4 = axes[1, 1]
    for i, name in enumerate(coordinator_names):
        # Calculate week-over-week growth
        stake_values = df[f'coord{i}_total_stake'].values
        # Skip zeros for growth calculation
        non_zero_idx = np.where(stake_values > 0)[0]
        if len(non_zero_idx) > 1:
            first_idx = non_zero_idx[0]
            growth_pct = ((stake_values[non_zero_idx] / stake_values[first_idx]) - 1) * 100
            ax4.plot(df['week'].iloc[non_zero_idx], growth_pct,
                    label=name, linewidth=2, color=colors[i])

    ax4.set_xlabel('Week')
    ax4.set_ylabel('Growth %')
    ax4.set_title('Stake Growth from Initial Activation')
    ax4.legend()
    ax4.grid(True, alpha=0.3)
    ax4.axhline(y=0, color='black', linestyle='-', alpha=0.3)

    plt.tight_layout()
    return fig, axes


def print_summary_stats(df: pd.DataFrame, coordinator_names: Optional[List[str]] = None):
    """
    Print summary statistics for all coordinators.

    Args:
        df: DataFrame with simulation results
        coordinator_names: Optional list of coordinator names
    """
    # Detect number of coordinators
    coord_cols = [col for col in df.columns if col.startswith('coord') and col.endswith('_total_stake')]
    n_coords = len(coord_cols)

    if coordinator_names is None:
        coordinator_names = [f'Coordinator {i}' for i in range(n_coords)]

    print("=" * 80)
    print("SIMULATION SUMMARY STATISTICS")
    print("=" * 80)
    print(f"\nTotal Epochs: {len(df)}")
    print(f"Total Weeks: {df['week'].iloc[-1]:.1f}")
    print(f"Number of Coordinators: {n_coords}")

    for i, name in enumerate(coordinator_names):
        print(f"\n{name}:")
        print(f"  Final Self-Stake:      {df[f'coord{i}_self_stake'].iloc[-1]:>15,}")
        print(f"  Final Delegations:     {df[f'coord{i}_other_stake'].iloc[-1]:>15,}")
        print(f"  Final Total Stake:     {df[f'coord{i}_total_stake'].iloc[-1]:>15,}")
        print(f"  Final Effective Stake: {df[f'coord{i}_effective_stake'].iloc[-1]:>15,}")

        # Calculate leverage
        self_stake = df[f'coord{i}_self_stake'].iloc[-1]
        total_stake = df[f'coord{i}_total_stake'].iloc[-1]
        leverage = total_stake / self_stake if self_stake > 0 else 0
        print(f"  Delegation Leverage:   {leverage:>15.2f}x")

        # Fund breakdown
        print(f"  Total Fund Balance:    {df[f'coord{i}_fund_balance'].iloc[-1]:>15,}")
        print(f"    - Crunch Fund:       {df[f'coord{i}_fund_crunch_balance'].iloc[-1]:>15,}")
        print(f"    - Coordinator Fund:  {df[f'coord{i}_fund_coordinator_balance'].iloc[-1]:>15,}")
        print(f"    - Delegator Fund:    {df[f'coord{i}_fund_delegator_balance'].iloc[-1]:>15,}")

        # Emission checkpoint statistics if available
        if f'coord{i}_cumulative_drains' in df.columns:
            cumulative_drains = df[f'coord{i}_cumulative_drains'].iloc[-1]
            num_checkpoints = (df[f'coord{i}_checkpoint_drains'] > 0).sum()
            print(f"  Emission Checkpoints:")
            print(f"    - Total Drains:      {cumulative_drains:>15,}")
            print(f"    - Checkpoints:       {num_checkpoints:>15}")
            if num_checkpoints > 0:
                avg_drain = cumulative_drains / num_checkpoints
                print(f"    - Avg Drain:         {avg_drain:>15,.0f}")

    print("=" * 80)


def plot_emission_checkpoints(
    df: pd.DataFrame,
    coordinator_names: Optional[List[str]] = None,
    title: str = "Emission Checkpoint Analysis",
    figsize: tuple = (16, 10)
):
    """
    Plot detailed emission checkpoint drain analysis for all coordinators.

    Args:
        df: DataFrame with simulation results
        coordinator_names: Optional list of coordinator names
        title: Figure title
        figsize: Figure size tuple
    """
    # Detect number of coordinators
    coord_cols = [col for col in df.columns if col.startswith('coord') and col.endswith('_checkpoint_drains')]
    n_coords = len(coord_cols)

    if n_coords == 0:
        print("No emission checkpoint data found in DataFrame")
        return None, None

    if coordinator_names is None:
        coordinator_names = [f'Coordinator {i}' for i in range(n_coords)]

    colors = plt.cm.tab10(np.linspace(0, 1, n_coords))

    fig, axes = plt.subplots(2, 2, figsize=figsize)
    fig.suptitle(title, fontsize=14, fontweight='bold')

    # Plot 1: Checkpoint Drains Over Time
    ax1 = axes[0, 0]
    for i, name in enumerate(coordinator_names):
        if f'coord{i}_checkpoint_drains' in df.columns:
            # Plot as stem plot for discrete events
            drain_data = df[f'coord{i}_checkpoint_drains']
            non_zero_weeks = df[drain_data > 0]['week']
            non_zero_drains = drain_data[drain_data > 0]

            if len(non_zero_weeks) > 0:
                ax1.scatter(non_zero_weeks, non_zero_drains,
                           label=name, s=80, color=colors[i], alpha=0.7,
                           edgecolors='black', linewidth=1)

    ax1.set_xlabel('Week')
    ax1.set_ylabel('Drain Amount')
    ax1.set_title('Emission Checkpoint Drains Over Time')
    ax1.legend()
    ax1.grid(True, alpha=0.3)

    # Plot 2: Cumulative Drains
    ax2 = axes[0, 1]
    for i, name in enumerate(coordinator_names):
        if f'coord{i}_cumulative_drains' in df.columns:
            ax2.plot(df['week'], df[f'coord{i}_cumulative_drains'],
                    label=name, linewidth=2, color=colors[i])

    ax2.set_xlabel('Week')
    ax2.set_ylabel('Cumulative Drains')
    ax2.set_title('Cumulative Emission Checkpoint Drains')
    ax2.legend()
    ax2.grid(True, alpha=0.3)

    # Plot 3: Crunch Balance vs Drains
    ax3 = axes[1, 0]
    for i, name in enumerate(coordinator_names):
        if f'coord{i}_fund_crunch_balance' in df.columns:
            ax3.plot(df['week'], df[f'coord{i}_fund_crunch_balance'],
                    label=f'{name} Balance', linewidth=2, color=colors[i], alpha=0.7)

            # Mark checkpoint drains
            if f'coord{i}_checkpoint_drains' in df.columns:
                drain_weeks = df[df[f'coord{i}_checkpoint_drains'] > 0]['week']
                drain_balances = df[df[f'coord{i}_checkpoint_drains'] > 0][f'coord{i}_fund_crunch_balance']
                if len(drain_weeks) > 0:
                    ax3.scatter(drain_weeks, drain_balances,
                               marker='v', s=100, color=colors[i],
                               edgecolors='black', linewidth=1.5, zorder=5)

    ax3.set_xlabel('Week')
    ax3.set_ylabel('Crunch Balance')
    ax3.set_title('Crunch Balance Over Time (▼ = Checkpoint)')
    ax3.legend()
    ax3.grid(True, alpha=0.3)

    # Plot 4: Total Drains by Coordinator (Bar Chart)
    ax4 = axes[1, 1]
    x = np.arange(n_coords)
    total_drains = []
    num_checkpoints = []

    for i in range(n_coords):
        if f'coord{i}_cumulative_drains' in df.columns:
            total_drains.append(df[f'coord{i}_cumulative_drains'].iloc[-1])
            num_checkpoints.append((df[f'coord{i}_checkpoint_drains'] > 0).sum())
        else:
            total_drains.append(0)
            num_checkpoints.append(0)

    ax4.bar(x, total_drains, color=colors, alpha=0.8)
    ax4.set_xlabel('Coordinator')
    ax4.set_ylabel('Total Drains')
    ax4.set_title('Total Emission Checkpoint Drains')
    ax4.set_xticks(x)
    ax4.set_xticklabels(coordinator_names, rotation=15 if n_coords > 3 else 0,
                       ha='right' if n_coords > 3 else 'center')
    ax4.grid(True, alpha=0.3, axis='y')

    # Add checkpoint counts as text on bars
    for i, (drain, count) in enumerate(zip(total_drains, num_checkpoints)):
        if drain > 0:
            ax4.text(i, drain, f'{count} checkpoints',
                    ha='center', va='bottom', fontsize=9)

    plt.tight_layout()
    return fig, axes
