# Audit Infrastructure Improvements

**Goal:** Create a comprehensive, self-validating tokenomics audit system that enables rapid testing, verification, and debugging of complex scenarios.

---

## 📚 1. Documentation Improvements

### 1.1 Mathematical Reference Documentation
**File:** `docs/mathematical_formulas.md`

Document all formulas with exact implementations:

```markdown
# Mathematical Formulas Reference

## Emission Distribution

### Total Epoch Emissions
total_epoch_emission = base_emission + season_emission

### Coordinator Share
coordinator_share = total_epoch_emission × (coordinator_effective_stake / total_effective_stake)

### Coordinator vs Delegator Split
coordinator_emission = coordinator_share × (self_stake / total_stake)
delegator_emission = coordinator_share × (other_stake / total_stake)

### Fund Distribution
crunch_fund += total_emission × (crunch_fund_pct / 100)
coordinator_fund += coordinator_emission × (coordinator_pct / 100)
delegator_fund += delegator_emission × (staker_pct / 100)

## APR Calculation

### Weekly Return Rate
weekly_rate = emission / stake

### Annualized Percentage Rate
APR = weekly_rate × 52 × 100

## Effective Stake

### Individual Coordinator
effective_stake = min(total_stake, max_effective_stake)

### Protocol Total
total_effective_stake = sum(all coordinator effective stakes)

## Emission Checkpoints (Drain Logic)

### Drain Amount
drain_amount = fund_balance × drain_ratio

### Individual Share
your_share = drain_amount × (your_active_stake / total_active_stake)

## Fund Expiry
if weeks_since_emission > 52:
    expired_amount = calculate_expired_portion()
    fund_balance -= expired_amount
```

### 1.2 Rust Implementation Guide
**File:** `docs/rust_implementation_reference.md`

Map Python simulation to actual Rust code:

```markdown
# Rust Implementation Reference

## Key Functions Mapping

| Python (Simulation) | Rust (Implementation) | Location |
|---------------------|----------------------|----------|
| `engine.pool.calculate_coordinator_effective_stake()` | `calculate_coordinator_effective_stake()` | `coordinator_pool.rs:1566` |
| `engine.pool.advance_epoch()` | `advance_epoch()` | `coordinator_pool.rs` |
| `calculate_epoch_rewards()` | `calculate_epoch_rewards()` | Rust implementation |

## Important Constants

- **FRAC_64:** 1_000_000_000 (9 decimal places)
- Used for fixed-point arithmetic in Rust
- Python must match this precision

## Data Structures

### CoordinatorEmissionConfig
- coordinator_pct: u64 (FRAC_64 basis)
- staker_pct: u64 (FRAC_64 basis)
- crunch_fund_pct: u64 (FRAC_64 basis)

### FundBudget
- crunch_balance: u64
- coordinator_balance: u64
- delegator_balance: u64
```

### 1.3 Known Edge Cases & Expected Behavior
**File:** `docs/edge_cases.md`

```markdown
# Edge Cases & Expected Behavior

## Stake Edge Cases

### Zero Self Stake
- **Input:** Coordinator with 0 self stake but has delegations
- **Expected:** No emissions (must meet min_activation_selfstake)
- **Actual:** [TEST NEEDED]

### Zero Delegations
- **Input:** Coordinator with only self stake
- **Expected:** Receives proportional emissions, all go to coordinator fund
- **Actual:** [VERIFIED ✓]

### Max Cap Hit
- **Input:** Total stake exceeds max_effective_stake
- **Expected:** effective_stake capped, emissions limited
- **Actual:** [VERIFIED ✓]

### All Coordinators Capped
- **Input:** All coordinators at max_effective_stake
- **Expected:** Emissions split equally despite different total stakes
- **Actual:** [TEST NEEDED]

## Emission Edge Cases

### Zero Total Effective Stake
- **Input:** No coordinators meet minimum stake
- **Expected:** Emissions accumulate / burn / roll over?
- **Actual:** [NEEDS CLARIFICATION]

### Rounding Errors
- **Input:** Very small stakes (< 100 tokens)
- **Expected:** May round to zero emissions
- **Actual:** [TEST NEEDED]

## Season Edge Cases

### Season Transition Mid-Epoch
- **Input:** Season starts/ends during epoch N
- **Expected:** Season applies to full epoch N or N+1?
- **Actual:** [NEEDS CLARIFICATION]

### Coordinator Not in Season
- **Input:** Active coordinator excluded from season list
- **Expected:** Gets base emissions only, no season boost
- **Actual:** [VERIFIED ✓]

## Checkpoint Edge Cases

### Multiple Checkpoints Same Epoch
- **Input:** 3 checkpoints created in epoch N
- **Expected:** Values averaged, funds drained once
- **Actual:** [NEEDS VERIFICATION]

### Insufficient Crunch Fund
- **Input:** Checkpoint requires 100k but fund has 50k
- **Expected:** Distributes 50k? Fails? Queues?
- **Actual:** [NEEDS CLARIFICATION]
```

