# Edge Cases & Expected Behavior

**Source:** Crunch Tokenomics Design Document
**Purpose:** Catalog all edge cases with expected behavior and test status

---

## 1. Stake Edge Cases

### 1.1 Zero Self Stake

**Scenario:** Coordinator has 0 self stake but receives delegations

**Expected Behavior:**
- Effective stake = 0 (since min(SS, DS) = min(0, DS) = 0)
- Coordinator receives NO emissions
- Must meet `min_self_stake` to activate

**Formula:**
```
effective_stake = min(max_cap, DS + min(0, DS))
                = min(max_cap, DS + 0)
                = min(max_cap, DS)

But coordinator_active = self_stake >= min_self_stake
If not active → no emissions
```

**Test Status:** ⚠️ NEEDS TEST

**Scenario File:** `scenarios/edge_cases/zero_self_stake.yaml`

---

### 1.2 Zero Delegations

**Scenario:** Coordinator has only self stake, no delegators

**Expected Behavior:**
- Effective stake = `min(max_cap, 0 + min(SS, 0)) = 0`
- Coordinator receives NO emissions even with self stake
- MUST have delegations to be effective

**Formula:**
```
effective_stake = min(max_cap, DS + min(SS, DS))
                = min(max_cap, 0 + min(SS, 0))
                = 0
```

**Key Insight:** System requires BOTH self stake AND delegations!

**Test Status:** ✓ VERIFIED

---

### 1.3 Self Stake Exceeds Delegations

**Scenario:** `self_stake > delegated_stake`

**Example:** SS = 600k, DS = 400k

**Expected Behavior:**
```
effective_stake = min(max_cap, DS + min(SS, DS))
                = min(1M, 400k + min(600k, 400k))
                = min(1M, 400k + 400k)
                = 800k
```

Only 400k of the 600k self stake is "effective" - the extra 200k doesn't help.

**Test Status:** ✓ VERIFIED

---

### 1.4 Hit Maximum Effective Stake Cap

**Scenario:** `total_stake > max_effective_stake`

**Example:** SS = 500k, DS = 700k, Max = 1M

**Expected Behavior:**
```
uncapped = DS + min(SS, DS)
         = 700k + min(500k, 700k)
         = 700k + 500k
         = 1.2M

effective_stake = min(1M, 1.2M) = 1M (capped!)
```

The extra 200k stake doesn't increase emissions - coordinator is at cap.

**Test Status:** ✓ VERIFIED

