#!/usr/bin/env python3
"""
Run a CrunchDAO tokenomics simulation scenario.

Usage:
    python run_simulation.py <scenario_name>
    python run_simulation.py high_demand_5_coordinators
    python run_simulation.py single_coordinator_2year_baseline
"""

import sys
import time
from pathlib import Path

# Add current directory to path
sys.path.insert(0, str(Path(__file__).parent))

from crunch_sim import SimulationEngine


def run_scenario(scenario_name: str):
    """Run a simulation scenario and display results."""

    # Construct scenario path
    scenario_path = f"scenarios/{scenario_name}.yaml"

    if not Path(scenario_path).exists():
        print(f"❌ Error: Scenario file not found: {scenario_path}")
        print(f"\nAvailable scenarios:")
        scenarios_dir = Path("scenarios")
        if scenarios_dir.exists():
            for yaml_file in sorted(scenarios_dir.glob("*.yaml")):
                print(f"  - {yaml_file.stem}")
        sys.exit(1)

    print("╔════════════════════════════════════════════════════════════════╗")
    print("║              CRUNCHDAO TOKENOMICS SIMULATION                   ║")
    print("╚════════════════════════════════════════════════════════════════╝")
    print()

    # Initialize
    print(f"📋 Loading scenario: {scenario_name}")
    try:
        engine = SimulationEngine(config_path=scenario_path)
    except Exception as e:
        print(f"❌ Error loading scenario: {e}")
        sys.exit(1)

    print("⚙️  Setting up simulation...")
    try:
        engine.setup()
    except Exception as e:
        print(f"❌ Error during setup: {e}")
        sys.exit(1)

    print(f"✓ Configuration loaded:")
    print(f"  - Scenario: {scenario_name}")
    print(f"  - Total epochs: {engine.total_epochs}")
    print(f"  - Coordinators: {len(engine.coordinators)}")
    print(f"  - Staker groups: {len(engine.staker_groups)}")

    total_stakers = sum(group['count'] for group in engine.staker_groups)
    print(f"  - Total stakers: {total_stakers}")

    # Show coordinator names if available
    if engine.coordinators and 'name' in engine.coordinators[0]:
        print(f"\n  Coordinators:")
        for i, coord in enumerate(engine.coordinators):
            print(f"    {i}. {coord.get('name', f'Coordinator {i}')}")

    print()

    # Run simulation
    print("🚀 Running simulation...")
    start = time.time()

    try:
        df = engine.run()
    except Exception as e:
        elapsed = time.time() - start
        print(f"\n❌ Simulation failed after {elapsed:.2f}s: {e}")
        sys.exit(1)

    elapsed = time.time() - start

    print()
    print("╔════════════════════════════════════════════════════════════════╗")
    print("║                    SIMULATION COMPLETE ✓                       ║")
    print("╚════════════════════════════════════════════════════════════════╝")
    print()
    print(f"✓ Total epochs completed: {len(df)}")
    print(f"✓ Execution time: {elapsed:.3f}s")
    print(f"✓ Average time per epoch: {elapsed/len(df)*1000:.2f}ms")
    print()

    # Show final state
    print("📊 FINAL STAKE DISTRIBUTION")
    print("─" * 70)
    print(f"{'Coord':<8} {'Total Stake':<15} {'Effective':<15} {'Saturation':<12}")
    print("─" * 70)

    for i, coord in enumerate(engine.coordinators):
        idx = coord['index']
        self_del = engine.pool.get_self_delegation_state(idx)
        other_del = engine.pool.get_delegation_state(idx)
        total = self_del.total_delegation + other_del.total_delegation
        effective = engine.pool.calculate_coordinator_effective_stake(idx, engine.max_effective_stake)
        saturation = (total / engine.max_effective_stake * 100) if total > 0 else 0

        coord_name = coord.get('name', f'Coord {i}')[:20]
        print(f"{i:<8} {total/1_000_000:>12.2f}M {effective/1_000_000:>12.2f}M {saturation:>10.1f}%")

    print("─" * 70)
    print()

    # Key metrics from final epoch
    if len(df) > 0:
        final_epoch = df[df['epoch'] == len(df)].iloc[0]
        print(f"📈 FINAL EPOCH METRICS (Epoch {len(df)})")
        print("─" * 70)

        # Check which columns exist
        if 'total_stake' in df.columns:
            total_stake = final_epoch['total_stake']
            total_effective = final_epoch.get('total_effective_stake', 0)
            max_capacity = len(engine.coordinators) * engine.max_effective_stake

            print(f"Total Stake: {total_stake/1_000_000:.2f}M CRNCH")
            if total_effective > 0:
                print(f"Total Effective Stake: {total_effective/1_000_000:.2f}M CRNCH")
                print(f"Effective Stake Cap ({len(engine.coordinators)} × {engine.max_effective_stake/1_000_000:.0f}M): {max_capacity/1_000_000:.2f}M CRNCH")
                print(f"Oversaturation Ratio: {total_stake/total_effective:.2f}x")

        print("─" * 70)
        print()

    print(f"✅ SUCCESS: Simulation completed for '{scenario_name}'")
    print()

    # Save output location
    output_dir = Path(f"output/{scenario_name}")
    if output_dir.exists():
        print(f"📁 Output saved to: {output_dir}")

    return 0


def main():
    """Main entry point."""
    if len(sys.argv) < 2:
        print("Usage: python run_simulation.py <scenario_name>")
        print("\nExample:")
        print("  python run_simulation.py high_demand_5_coordinators")
        print("  python run_simulation.py single_coordinator_2year_baseline")
        print("\nAvailable scenarios:")
        scenarios_dir = Path("scenarios")
        if scenarios_dir.exists():
            for yaml_file in sorted(scenarios_dir.glob("*.yaml")):
                print(f"  - {yaml_file.stem}")
        sys.exit(1)

    scenario_name = sys.argv[1]

    # Remove .yaml extension if provided
    if scenario_name.endswith('.yaml'):
        scenario_name = scenario_name[:-5]

    sys.exit(run_scenario(scenario_name))


if __name__ == "__main__":
    main()