---

## 🧪 2. Testing Infrastructure

### 2.1 Property-Based Testing
**File:** `tests/test_properties.py`

```python
"""
Property-based tests for invariants that must always hold.
"""
import hypothesis
from hypothesis import given, strategies as st

class TestInvariants:

    @given(st.integers(min_value=0, max_value=10_000_000))
    def test_emissions_never_exceed_base_plus_season(self, base_emission):
        """Total emissions should never exceed base + season emissions."""
        # Run simulation with random stakes
        # Assert: sum(all_coordinator_emissions) <= base + season

    @given(st.lists(st.integers(min_value=0, max_value=1_000_000), min_size=1, max_size=10))
    def test_fund_balance_always_reconciles(self, stakes):
        """Fund balance must equal emissions - drains."""
        # Run simulation
        # For each coordinator:
        # Assert: final_balance = sum(emissions) - sum(drains)

    def test_negative_balances_impossible(self):
        """No fund balance should ever be negative."""
        # Run many random scenarios
        # Assert: all balances >= 0

    def test_apr_matches_actual_returns(self):
        """Reported APR must match calculated APR from emissions/stake."""
        # For each epoch with stake:
        # Assert: abs(reported_apr - calculated_apr) < 0.01%
```

### 2.2 Reference Scenario Tests
**File:** `tests/test_reference_scenarios.py`

```python
"""
Test against known-good reference scenarios with expected outputs.
"""

class TestReferenceScenarios:

    def test_simple_single_coordinator_no_delegators(self):
        """
        Reference: Single coordinator, no delegators, 10 epochs.

        Expected outputs:
        - Epoch 1: 0 emissions (no stake)
        - Epoch 2: 1M emissions (100% to coordinator)
        - Epoch 10: Balance = 9M (9 epochs × 1M - drains)
        """
        expected = {
            'epoch_1_emissions': 0,
            'epoch_2_coordinator_emission': 1_000_000,
            'epoch_2_delegator_emission': 0,
            'epoch_10_balance': 9_000_000,  # Assuming no drains
        }

        # Run simulation
        # Compare actual vs expected

    def test_two_coordinators_equal_stake(self):
        """
        Reference: 2 coordinators, equal stake, no season.

        Expected:
        - Each gets 50% of base emission
        - APRs should be equal
        """
        # ...

    def test_season_doubling_effect(self):
        """
        Reference: 1 coordinator in season, 1 not in season.

        Expected:
        - In-season coordinator gets base + season emissions
        - Out-season coordinator gets base emissions only
        """
        # ...
```

### 2.3 Regression Tests
**File:** `tests/test_regression.py`

```python
"""
Regression tests to prevent bugs from reappearing.
"""

class TestRegressions:

    def test_apr_double_division_bug(self):
        """
        Regression for APR = rate * 52 * 100 / FRAC_64 bug.

        Before fix: APRs showed as 0.0000003%
        After fix: APRs show as 300%+
        """
        # Run simulation
        # Assert APRs are in reasonable range (> 1%)

    def test_effective_stake_vs_total_stake(self):
        """
        Regression: Emissions must use effective_stake, not total_stake.
        """
        # Coordinator with total_stake > max_effective_stake
        # Assert emissions based on capped effective_stake
```

---

## 🔧 3. Validation & Verification Tools

### 3.1 Automated Verification Script
**File:** `scripts/verify_simulation.py`

```python
#!/usr/bin/env python3
"""
Automated verification script - runs all checks on a simulation.
"""

def verify_simulation(scenario_path: str) -> Dict[str, bool]:
    """Run all verification checks."""

    checks = {
        'balance_composition': check_balance_composition,
        'coordinator_apr': check_coordinator_apr,
        'delegator_apr': check_delegator_apr,
        'fund_reconciliation': check_fund_reconciliation,
        'emission_proportionality': check_emission_proportionality,
        'no_negative_balances': check_no_negative_balances,
        'emission_conservation': check_emission_conservation,
    }

    results = {}
    for name, check_fn in checks.items():
        try:
            passed, details = check_fn(df, engine)
            results[name] = {'passed': passed, 'details': details}
        except Exception as e:
            results[name] = {'passed': False, 'error': str(e)}

    return results

# Usage:
# python scripts/verify_simulation.py scenarios/my_scenario.yaml
```

