#!/usr/bin/env python3
"""
Deep Audit Script - Comprehensive verification of all tokenomics calculations.

Uses formulas from docs/mathematical_formulas.md to verify:
- Effective stake calculations
- Emission distribution
- APR calculations
- Fund balance reconciliation
- Edge case handling

Run from modeling/ directory:
    python scripts/deep_audit.py
"""

import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))

from crunch_sim import SimulationEngine
import pandas as pd
import numpy as np
from typing import List, Dict, Tuple

# Constants from docs/mathematical_formulas.md
FRAC_64 = 1_000_000_000
WEEKS_PER_YEAR = 52
TOLERANCE_ABSOLUTE = 1.0  # Allow 1 token rounding error
TOLERANCE_PERCENT = 0.01  # Allow 0.01% APR difference

class AuditResult:
    def __init__(self, name: str):
        self.name = name
        self.passed = 0
        self.failed = 0
        self.warnings = 0
        self.issues = []

    def add_pass(self):
        self.passed += 1

    def add_fail(self, message: str, details: dict = None):
        self.failed += 1
        self.issues.append({
            'severity': 'FAIL',
            'message': message,
            'details': details or {}
        })

    def add_warning(self, message: str, details: dict = None):
        self.warnings += 1
        self.issues.append({
            'severity': 'WARN',
            'message': message,
            'details': details or {}
        })

    def print_summary(self):
        total = self.passed + self.failed + self.warnings
        print(f"\n{'='*80}")
        print(f"{self.name}")
        print(f"{'='*80}")
        print(f"Total Checks: {total}")
        print(f"✓ Passed:     {self.passed} ({self.passed/total*100 if total > 0 else 0:.1f}%)")
        print(f"✗ Failed:     {self.failed} ({self.failed/total*100 if total > 0 else 0:.1f}%)")
        print(f"⚠ Warnings:   {self.warnings} ({self.warnings/total*100 if total > 0 else 0:.1f}%)")

        if self.issues:
            print(f"\nIssues Found:")
            for i, issue in enumerate(self.issues[:10], 1):  # Show first 10
                print(f"\n{i}. [{issue['severity']}] {issue['message']}")
                if issue['details']:
                    for key, value in issue['details'].items():
                        print(f"   {key}: {value}")

            if len(self.issues) > 10:
                print(f"\n... and {len(self.issues) - 10} more issues")


def calculate_effective_stake(self_stake: int, delegated_stake: int, max_cap: int) -> int:
    """
    From docs/mathematical_formulas.md Section 1.1

    Formula: CES = min(CMES, DS + min(SS, DS))
    """
    matched_stake = delegated_stake + min(self_stake, delegated_stake)
    return min(matched_stake, max_cap)


def calculate_apr(emission: int, stake: int) -> float:
    """
    From docs/mathematical_formulas.md Section 4.2

    Formula: APR = (Emission / Stake) × 52 × 100

    IMPORTANT: Do NOT divide by FRAC_64 - emission and stake are already in normal units!
    """
    if stake == 0:
        return 0.0

    weekly_rate = emission / stake
    annual_rate = weekly_rate * WEEKS_PER_YEAR
    apr_pct = annual_rate * 100

    return apr_pct


def verify_effective_stake(df: pd.DataFrame, engine: SimulationEngine, max_effective_stake: int) -> AuditResult:
    """Verify effective stake calculations match formula."""
    result = AuditResult("EFFECTIVE STAKE VERIFICATION")

    num_coords = len(engine.coordinators)

    for epoch_idx in range(len(df)):
        epoch = df.iloc[epoch_idx]
        epoch_num = int(epoch['epoch'])

        for coord_idx in range(num_coords):
            self_stake = epoch[f'coord{coord_idx}_self_stake']
            other_stake = epoch[f'coord{coord_idx}_other_stake']
            reported_effective = epoch[f'coord{coord_idx}_effective_stake']

            # Calculate using formula from docs
            expected_effective = calculate_effective_stake(
                int(self_stake),
                int(other_stake),
                max_effective_stake
            )

            diff = abs(reported_effective - expected_effective)

            if diff < TOLERANCE_ABSOLUTE:
                result.add_pass()
            else:
                result.add_fail(
                    f"Epoch {epoch_num}, Coord {coord_idx}: Effective stake mismatch",
                    {
                        'self_stake': f"{self_stake:,.0f}",
                        'other_stake': f"{other_stake:,.0f}",
                        'expected_effective': f"{expected_effective:,.0f}",
                        'reported_effective': f"{reported_effective:,.0f}",
                        'difference': f"{diff:,.2f}"
                    }
                )

    return result


