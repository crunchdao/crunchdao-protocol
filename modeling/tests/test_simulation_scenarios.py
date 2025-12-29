#!/usr/bin/env python3
"""
Comprehensive test suite for crunch_sim scenarios and notebook helpers.

This script validates that all scenarios can be loaded and run successfully
before committing changes or passing work to others.

Usage:
    python tests/test_simulation_scenarios.py

Or from project root:
    python -m pytest tests/test_simulation_scenarios.py -v
"""

import sys
from pathlib import Path
import yaml

# Add parent to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from crunch_sim import SimulationEngine
from crunch_sim.notebook_helpers import (
    initialize_scenario,
    run_and_extract_data,
    calculate_summary_statistics,
    create_kpi_summary_table,
    plot_global_metrics_dashboard,
    plot_coordinator_metrics_dashboard
)

# Color codes for output
GREEN = '\033[92m'
RED = '\033[91m'
YELLOW = '\033[93m'
RESET = '\033[0m'
BOLD = '\033[1m'


def test_pubkey_format():
    """Test that all scenario pubkeys are valid Base58 and correct length."""
    print(f"\n{BOLD}Testing Pubkey Formats{RESET}")
    print("=" * 80)

    scenarios_dir = Path(__file__).parent.parent / "scenarios"
    all_passed = True

    # Base58 alphabet (no 0, O, I, l to avoid confusion)
    base58_chars = set("123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz")

    for scenario_file in scenarios_dir.glob("*.yaml"):
        print(f"\n📄 {scenario_file.name}")

        with open(scenario_file, 'r') as f:
            config = yaml.safe_load(f)

        coordinators = config.get('coordinators', [])

        for i, coord in enumerate(coordinators):
            # Support both 'id' (new format) and 'pubkey' (legacy format)
            if 'id' in coord:
                from crunch_sim.pubkey_utils import simple_pubkey
                pubkey = simple_pubkey(coord['id'])
            else:
                pubkey = coord.get('pubkey', '')

            # Check length
            if len(pubkey) != 44:
                print(f"  {RED}✗{RESET} Coordinator {i}: Invalid length {len(pubkey)} (expected 44)")
                print(f"    Pubkey: \"{pubkey}\"")
                all_passed = False
                continue

            # Check Base58 characters
            invalid_chars = set(pubkey) - base58_chars
            if invalid_chars:
                print(f"  {RED}✗{RESET} Coordinator {i}: Invalid Base58 characters: {invalid_chars}")
                print(f"    Pubkey: \"{pubkey}\"")
                all_passed = False
                continue

            print(f"  {GREEN}✓{RESET} Coordinator {i}: Valid (44 chars, Base58)")

    if all_passed:
        print(f"\n{GREEN}{BOLD}✓ All pubkeys valid{RESET}")
    else:
        print(f"\n{RED}{BOLD}✗ Some pubkeys invalid{RESET}")

    return all_passed


def test_scenario_loading():
    """Test that all scenarios can be loaded without errors."""
    print(f"\n{BOLD}Testing Scenario Loading{RESET}")
    print("=" * 80)

    scenarios_dir = Path(__file__).parent.parent / "scenarios"
    all_passed = True

    for scenario_file in scenarios_dir.glob("*.yaml"):
        scenario_name = scenario_file.stem
        print(f"\n📄 {scenario_name}")

        try:
            engine = SimulationEngine(config_path=str(scenario_file))
            engine.setup()
            print(f"  {GREEN}✓{RESET} Loaded successfully")
            print(f"    - {len(engine.coordinators)} coordinators")
            print(f"    - {len(engine.staker_groups)} staker groups")
            print(f"    - {engine.total_epochs} epochs")
        except Exception as e:
            print(f"  {RED}✗{RESET} Failed to load: {e}")
            all_passed = False

    if all_passed:
        print(f"\n{GREEN}{BOLD}✓ All scenarios load successfully{RESET}")
    else:
        print(f"\n{RED}{BOLD}✗ Some scenarios failed to load{RESET}")

    return all_passed