### 3.2 Differential Testing
**File:** `scripts/compare_versions.py`

```python
#!/usr/bin/env python3
"""
Compare outputs between different versions/implementations.
"""

def compare_rust_vs_python(scenario: str):
    """
    Run same scenario in both Rust and Python, compare outputs.
    """
    rust_output = run_rust_simulation(scenario)
    python_output = run_python_simulation(scenario)

    differences = []

    for epoch in range(len(rust_output)):
        for coord in range(num_coordinators):
            if abs(rust_output[epoch][coord] - python_output[epoch][coord]) > TOLERANCE:
                differences.append({
                    'epoch': epoch,
                    'coordinator': coord,
                    'rust': rust_output[epoch][coord],
                    'python': python_output[epoch][coord],
                })

    return differences
```

### 3.3 Invariant Checker
**File:** `scripts/check_invariants.py`

```python
#!/usr/bin/env python3
"""
Check protocol invariants at every epoch.
"""

INVARIANTS = [
    lambda df, epoch: df.loc[epoch, 'total_emissions'] <= BASE_EMISSION + SEASON_EMISSION,
    lambda df, epoch: all(df.loc[epoch, f'coord{i}_fund_balance'] >= 0 for i in range(3)),
    lambda df, epoch: sum(df.loc[epoch, f'coord{i}_total_emission'] for i in range(3)) == df.loc[epoch, 'protocol_total_emission'],
    # ... more invariants
]

def check_all_invariants(df: pd.DataFrame) -> List[str]:
    """Check all invariants for all epochs."""
    violations = []

    for epoch_idx in range(len(df)):
        for i, invariant in enumerate(INVARIANTS):
            if not invariant(df, epoch_idx):
                violations.append(f"Epoch {epoch_idx}: Invariant {i} violated")

    return violations
```

---

## 📊 4. Reference Data & Expected Values

### 4.1 Golden Test Data
**File:** `tests/golden/simple_scenario_expected.json`

```json
{
  "scenario": "simple_scenario.yaml",
  "description": "Single coordinator, constant stake, no season",
  "parameters": {
    "epochs": 10,
    "base_emission": 1000000,
    "coordinator_self_stake": 500000,
    "delegator_stake": 500000
  },
  "expected_outputs": {
    "epoch_1": {
      "coordinator_0": {
        "self_stake": 500000,
        "other_stake": 500000,
        "effective_stake": 1000000,
        "coordinator_emission": 500000,
        "delegator_emission": 500000,
        "coordinator_apr": 5200.0,
        "delegator_apr": 5200.0,
        "crunch_balance": 100000,
        "coordinator_balance": 200000,
        "delegator_balance": 250000
      }
    },
    "epoch_10": {
      "coordinator_0": {
        "total_fund_balance": 9000000
      }
    }
  }
}
```

### 4.2 Edge Case Library
**File:** `scenarios/edge_cases/`

Create scenarios for each edge case:
- `zero_self_stake.yaml`
- `all_coordinators_capped.yaml`
- `season_transition.yaml`
- `multiple_checkpoints_same_epoch.yaml`
- `insufficient_crunch_fund.yaml`
- `extreme_apr.yaml`
- `rounding_errors.yaml`

---

## 🛠️ 5. Development Workflow Improvements

### 5.1 Quick Test Script
**File:** `scripts/quick_test.sh`

```bash
#!/bin/bash
# Quick test - run basic verification on default scenario

set -e

echo "🧪 Running quick test suite..."

# 1. Run simple scenario
echo "  ✓ Running simple scenario..."
python -c "from crunch_sim import SimulationEngine; \
           engine = SimulationEngine(config_path='scenarios/simple_scenario.yaml'); \
           engine.setup(); \
           df = engine.run(); \
           print(f'Generated {len(df)} epochs')"

# 2. Check for negative balances
echo "  ✓ Checking for negative balances..."
python scripts/check_invariants.py scenarios/simple_scenario.yaml

# 3. Verify APR calculations
echo "  ✓ Verifying APR calculations..."
python scripts/verify_simulation.py scenarios/simple_scenario.yaml --check apr

# 4. Run property tests (fast mode)
echo "  ✓ Running property tests..."
pytest tests/test_properties.py -v --hypothesis-profile=fast

echo "✅ Quick test passed!"
```