def verify_emission_distribution(df: pd.DataFrame, engine: SimulationEngine) -> AuditResult:
    """
    Verify emissions are distributed proportionally to effective stake.

    From docs/mathematical_formulas.md Section 2.2:
    Coordinator_Emission = Total_Epoch_Emission × (CES / TES)
    """
    result = AuditResult("EMISSION DISTRIBUTION VERIFICATION")

    num_coords = len(engine.coordinators)

    for epoch_idx in range(len(df)):
        epoch = df.iloc[epoch_idx]
        epoch_num = int(epoch['epoch'])

        # Calculate total effective stake and total emissions
        total_effective_stake = sum(
            epoch[f'coord{i}_effective_stake'] for i in range(num_coords)
        )

        total_emissions = sum(
            epoch[f'coord{i}_coordinator_emissions'] + epoch[f'coord{i}_delegator_emissions']
            for i in range(num_coords)
        )

        if total_effective_stake == 0:
            # Edge case: no active coordinators
            if total_emissions == 0:
                result.add_pass()
            else:
                result.add_warning(
                    f"Epoch {epoch_num}: Emissions without effective stake",
                    {'total_emissions': f"{total_emissions:,.0f}"}
                )
            continue

        for coord_idx in range(num_coords):
            effective_stake = epoch[f'coord{coord_idx}_effective_stake']
            coord_emission = epoch[f'coord{coord_idx}_coordinator_emissions']
            deleg_emission = epoch[f'coord{coord_idx}_delegator_emissions']
            actual_total_emission = coord_emission + deleg_emission

            # Calculate expected emission using formula
            expected_emission = (total_emissions * effective_stake) / total_effective_stake

            diff = abs(actual_total_emission - expected_emission)
            diff_pct = (diff / expected_emission * 100) if expected_emission > 0 else 0

            if diff_pct < 1.0:  # Allow 1% deviation
                result.add_pass()
            else:
                result.add_fail(
                    f"Epoch {epoch_num}, Coord {coord_idx}: Emission not proportional to stake",
                    {
                        'effective_stake': f"{effective_stake:,.0f} ({effective_stake/total_effective_stake*100:.2f}%)",
                        'expected_emission': f"{expected_emission:,.0f}",
                        'actual_emission': f"{actual_total_emission:,.0f}",
                        'difference': f"{diff:,.2f} ({diff_pct:.2f}%)"
                    }
                )

    return result


