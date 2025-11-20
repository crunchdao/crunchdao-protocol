# Pyth APY Calculation

This document explains how Annual Percentage Yield (APY) is calculated in the Pyth staking system.

## Introduction

### What is APY?

**Annual Percentage Yield (APY)** is a measure of the total return earned on an investment over one year, expressed as a percentage. In the context of staking, APY represents how much your staked tokens will grow over a year when rewards are continuously earned and reinvested.

APY differs from simple interest rate (APR) because it accounts for compound interest - when your rewards are automatically added to your stake and begin earning rewards themselves. The formula makes it easier to compare different staking opportunities by normalizing returns to an annual basis.

### APY in Pyth Staking

In the Pyth Network staking system, APY is used to show stakers how much they can expect to earn by:
- **Self-staking**: Pool operators staking their own PYTH tokens
- **Delegating**: Token holders delegating their PYTH to pool operators

The APY calculation in Pyth accounts for several important factors:

1. **Epoch-based rewards**: Pyth distributes rewards weekly (52 epochs per year)
2. **Pool capacity limits**: Each staking pool has a maximum capacity
3. **Delegation fees**: Pool operators can charge fees for managing delegated stakes
4. **Stake utilization**: How full the pool is affects the actual APY earned

The actual APY you receive may differ from the base yield rate because:
- If your stake exceeds pool capacity, only the eligible portion earns full rewards
- Delegators pay a fee to pool operators, reducing their net APY
- Over-subscribed pools distribute rewards proportionally among eligible stakes

This document breaks down the mathematical formulas and logic used to calculate accurate APY values for different staking scenarios.

## Constants

- **FRACTION_PRECISION**: 1,000,000 - Used as a scaling factor for fractional values to avoid floating point precision issues

## Core Functions

### 1. convertEpochYieldToApy

```typescript
export const convertEpochYieldToApy = (epochYield: bigint) => {
  return (Number(epochYield) * 52 * 100) / FRACTION_PRECISION;
};
```

**Purpose**: Converts epoch yield to annualized APY percentage.

**Calculation**:
- Takes the epoch yield (per epoch)
- Multiplies by 52 (number of weeks/epochs in a year)
- Multiplies by 100 (to convert to percentage)
- Divides by FRACTION_PRECISION (1,000,000) to scale back from the fractional representation

**Example**: If epochYield is 20,000 (representing 0.02 or 2% per epoch):
- APY = (20,000 * 52 * 100) / 1,000,000 = 104% annual yield

### 2. computeDelegatorRewardPercentage

```typescript
export const computeDelegatorRewardPercentage = (delegationFee: bigint) => {
  return 1 - Number(delegationFee) / FRACTION_PRECISION;
};
```

**Purpose**: Calculates what percentage of rewards delegators receive after delegation fees.

**Calculation**:
- Takes the delegation fee as a fraction (scaled by FRACTION_PRECISION)
- Divides by FRACTION_PRECISION to get the actual fee percentage
- Subtracts from 1 to get the delegator's share

**Example**: If delegationFee is 50,000 (representing 5%):
- Delegator reward percentage = 1 - 50,000/1,000,000 = 0.95 (95%)

### 3. calculateApy (Main Function)

This is the primary function that calculates APY for either self-stakers or delegators.

**Parameters**:
- `selfStake`: Amount staked by the pool operator
- `poolCapacity`: Maximum staking capacity of the pool
- `yieldRate`: The epoch yield rate
- `delegationFee`: Fee charged by pool operator
- `isSelf`: Boolean indicating if calculating for self-staker or delegator
- `poolUtilization`: (only for delegators) Current total stake in the pool

#### Step-by-Step Calculation

##### Common Setup (Both Self and Delegator):

1. **Calculate Eligible Self Stake**:
   ```typescript
   const eligibleSelfStake = selfStake > poolCapacity ? poolCapacity : selfStake;
   ```
   - Self stake is capped at pool capacity
   - Any excess self stake doesn't earn rewards

2. **Handle Edge Case - Empty Pool**:
   ```typescript
   if (poolCapacity === 0n) {
     return 0;
   }
   ```

3. **Convert Yield to APY Percentage**:
   ```typescript
   const apyPercentage = convertEpochYieldToApy(yieldRate);
   ```

##### For Self-Stakers (isSelf = true):

4. **Handle Zero Self Stake**:
   ```typescript
   if (selfStake === 0n) {
     return apyPercentage;
   }
   ```
   - Returns full APY if no self stake (hypothetical scenario)