### 5.2 Comprehensive Test Script
**File:** `scripts/full_audit.sh`

```bash
#!/bin/bash
# Full audit - run all scenarios and all checks

echo "🔍 Running full audit..."

for scenario in scenarios/*.yaml; do
    echo "Testing $scenario..."
    python scripts/verify_simulation.py "$scenario" --full
    python scripts/check_invariants.py "$scenario"
done

echo "Running regression tests..."
pytest tests/test_regression.py -v

echo "Running property tests..."
pytest tests/test_properties.py -v

echo "Running reference tests..."
pytest tests/test_reference_scenarios.py -v

echo "✅ Full audit complete!"
```

### 5.3 Debugging Helper
**File:** `scripts/debug_epoch.py`

```python
#!/usr/bin/env python3
"""
Debug a specific epoch in detail.
"""

def debug_epoch(scenario: str, epoch_num: int, coordinator_idx: int):
    """
    Print detailed breakdown of calculations for one epoch/coordinator.
    """

    print(f"{'='*80}")
    print(f"DEBUG EPOCH {epoch_num} - Coordinator {coordinator_idx}")
    print(f"{'='*80}")

    # Load and run simulation
    engine = SimulationEngine(config_path=scenario)
    engine.setup()
    df = engine.run()

    epoch = df[df['epoch'] == epoch_num].iloc[0]

    # Get raw data from pool
    pool = engine.pool
    event = pool.get_event(epoch_num - 1)

    print(f"\n1. STAKE INFORMATION")
    print(f"   Self Stake:           {epoch[f'coord{coordinator_idx}_self_stake']:>15,.0f}")
    print(f"   Other Stake:          {epoch[f'coord{coordinator_idx}_other_stake']:>15,.0f}")
    print(f"   Total Stake:          {epoch[f'coord{coordinator_idx}_total_stake']:>15,.0f}")
    print(f"   Effective Stake:      {epoch[f'coord{coordinator_idx}_effective_stake']:>15,.0f}")

    print(f"\n2. EMISSION CALCULATION")
    total_effective = sum(df[df['epoch'] == epoch_num][f'coord{i}_effective_stake'].iloc[0]
                          for i in range(len(engine.coordinators)))
    coord_share = epoch['total_epoch_emission'] * (epoch[f'coord{coordinator_idx}_effective_stake'] / total_effective)

    print(f"   Total Epoch Emission: {epoch['total_epoch_emission']:>15,.0f}")
    print(f"   Total Effective Stake:{total_effective:>15,.0f}")
    print(f"   This Coordinator %:   {(epoch[f'coord{coordinator_idx}_effective_stake']/total_effective)*100:>15.2f}%")
    print(f"   Coordinator Share:    {coord_share:>15,.0f}")

    print(f"\n3. EMISSIONS SPLIT")
    print(f"   Coordinator Emission: {epoch[f'coord{coordinator_idx}_coordinator_emissions']:>15,.2f}")
    print(f"   Delegator Emission:   {epoch[f'coord{coordinator_idx}_delegator_emissions']:>15,.2f}")

    print(f"\n4. APR CALCULATION")
    coord_apr = (epoch[f'coord{coordinator_idx}_coordinator_emissions'] /
                 epoch[f'coord{coordinator_idx}_self_stake']) * 52 * 100
    print(f"   Coordinator APR:      {coord_apr:>15.2f}%")
    print(f"   Reported APR:         {epoch[f'coord{coordinator_idx}_coordinator_apr']:>15.2f}%")
    print(f"   Difference:           {abs(coord_apr - epoch[f'coord{coordinator_idx}_coordinator_apr']):>15.4f}%")

# Usage:
# python scripts/debug_epoch.py scenarios/my_scenario.yaml 20 0
```

---

## 📚 6. Scenario Library Expansion

### 6.1 Organized Scenario Categories