def verify_apr_calculations(df: pd.DataFrame, engine: SimulationEngine) -> AuditResult:
    """
    Verify APR calculations match formula.

    From docs/mathematical_formulas.md Section 4.2:
    APR = (Emission / Stake) × 52 × 100

    Common pitfall: Do NOT divide by FRAC_64 again!
    """
    result = AuditResult("APR CALCULATION VERIFICATION")

    num_coords = len(engine.coordinators)

    for epoch_idx in range(len(df)):
        epoch = df.iloc[epoch_idx]
        epoch_num = int(epoch['epoch'])

        for coord_idx in range(num_coords):
            # Coordinator APR
            self_stake = epoch[f'coord{coord_idx}_self_stake']
            coord_emission = epoch[f'coord{coord_idx}_coordinator_emissions']
            reported_coord_apr = epoch[f'coord{coord_idx}_coordinator_apr']

            if self_stake > 0:
                expected_coord_apr = calculate_apr(int(coord_emission), int(self_stake))
                diff = abs(reported_coord_apr - expected_coord_apr)

                if diff < TOLERANCE_PERCENT:
                    result.add_pass()
                else:
                    result.add_fail(
                        f"Epoch {epoch_num}, Coord {coord_idx}: Coordinator APR mismatch",
                        {
                            'stake': f"{self_stake:,.0f}",
                            'emission': f"{coord_emission:,.2f}",
                            'expected_apr': f"{expected_coord_apr:.2f}%",
                            'reported_apr': f"{reported_coord_apr:.2f}%",
                            'difference': f"{diff:.4f}%"
                        }
                    )
            else:
                # Zero stake should have zero APR
                if reported_coord_apr == 0:
                    result.add_pass()
                else:
                    result.add_fail(
                        f"Epoch {epoch_num}, Coord {coord_idx}: Non-zero APR with zero stake",
                        {'reported_apr': f"{reported_coord_apr:.2f}%"}
                    )

            # Delegator APR
            other_stake = epoch[f'coord{coord_idx}_other_stake']
            deleg_emission = epoch[f'coord{coord_idx}_delegator_emissions']
            reported_deleg_apr = epoch[f'coord{coord_idx}_delegator_apr']

            if other_stake > 0:
                expected_deleg_apr = calculate_apr(int(deleg_emission), int(other_stake))
                diff = abs(reported_deleg_apr - expected_deleg_apr)

                if diff < TOLERANCE_PERCENT:
                    result.add_pass()
                else:
                    result.add_fail(
                        f"Epoch {epoch_num}, Coord {coord_idx}: Delegator APR mismatch",
                        {
                            'stake': f"{other_stake:,.0f}",
                            'emission': f"{deleg_emission:,.2f}",
                            'expected_apr': f"{expected_deleg_apr:.2f}%",
                            'reported_apr': f"{reported_deleg_apr:.2f}%",
                            'difference': f"{diff:.4f}%"
                        }
                    )
            else:
                if reported_deleg_apr == 0:
                    result.add_pass()
                else:
                    result.add_fail(
                        f"Epoch {epoch_num}, Coord {coord_idx}: Non-zero delegator APR with zero stake",
                        {'reported_apr': f"{reported_deleg_apr:.2f}%"}
                    )

    return result


def verify_fund_reconciliation(df: pd.DataFrame, engine: SimulationEngine) -> AuditResult:
    """
    Verify fund balances reconcile with emissions and drains.

    From docs/mathematical_formulas.md Section 5.1:
    Fund_Balance(N) = Fund_Balance(N-1) + Emissions - Drains - Expired
    """
    result = AuditResult("FUND BALANCE RECONCILIATION")

    num_coords = len(engine.coordinators)

    for coord_idx in range(num_coords):
        coord_data = df[[
            'epoch',
            f'coord{coord_idx}_fund_balance',
            f'coord{coord_idx}_coordinator_emissions',
            f'coord{coord_idx}_delegator_emissions',
            f'coord{coord_idx}_checkpoint_drains'
        ]].copy()

        # Calculate lifetime totals
        total_emissions = (
            coord_data[f'coord{coord_idx}_coordinator_emissions'].sum() +
            coord_data[f'coord{coord_idx}_delegator_emissions'].sum()
        )
        total_drains = coord_data[f'coord{coord_idx}_checkpoint_drains'].sum()
        final_balance = coord_data[f'coord{coord_idx}_fund_balance'].iloc[-1]

        expected_balance = total_emissions - total_drains
        diff = abs(final_balance - expected_balance)

        if diff < TOLERANCE_ABSOLUTE:
            result.add_pass()
        else:
            result.add_fail(
                f"Coord {coord_idx}: Lifetime balance reconciliation failed",
                {
                    'total_emissions': f"{total_emissions:,.0f}",
                    'total_drains': f"{total_drains:,.0f}",
                    'expected_balance': f"{expected_balance:,.0f}",
                    'actual_balance': f"{final_balance:,.0f}",
                    'difference': f"{diff:,.2f}"
                }
            )

        # Check epoch-by-epoch changes
        for i in range(1, len(coord_data)):
            prev_balance = coord_data.iloc[i-1][f'coord{coord_idx}_fund_balance']
            curr_balance = coord_data.iloc[i][f'coord{coord_idx}_fund_balance']
            emission_this_epoch = (
                coord_data.iloc[i][f'coord{coord_idx}_coordinator_emissions'] +
                coord_data.iloc[i][f'coord{coord_idx}_delegator_emissions']
            )
            drain_this_epoch = coord_data.iloc[i][f'coord{coord_idx}_checkpoint_drains']

            expected_change = emission_this_epoch - drain_this_epoch
            actual_change = curr_balance - prev_balance

            diff = abs(actual_change - expected_change)

            if diff < TOLERANCE_ABSOLUTE:
                result.add_pass()
            else:
                result.add_fail(
                    f"Coord {coord_idx}, Epoch {coord_data.iloc[i]['epoch']}: Balance change mismatch",
                    {
                        'expected_change': f"{expected_change:,.2f}",
                        'actual_change': f"{actual_change:,.2f}",
                        'difference': f"{diff:,.2f}"
                    }
                )

    return result