5. **Calculate Proportional APY**:
   ```typescript
   return (apyPercentage * Number(eligibleSelfStake)) / Number(selfStake);
   ```
   - If self stake exceeds pool capacity, APY is reduced proportionally
   - Only the eligible portion earns full APY
   - **Example**: If selfStake is 200 and poolCapacity is 100:
     - eligibleSelfStake = 100
     - APY = (104% * 100) / 200 = 52%

##### For Delegators (isSelf = false):

4. **Calculate Delegator Reward Percentage**:
   ```typescript
   const delegatorPercentage = computeDelegatorRewardPercentage(delegationFee);
   ```

5. **Calculate Delegator Pool Metrics**:
   ```typescript
   const delegatorPoolUtilization = poolUtilization - selfStake;
   const delegatorPoolCapacity = poolCapacity - eligibleSelfStake;
   ```
   - Delegator pool is what remains after self stake
   - Capacity for delegators = total capacity minus self stake

6. **Calculate Eligible Delegator Stake**:
   ```typescript
   const eligibleStake =
     delegatorPoolUtilization > delegatorPoolCapacity
       ? delegatorPoolCapacity
       : delegatorPoolUtilization;
   ```
   - Caps delegator stake at available capacity

7. **Handle Edge Case - Only Self Stake**:
   ```typescript
   if (poolUtilization === selfStake) {
     return (
       (selfStake >= poolCapacity ? 0 : apyPercentage) * delegatorPercentage
     );
   }
   ```
   - If pool only has self stake, delegators get:
     - 0% if self stake fills capacity
     - Full APY (minus fees) if self stake doesn't fill capacity

8. **Calculate Final Delegator APY**:
   ```typescript
   return (
     (apyPercentage * delegatorPercentage * Number(eligibleStake)) /
     Number(delegatorPoolUtilization)
   );
   ```
   - Takes base APY percentage
   - Applies delegator reward percentage (after fees)
   - Scales by ratio of eligible stake to actual delegator utilization
   - This accounts for overcapacity scenarios

## APY Calculation Examples

### Example 1: Self-Staker Within Capacity

```
selfStake = 100
poolCapacity = 200
yieldRate = 20,000 (2% per epoch)
isSelf = true

Step 1: eligibleSelfStake = min(100, 200) = 100
Step 2: apyPercentage = (20,000 * 52 * 100) / 1,000,000 = 104%
Step 3: APY = (104% * 100) / 100 = 104%
```

### Example 2: Self-Staker Over Capacity

```
selfStake = 300
poolCapacity = 200
yieldRate = 20,000
isSelf = true

Step 1: eligibleSelfStake = min(300, 200) = 200
Step 2: apyPercentage = 104%
Step 3: APY = (104% * 200) / 300 = 69.33%
```

### Example 3: Delegator

```
selfStake = 100
poolCapacity = 200
yieldRate = 20,000
delegationFee = 50,000 (5%)
poolUtilization = 180
isSelf = false

Step 1: eligibleSelfStake = min(100, 200) = 100
Step 2: apyPercentage = 104%
Step 3: delegatorPercentage = 1 - 50,000/1,000,000 = 0.95 (95%)
Step 4: delegatorPoolUtilization = 180 - 100 = 80
Step 5: delegatorPoolCapacity = 200 - 100 = 100
Step 6: eligibleStake = min(80, 100) = 80
Step 7: APY = (104% * 0.95 * 80) / 80 = 98.8%
```

### Example 4: Delegator with Overcapacity

```
selfStake = 100
poolCapacity = 200
yieldRate = 20,000
delegationFee = 50,000
poolUtilization = 250
isSelf = false

Step 1: eligibleSelfStake = 100
Step 2: apyPercentage = 104%
Step 3: delegatorPercentage = 0.95
Step 4: delegatorPoolUtilization = 250 - 100 = 150
Step 5: delegatorPoolCapacity = 200 - 100 = 100
Step 6: eligibleStake = min(150, 100) = 100
Step 7: APY = (104% * 0.95 * 100) / 150 = 65.87%
```

## Key Insights

1. **Epoch-based System**: Pyth uses weekly epochs (52 per year) for yield calculation
2. **Capacity Limits**: Stakes exceeding pool capacity earn proportionally reduced APY
3. **Delegation Fees**: Delegators' APY is reduced by the delegation fee percentage
4. **Precision**: All fractional values use a precision factor of 1,000,000 to avoid floating point errors
5. **Fair Distribution**: When pools are over capacity, APY is fairly distributed based on eligible vs actual stake ratios
6. **Self-stake Priority**: Self stake fills pool capacity first, with delegators using remaining capacity