```
scenarios/
├── basic/
│   ├── single_coordinator.yaml
│   ├── two_coordinators_equal.yaml
│   └── three_coordinators_varied.yaml
├── edge_cases/
│   ├── zero_self_stake.yaml
│   ├── max_cap_hit.yaml
│   ├── all_capped.yaml
│   └── extreme_apr.yaml
├── seasons/
│   ├── simple_season.yaml
│   ├── overlapping_seasons.yaml
│   └── season_transition.yaml
├── checkpoints/
│   ├── single_checkpoint.yaml
│   ├── multiple_checkpoints_same_epoch.yaml
│   └── insufficient_funds.yaml
├── stress_tests/
│   ├── 100_coordinators.yaml
│   ├── 1000_epochs.yaml
│   └── rapid_stake_changes.yaml
└── regression/
    ├── apr_bug_scenario.yaml
    └── emission_proportionality_bug.yaml
```

### 6.2 Scenario Documentation Template

Each scenario should have accompanying docs:

**File:** `scenarios/basic/single_coordinator.md`

```markdown
# Single Coordinator Scenario

## Purpose
Test basic emission flow with one active coordinator.

## Parameters
- Epochs: 10
- Coordinators: 1
- Initial self stake: 500,000 CRNCH
- Delegators: 2 × 250,000 CRNCH each
- Seasons: None

## Expected Behavior

### Epoch 1
- No emissions (stake not active yet)

### Epoch 2-10
- Coordinator receives 50% of emissions (500k)
- Each delegator receives 25% (250k each)
- APR: 5,200% (52 weeks × 100% return per week)

## Known Issues
None

## Related Test Cases
- `test_single_coordinator_baseline()`
- `test_apr_calculation_simple()`
```

---

## 🎯 7. Monitoring & Alerts

### 7.1 CI/CD Integration
**File:** `.github/workflows/audit.yml`

```yaml
name: Tokenomics Audit

on: [push, pull_request]

jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Setup Python
        uses: actions/setup-python@v2
        with:
          python-version: '3.11'

      - name: Install dependencies
        run: |
          pip install -r requirements.txt
          pip install pytest hypothesis

      - name: Run quick tests
        run: ./scripts/quick_test.sh

      - name: Run property tests
        run: pytest tests/test_properties.py -v

      - name: Run regression tests
        run: pytest tests/test_regression.py -v

      - name: Verify all scenarios
        run: |
          for scenario in scenarios/basic/*.yaml; do
            python scripts/verify_simulation.py "$scenario"
          done
```

---

## 📋 Implementation Checklist

### Phase 1: Documentation (Week 1)
- [ ] Create `docs/mathematical_formulas.md`
- [ ] Create `docs/rust_implementation_reference.md`
- [ ] Create `docs/edge_cases.md`
- [ ] Add formula comments to `engine.py`

### Phase 2: Testing Infrastructure (Week 2)
- [ ] Set up pytest framework
- [ ] Implement `tests/test_properties.py`
- [ ] Implement `tests/test_reference_scenarios.py`
- [ ] Implement `tests/test_regression.py`
- [ ] Create golden test data files

### Phase 3: Verification Tools (Week 3)
- [ ] Create `scripts/verify_simulation.py`
- [ ] Create `scripts/check_invariants.py`
- [ ] Create `scripts/debug_epoch.py`
- [ ] Create `scripts/compare_versions.py`

### Phase 4: Scenario Library (Week 4)
- [ ] Reorganize scenarios into categories
- [ ] Create edge case scenarios
- [ ] Document all scenarios
- [ ] Add expected outputs to scenarios

### Phase 5: Automation (Week 5)
- [ ] Create `scripts/quick_test.sh`
- [ ] Create `scripts/full_audit.sh`
- [ ] Set up CI/CD workflow
- [ ] Add pre-commit hooks

---

## 🚀 Quick Wins (Do These First)

1. **Mathematical formulas doc** - 2 hours
   - Document all formulas with actual Python/Rust code
   - Include FRAC_64 conversions

2. **Edge cases doc** - 3 hours
   - List all known edge cases
   - Mark which ones are tested, which need tests

3. **Quick test script** - 1 hour
   - Simple bash script to run basic verification
   - Catches 80% of bugs in 30 seconds

4. **Debug helper script** - 2 hours
   - Print detailed epoch breakdown
   - Essential for debugging calculation mismatches

5. **Golden test file** - 3 hours
   - Create one well-documented reference scenario
   - With exact expected outputs
   - Forms basis for all future tests

---

## 💡 Long-term Vision

The end goal is a system where:

1. **Any change** triggers automated verification
2. **Any scenario** can be tested against expected outputs in seconds
3. **Any bug** gets a regression test to prevent recurrence
4. **Any formula** is documented with implementation examples
5. **Any edge case** has a documented expected behavior

This transforms tokenomics development from "hope it works" to "mathematically verified."