def check_edge_cases(df: pd.DataFrame, engine: SimulationEngine) -> AuditResult:
    """
    Check for edge cases from docs/edge_cases.md.
    """
    result = AuditResult("EDGE CASE DETECTION")

    num_coords = len(engine.coordinators)

    # Edge case 1: Negative balances (should NEVER happen)
    for epoch_idx in range(len(df)):
        epoch = df.iloc[epoch_idx]
        epoch_num = int(epoch['epoch'])

        for coord_idx in range(num_coords):
            fund_balance = epoch[f'coord{coord_idx}_fund_balance']
            crunch_balance = epoch[f'coord{coord_idx}_fund_crunch_balance']
            coord_balance = epoch[f'coord{coord_idx}_fund_coordinator_balance']
            deleg_balance = epoch[f'coord{coord_idx}_fund_delegator_balance']

            if fund_balance < 0:
                result.add_fail(
                    f"Epoch {epoch_num}, Coord {coord_idx}: NEGATIVE TOTAL BALANCE",
                    {'balance': f"{fund_balance:,.2f}"}
                )
            elif crunch_balance < 0:
                result.add_fail(
                    f"Epoch {epoch_num}, Coord {coord_idx}: NEGATIVE CRUNCH BALANCE",
                    {'balance': f"{crunch_balance:,.2f}"}
                )
            elif coord_balance < 0:
                result.add_fail(
                    f"Epoch {epoch_num}, Coord {coord_idx}: NEGATIVE COORDINATOR BALANCE",
                    {'balance': f"{coord_balance:,.2f}"}
                )
            elif deleg_balance < 0:
                result.add_fail(
                    f"Epoch {epoch_num}, Coord {coord_idx}: NEGATIVE DELEGATOR BALANCE",
                    {'balance': f"{deleg_balance:,.2f}"}
                )
            else:
                result.add_pass()

    # Edge case 2: Emissions without stake
    for epoch_idx in range(len(df)):
        epoch = df.iloc[epoch_idx]
        epoch_num = int(epoch['epoch'])

        for coord_idx in range(num_coords):
            total_stake = epoch[f'coord{coord_idx}_total_stake']
            total_emission = (
                epoch[f'coord{coord_idx}_coordinator_emissions'] +
                epoch[f'coord{coord_idx}_delegator_emissions']
            )

            if total_stake == 0 and total_emission > 0:
                result.add_fail(
                    f"Epoch {epoch_num}, Coord {coord_idx}: Emissions without stake",
                    {
                        'stake': '0',
                        'emission': f"{total_emission:,.2f}"
                    }
                )
            else:
                result.add_pass()

    # Edge case 3: Extreme APRs (> 10,000%)
    for epoch_idx in range(len(df)):
        epoch = df.iloc[epoch_idx]
        epoch_num = int(epoch['epoch'])

        for coord_idx in range(num_coords):
            coord_apr = epoch[f'coord{coord_idx}_coordinator_apr']
            deleg_apr = epoch[f'coord{coord_idx}_delegator_apr']

            if coord_apr > 10000:
                result.add_warning(
                    f"Epoch {epoch_num}, Coord {coord_idx}: Extreme coordinator APR",
                    {'apr': f"{coord_apr:,.2f}%"}
                )
            else:
                result.add_pass()

            if deleg_apr > 10000:
                result.add_warning(
                    f"Epoch {epoch_num}, Coord {coord_idx}: Extreme delegator APR",
                    {'apr': f"{deleg_apr:,.2f}%"}
                )
            else:
                result.add_pass()

    # Edge case 4: Fund balance composition
    for epoch_idx in range(len(df)):
        epoch = df.iloc[epoch_idx]
        epoch_num = int(epoch['epoch'])

        for coord_idx in range(num_coords):
            total_balance = epoch[f'coord{coord_idx}_fund_balance']
            crunch_balance = epoch[f'coord{coord_idx}_fund_crunch_balance']
            coord_balance = epoch[f'coord{coord_idx}_fund_coordinator_balance']
            deleg_balance = epoch[f'coord{coord_idx}_fund_delegator_balance']

            calculated_total = crunch_balance + coord_balance + deleg_balance
            diff = abs(total_balance - calculated_total)

            if diff < TOLERANCE_ABSOLUTE:
                result.add_pass()
            else:
                result.add_fail(
                    f"Epoch {epoch_num}, Coord {coord_idx}: Fund composition error",
                    {
                        'reported_total': f"{total_balance:,.2f}",
                        'calculated_total': f"{calculated_total:,.2f}",
                        'difference': f"{diff:,.2f}"
                    }
                )

    return result