def test_baseline_scenario_run():
    """Test that the baseline scenario can run end-to-end."""
    print(f"\n{BOLD}Testing Baseline Scenario Execution{RESET}")
    print("=" * 80)

    try:
        print("\n📊 Running single_coordinator_2year_baseline (10 epochs)...")

        # Load scenario
        scenario_file = Path(__file__).parent.parent / "scenarios" / "single_coordinator_2year_baseline.yaml"

        with open(scenario_file, 'r') as f:
            config = yaml.safe_load(f)

        # Modify to run only 10 epochs for speed
        config['protocol']['total_epochs'] = 10

        from crunch_sim import SimulationEngine
        engine = SimulationEngine(config_dict=config)
        engine.setup()

        print("  ✓ Setup complete")

        # Run simulation
        df = engine.run()

        print(f"  {GREEN}✓{RESET} Simulation complete: {len(df)} epochs")

        # Validate data
        assert len(df) == 10, f"Expected 10 epochs, got {len(df)}"
        assert 'epoch' in df.columns, "Missing 'epoch' column"
        assert 'total_emission' in df.columns, "Missing 'total_emission' column"

        print(f"  {GREEN}✓{RESET} Data validation passed")

        # Test summary statistics
        from crunch_sim.notebook_helpers import create_kpi_summary_table
        summary = create_kpi_summary_table(engine, df)

        assert len(summary) > 0, "Summary table is empty"
        print(f"  {GREEN}✓{RESET} Summary statistics generated")

        print(f"\n{GREEN}{BOLD}✓ Baseline scenario test passed{RESET}")
        return True

    except Exception as e:
        print(f"\n{RED}{BOLD}✗ Baseline scenario test failed: {e}{RESET}")
        import traceback
        traceback.print_exc()
        return False


def test_notebook_helpers():
    """Test that notebook helper functions work correctly."""
    print(f"\n{BOLD}Testing Notebook Helper Functions{RESET}")
    print("=" * 80)

    try:
        print("\n🔧 Testing initialize_scenario...")
        engine, output_dir = initialize_scenario("single_coordinator_2year_baseline")
        print(f"  {GREEN}✓{RESET} Initialize scenario works")

        print("\n🔧 Testing run_and_extract_data (10 epochs)...")
        # Limit to 10 epochs for speed
        engine.total_epochs = 10
        df = run_and_extract_data(engine)
        print(f"  {GREEN}✓{RESET} Run and extract data works ({len(df)} epochs)")

        print("\n🔧 Testing create_kpi_summary_table...")
        summary = create_kpi_summary_table(engine, df)
        assert len(summary) > 0
        print(f"  {GREEN}✓{RESET} KPI summary table works")

        print(f"\n{GREEN}{BOLD}✓ All notebook helpers work{RESET}")
        return True

    except Exception as e:
        print(f"\n{RED}{BOLD}✗ Notebook helper test failed: {e}{RESET}")
        import traceback
        traceback.print_exc()
        return False


def test_staker_strategies():
    """Test that all staker strategies can be instantiated."""
    print(f"\n{BOLD}Testing Staker Strategies{RESET}")
    print("=" * 80)

    strategies = [
        'APYOptimizer',
        'ActivityFollower',
        'LazyStaker',
        'Whale',
        'GradualBuilder',
        'Diversified',
        'FollowTheLeader',
        'SmartFollowTheLeader',
        'NewCoordinatorSupporter'
    ]

    all_passed = True

    for strategy_name in strategies:
        try:
            import importlib
            module = importlib.import_module('.strategies.staker', package='crunch_sim')
            strategy_class = getattr(module, strategy_name)

            # Instantiate with minimal params
            strategy = strategy_class(params={})

            print(f"  {GREEN}✓{RESET} {strategy_name}")
        except Exception as e:
            print(f"  {RED}✗{RESET} {strategy_name}: {e}")
            all_passed = False

    if all_passed:
        print(f"\n{GREEN}{BOLD}✓ All staker strategies valid{RESET}")
    else:
        print(f"\n{RED}{BOLD}✗ Some staker strategies invalid{RESET}")

    return all_passed


def main():
    """Run all tests."""
    print(f"\n{BOLD}{'=' * 80}")
    print("CRUNCH SIM VALIDATION TEST SUITE")
    print(f"{'=' * 80}{RESET}\n")

    results = {}

    # Run all tests
    results['pubkey_format'] = test_pubkey_format()
    results['scenario_loading'] = test_scenario_loading()
    results['baseline_run'] = test_baseline_scenario_run()
    results['notebook_helpers'] = test_notebook_helpers()
    results['staker_strategies'] = test_staker_strategies()

    # Summary
    print(f"\n{BOLD}{'=' * 80}")
    print("TEST SUMMARY")
    print(f"{'=' * 80}{RESET}\n")

    for test_name, passed in results.items():
        status = f"{GREEN}PASS{RESET}" if passed else f"{RED}FAIL{RESET}"
        print(f"  {test_name:30s} {status}")

    all_passed = all(results.values())

    if all_passed:
        print(f"\n{GREEN}{BOLD}✓ ALL TESTS PASSED{RESET}\n")
        return 0
    else:
        print(f"\n{RED}{BOLD}✗ SOME TESTS FAILED{RESET}\n")
        return 1


if __name__ == "__main__":
    sys.exit(main())