**Implication:** Coordinators hitting cap should:
1. Launch new crunches to justify emissions
2. Not attract more stake (won't help)
3. Focus on checkpoint frequency

---

### 1.5 All Coordinators Hit Cap

**Scenario:** Every coordinator at `max_effective_stake`

**Example:** 3 coordinators, all at 1M effective stake

**Expected Behavior:**
```
Total_Effective_Stake = 1M + 1M + 1M = 3M

Each coordinator gets:
  emission_share = 1M / 3M = 33.33% of total emissions
```

Even if one has 5M total stake and another has 1M total stake - they both get the same emissions because both are capped at 1M effective.

**Test Status:** ⚠️ NEEDS TEST

**Scenario File:** `scenarios/edge_cases/all_coordinators_capped.yaml`

---

### 1.6 Losing Minimum Delegated Stake (Mid-Epoch)

**Scenario:** Coordinator falls below `min_delegated_stake` during active epoch

**Expected Behavior (from tokenomics doc):**
1. **All emissions to coordinator STOP immediately** (including season emissions)
2. **Active Crunches may continue** and run emission checkpoints
3. **No new Crunches can be activated**
4. Coordinator must regain `min_delegated_stake` to resume emissions

**Timeline:**
```
Epoch N: Delegations drop below minimum
  ↓
Epoch N+1: No new emissions
  ↓
Active crunches can still run checkpoints (draining existing funds)
  ↓
New crunches blocked until stake requirement met
```

**Test Status:** ⚠️ NEEDS TEST

**Scenario File:** `scenarios/edge_cases/lose_min_delegated_stake.yaml`

---

### 1.7 Stake Warmup Period

**Scenario:** Delegator stakes in epoch N

**Expected Behavior:**
- Stake is "locking" in epoch N (not active)
- Stake becomes "active" in epoch N+1
- First emissions received in epoch N+1

**Timeline:**
```
Epoch 10: Delegate 100k → status: "locking"
Epoch 11: Stake active → eligible for emissions
```

**Test Status:** ✓ VERIFIED

---

### 1.8 Stake Cooldown (None!)

**Scenario:** Delegator unstakes in epoch N

**Expected Behavior (from tokenomics doc):**
- **No cooldown period**
- Stake immediately drops out of reward mechanism
- Can be reallocated to another coordinator **in same epoch**

**Timeline:**
```
Epoch 10: Unstake from Coordinator A → immediate
Epoch 10: Stake to Coordinator B → status: "locking"
Epoch 11: Stake active on Coordinator B
```

**Key Property:** Fast reallocation but still subject to 1-epoch warmup on new coordinator.

**Test Status:** ⚠️ NEEDS TEST

---

## 2. Emission Edge Cases

### 2.1 Zero Total Effective Stake

**Scenario:** No coordinators meet minimum stake requirements

**Expected Behavior:**
- `total_effective_stake = 0`
- What happens to emissions?

**Possible Behaviors:**
1. **Emissions accumulate** in protocol reserve
2. **Emissions burn** (destroyed)
3. **Emissions roll over** to next epoch

**Current Status:** ❓ NEEDS CLARIFICATION

**Test Required:** Yes

---

### 2.2 Rounding Errors with Small Stakes

**Scenario:** Very small stakes (< 100 tokens)

**Example:** Self stake = 50, Delegated stake = 50, Total emission = 1M

**Expected Behavior:**
```
effective_stake = min(max, 50 + min(50, 50)) = 100

If total_effective_stake = 10M:
  share = 1M * (100 / 10M) = 0.00001M = 10 tokens
```

With integer division:
```python
share = (1_000_000 * 100) // 10_000_000 = 10
```

**Potential Issue:** Very small stakes might round to 0 emissions.

**Test Status:** ⚠️ NEEDS TEST

**Scenario File:** `scenarios/edge_cases/rounding_errors.yaml`

---

### 2.3 Emissions Without Active Stake

**Scenario:** Coordinator receives emissions but has no stake

**Expected Behavior:**
- Should NOT happen if validation works correctly
- If it does happen: **BUG** - flag for investigation

**Severity:** HIGH (indicates logic error)

**Test Status:** ⚠️ NEEDS VERIFICATION IN ALL SCENARIOS

---

### 2.4 Stake Without Emissions

**Scenario:** Coordinator has active stake but receives 0 emissions

**Possible Causes:**
1. Total epoch emission is 0 (no base + no season)
2. Coordinator fell below minimum delegated stake
3. All emissions went to other coordinators (rounding?)

**Expected Behavior:**
- Causes 1 & 2: Expected and correct
- Cause 3: Should not happen (verify proportionality)

**Test Status:** ⚠️ NEEDS VERIFICATION

---

## 3. Season Edge Cases

### 3.1 Season Start Mid-Epoch

**Scenario:** Season configured to start at epoch N

**Question:** Does season emission apply to:
- Epoch N (starting epoch), or
- Epoch N+1 (first full epoch after start)?

**Expected Behavior:** ❓ NEEDS CLARIFICATION

**Test Required:** Yes

**Scenario File:** `scenarios/edge_cases/season_start_boundary.yaml`

---

### 3.2 Season End Mid-Epoch

**Scenario:** Season ends at epoch M

**Question:** Does last season emission go to:
- Epoch M (ending epoch), or
- Epoch M-1 (last full epoch before end)?

**Expected Behavior:** ❓ NEEDS CLARIFICATION

---

### 3.3 Coordinator Not in Season

**Scenario:** Active coordinator excluded from season participant list

**Expected Behavior:**
- Gets base emissions only
- NO season boost
- Continues normal operation

**Test Status:** ✓ VERIFIED

---

### 3.4 Overlapping Seasons

**Scenario:** Two seasons configured with overlapping epochs

**Question:** Can a coordinator participate in both?

**Expected Behavior:**
- If allowed: Gets both season emissions (base + season1 + season2)
- If not allowed: Protocol should reject configuration

**Current Status:** ❓ NEEDS CLARIFICATION

---

## 4. Checkpoint Edge Cases

### 4.1 Multiple Checkpoints Same Epoch

**Scenario:** Coordinator creates 3 emission checkpoints in epoch N

**Expected Behavior (from tokenomics doc):**
- Cruncher, Data Provider, Compute Provider values are **averaged**
- Coordinator and Delegator distributions **not affected** (based on stake at epoch advance)

**Formula:**
```
avg_cruncher = (cp1.cruncher + cp2.cruncher + cp3.cruncher) / 3
avg_data = (cp1.data + cp2.data + cp3.data) / 3
avg_compute = (cp1.compute + cp2.compute + cp3.compute) / 3
```

**Test Status:** ⚠️ NEEDS TEST

**Scenario File:** `scenarios/edge_cases/multiple_checkpoints_same_epoch.yaml`

---

### 4.2 Insufficient Crunch Fund

**Scenario:** Checkpoint requests 100k but crunch fund only has 50k

**Possible Behaviors:**
1. **Distributes 50k** (partial fulfillment)
2. **Checkpoint fails** (transaction reverts)
3. **Queues for next epoch** (deficit tracking)

**Expected Behavior:** ❓ NEEDS CLARIFICATION

**Test Required:** Yes

**Scenario File:** `scenarios/edge_cases/insufficient_crunch_fund.yaml`

---

### 4.3 Checkpoint with Zero Participants

**Scenario:** Emission checkpoint created but no crunchers participated

**Expected Behavior:**
- Should fail validation
- Minimum 5 participants required (from tokenomics doc)
- If < 5 participants for 5 consecutive checkpoints → can be challenged

**Test Status:** ⚠️ NEEDS TEST

---

### 4.4 Checkpoint Below Minimum Points

**Scenario:** Top 10 participants have < 2000 Cruncher Points total

**Expected Behavior (from Crunch Challenging section):**
- Checkpoint can be challenged
- If 5 consecutive checkpoints below threshold → Crunch can be halted
- Coordinator Council reviews and may slash coordinator

**Test Status:** ⚠️ NEEDS TEST

---

## 5. Fund Balance Edge Cases

### 5.1 Negative Fund Balance

**Scenario:** Drains exceed available balance

**Expected Behavior:**
- Should NEVER happen
- If it does: **CRITICAL BUG**
- Protocol should prevent over-draining

**Test Status:** ✓ VERIFIED IN CHECKS (but test all scenarios)

---

### 5.2 Fund Expiry After 52 Weeks

**Scenario:** Emissions from epoch N still in fund at epoch N+53

**Expected Behavior (from tokenomics doc):**
- Funds expire after 52 weeks
- Expired amount removed from fund balance
- Prevents passive accumulation

**Formula:**
```
if (current_epoch - emission_epoch) > 52:
    fund_balance -= emission_from_that_epoch
```

**Question:** Where do expired funds go?
1. Burned?
2. Return to protocol reserve?
3. Lost forever?

**Current Status:** ❓ NEEDS CLARIFICATION

**Test Status:** ⚠️ NEEDS TEST

**Scenario File:** `scenarios/edge_cases/fund_expiry.yaml`

---

### 5.3 Coordinator Fund at 90% Lock

**Scenario:** Coordinator receives emission, 90% locked, 10% immediate

**Expected Behavior:**
```
emission = 100k
locked = 90k → added to coordinator fund
immediate = 10k → available now
```

**Test Status:** ⚠️ NEEDS VERIFICATION

---

### 5.4 Delegator Fund at 50% Lock

**Scenario:** Delegator emission split between locked and immediate

**Expected Behavior:**
```
emission = 100k
locked = 50k → added to delegator fund
immediate = 50k → available now
```

**Test Status:** ⚠️ NEEDS VERIFICATION

---

## 6. APR Edge Cases

### 6.1 Infinite APR (Zero Stake)

**Scenario:** Emissions > 0 but stake = 0

**Expected Behavior:**
- Should not happen (zero stake → zero emissions)
- If it does happen: APR calculation would divide by zero

**Protection:**
```python
if stake == 0:
    return 0.0  # or raise error
```

**Test Status:** ✓ HANDLED IN CODE

---

### 6.2 Extreme APR Values (> 10,000%)

**Scenario:** Very small stake with normal emissions

**Example:** Stake = 1000, Emission = 100k

```
APR = (100k / 1k) * 52 * 100 = 520,000%
```

**Expected Behavior:**
- Mathematically correct but economically unrealistic
- May indicate:
  1. Bootstrap phase (intended)
  2. Configuration error
  3. Stake withdrawal leaving minimal stake

**Test Status:** ⚠️ FLAG FOR REVIEW (not error, but unusual)

---

### 6.3 APR Calculation Precision

**Scenario:** APR uses floating point but emissions use integers

**Potential Issues:**
- Precision loss in display
- Rounding differences vs actual returns

**Best Practice:**
- Use integer arithmetic where possible
- Document precision limits

**Test Status:** ✓ VERIFIED

---

## 7. Points & Boosting Edge Cases

### 7.1 Normalized Points Score > 1.0

**Scenario:** Delegator has NPS = 1.5 (invalid)

**Expected Behavior:**
- Should be capped at 1.0
- Validation on input

**Protection:**
```python
nps = min(points_score, 1.0)  # Cap at maximum
```

**Test Status:** ⚠️ NEEDS VALIDATION

---

### 7.2 Negative Points

**Scenario:** Points < 0 (should be impossible)

**Expected Behavior:**
- Validation error
- Points must be >= 0

**Test Status:** ⚠️ NEEDS VALIDATION

---

## 8. Slashing Edge Cases

### 8.1 Coordinator Slashing

**Scenario:** Coordinator caught being fraudulent

**Expected Behavior (from tokenomics doc):**
1. **Points clawed back** from participants
2. **Coordinator slashed** (loses stake)
3. **Coordinator deactivated** (can't operate)
4. **Delegators also slashed** (shared risk)

**Open Questions:**
- What percentage is slashed?
- How are delegator slashes proportioned?
- Can coordinator ever return?

**Test Status:** ⚠️ NEEDS IMPLEMENTATION & TEST

---

### 8.2 Partial Slashing

**Scenario:** Minor violation vs major fraud

**Question:** Does protocol support different slashing percentages?
- Minor: 10% slash
- Major: 100% slash

**Current Status:** ❓ NEEDS CLARIFICATION

---

## 9. Time & Epoch Edge Cases

### 9.1 Epoch 0 / Genesis

**Scenario:** First epoch of protocol

**Expected Behavior:**
- No previous epoch to reference
- All stakes are "locking" (need warmup)
- No emissions in epoch 0?

**Test Status:** ⚠️ NEEDS TEST

---

### 9.2 Epoch Advance Failure

**Scenario:** Epoch advance transaction fails mid-execution

**Question:** Is advance atomic?
- If yes: Full rollback
- If no: Partial state changes (dangerous!)

**Expected:** Should be fully atomic

**Test Status:** ❓ NEEDS CLARIFICATION

---

## 10. Configuration Edge Cases

### 10.1 Invalid Emission Percentages

**Scenario:** Percentages don't add up correctly

**Example:** coordinator_pct + staker_pct + crunch_pct ≠ 100%

**Expected Behavior:**
- Validation error on configuration
- Reject invalid configs

**Constraints (from tokenomics doc):**
```
coordinator_pct: 0-40%
staker_pct: 20-40%
crunch_pct: 20-100%
```

**Note:** These DON'T have to add to 100% - they're % of their respective emission types!

**Test Status:** ⚠️ NEEDS CLARIFICATION ON VALIDATION

---

### 10.2 Extreme Lock Percentages

**Scenario:** Set lock percentage to 0% or 100%

**Expected Behavior:**
- 0%: All emissions immediate (no fund accumulation)
- 100%: All emissions locked (maximal checkpoint dependency)

**Both should be allowed per design.**

**Test Status:** ⚠️ NEEDS TEST

---

## Edge Case Testing Priority

### 🔴 High Priority (Implement First)

1. ✅ **All coordinators at cap** - Tests emission distribution edge case
2. ✅ **Multiple checkpoints same epoch** - Tests averaging logic
3. ✅ **Insufficient crunch fund** - Tests drain limits
4. ✅ **Lose min delegated stake** - Tests emission cutoff
5. ✅ **Fund expiry** - Tests 52-week cleanup

### 🟡 Medium Priority

6. ✅ **Zero total effective stake** - Clarify expected behavior
7. ✅ **Rounding errors** - Test small stake scenarios
8. ✅ **Season boundaries** - Test start/end epoch behavior
9. ✅ **Stake cooldown** - Verify no-cooldown reallocation
10. ✅ **Checkpoint validation** - Test min participants/points

### 🟢 Low Priority

11. ✅ **Extreme APRs** - Document as expected in bootstrap
12. ✅ **Points validation** - Add input validation
13. ✅ **Configuration validation** - Add percentage checks
14. ✅ **Genesis epoch** - Test epoch 0 behavior

---

## Testing Checklist

For each edge case:

- [ ] **Document Expected Behavior** - What should happen?
- [ ] **Create Test Scenario** - YAML config to reproduce
- [ ] **Write Test Case** - Automated test with assertions
- [ ] **Run & Verify** - Confirm actual matches expected
- [ ] **Add to CI** - Prevent regression

---

## Open Questions for Protocol Team

1. **Zero total effective stake:** Where do emissions go?
2. **Expired funds:** Burned, returned, or lost?
3. **Insufficient fund:** Partial distribution or failure?
4. **Season boundaries:** Inclusive or exclusive of start/end epochs?
5. **Slashing percentages:** Fixed or variable?
6. **Emission percentages:** Do they need to sum to 100%?
7. **Epoch advance:** Fully atomic?

---

**Last Updated:** December 20, 2025
**Version:** 1.0
**Based on:** Crunch Tokenomics Design Document