def main():
    print("="*80)
    print("DEEP AUDIT - Comprehensive Tokenomics Verification")
    print("="*80)
    print("\nUsing formulas from docs/mathematical_formulas.md")
    print("Checking edge cases from docs/edge_cases.md")
    print()

    # Load and run simulation
    print("Loading scenario: scenarios/multi_coordinator_edge_cases.yaml")
    engine = SimulationEngine(config_path='scenarios/multi_coordinator_edge_cases.yaml')
    engine.setup()

    print(f"Running simulation...")
    df = engine.run()

    num_coords = len(engine.coordinators)
    coord_names = [coord['name'] for coord in engine.coordinators]

    print(f"✓ Simulation complete: {len(df)} epochs, {num_coords} coordinators")
    print(f"  Max Effective Stake: {engine.max_effective_stake:,}")
    print(f"  Base Emission: {engine.base_emission:,}")

    # Run verification checks
    results = []

    print("\n" + "="*80)
    print("Running Verification Checks...")
    print("="*80)

    # 1. Effective Stake
    print("\n1. Verifying effective stake calculations...")
    results.append(verify_effective_stake(df, engine, engine.max_effective_stake))

    # 2. Emission Distribution
    print("2. Verifying emission distribution...")
    results.append(verify_emission_distribution(df, engine))

    # 3. APR Calculations
    print("3. Verifying APR calculations...")
    results.append(verify_apr_calculations(df, engine))

    # 4. Fund Reconciliation
    print("4. Verifying fund balance reconciliation...")
    results.append(verify_fund_reconciliation(df, engine))

    # 5. Edge Cases
    print("5. Checking for edge cases...")
    results.append(check_edge_cases(df, engine))

    # Print all results
    for r in results:
        r.print_summary()

    # Overall summary
    print("\n" + "="*80)
    print("OVERALL AUDIT SUMMARY")
    print("="*80)

    total_passed = sum(r.passed for r in results)
    total_failed = sum(r.failed for r in results)
    total_warnings = sum(r.warnings for r in results)
    total_checks = total_passed + total_failed + total_warnings

    print(f"\nTotal Checks:  {total_checks:,}")
    print(f"✓ Passed:      {total_passed:,} ({total_passed/total_checks*100:.1f}%)")
    print(f"✗ Failed:      {total_failed:,} ({total_failed/total_checks*100:.1f}%)")
    print(f"⚠ Warnings:    {total_warnings:,} ({total_warnings/total_checks*100:.1f}%)")

    if total_failed == 0 and total_warnings == 0:
        print("\n🎉 ALL CHECKS PASSED! Tokenomics calculations are correct.")
    elif total_failed == 0:
        print(f"\n✓ All checks passed with {total_warnings} warnings.")
    else:
        print(f"\n⚠️ AUDIT FAILED: {total_failed} checks failed!")
        print("\nReview the issues above for details.")

    print("\n" + "="*80)

    return 0 if total_failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
