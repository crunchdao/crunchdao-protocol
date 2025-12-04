#!/usr/bin/env python3
"""Test script to verify crunch_modeling installation."""

def test_import():
    """Test that the module can be imported."""
    try:
        from crunch_modeling import FundBudget, FundBudgetEvent
        print("✓ Import successful")
        return True
    except ImportError as e:
        print(f"✗ Import failed: {e}")
        return False

def test_basic_usage():
    """Test basic functionality."""
    from crunch_modeling import FundBudget

    try:
        # Create budget
        budget = FundBudget()
        print(f"✓ Created budget: {budget}")

        # Add emissions
        budget.add_emissions(1, 1_000_000, 500_000, 1_500_000)
        assert budget.crunch_balance == 1_000_000
        assert budget.coordinator_balance == 500_000
        assert budget.delegator_balance == 1_500_000
        print(f"✓ Add emissions works. Total: {budget.total_balance():,}")

        # Deduct balance
        budget.deduct_crunch_balance(600_000)
        assert budget.crunch_balance == 400_000
        print("✓ Deduct balance works")

        # Check event tracking
        event = budget.get_event(0)
        assert event.crunch_spent == 600_000
        assert event.crunch_unspent() == 400_000
        print("✓ Event tracking works")

        return True
    except Exception as e:
        print(f"✗ Basic usage test failed: {e}")
        import traceback
        traceback.print_exc()
        return False

def test_expiration():
    """Test expiration logic."""
    from crunch_modeling import FundBudget

    try:
        budget = FundBudget()

        # Fill 52 events
        for i in range(52):
            budget.add_emissions(i, 1_000_000, 0, 0)

        # Spend from oldest
        budget.deduct_crunch_balance(600_000)
        assert budget.crunch_balance == 52_000_000 - 600_000

        # Expire oldest
        budget.expire_old_emissions()
        budget.add_emissions(52, 1_000_000, 0, 0)

        # Should have removed only unspent portion (400K)
        expected = 52_000_000 - 600_000 - 400_000 + 1_000_000
        assert budget.crunch_balance == expected, f"Expected {expected}, got {budget.crunch_balance}"
        print("✓ Expiration logic works")

        return True
    except Exception as e:
        print(f"✗ Expiration test failed: {e}")
        import traceback
        traceback.print_exc()
        return False

def main():
    print("🧪 Testing crunch_modeling installation...\n")

    tests = [
        ("Import", test_import),
        ("Basic Usage", test_basic_usage),
        ("Expiration Logic", test_expiration),
    ]

    results = []
    for name, test_fn in tests:
        print(f"\nTest: {name}")
        print("-" * 40)
        results.append(test_fn())

    print("\n" + "=" * 40)
    passed = sum(results)
    total = len(results)
    print(f"Results: {passed}/{total} tests passed")

    if passed == total:
        print("✅ All tests passed! Installation is working correctly.")
        return 0
    else:
        print("❌ Some tests failed. Please check the errors above.")
        return 1

if __name__ == "__main__":
    import sys
    sys.exit(main())
