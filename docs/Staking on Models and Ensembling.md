## Staking on Models

### Overview

This document specifies the **Staking on Models** product in the Crunch Protocol.

Staking on models allows CRNCH holders to allocate capital directly to **their** models. Rewards and losses are tied to model performance, aligning incentives between model builders and coordinators.

This allows the protocol to turn model quality into an economically meaningful signal rather than just a purely statistical one.

### Problem Statement

The reason we should introduce staking on models is because pure performance-based leaderboards can be noisy and fragile:

* Short-term overfitting is rewarded  
* Signal quality is hard to distinguish from luck  
* There is no cost to submitting low-quality or adversarial models

Therefore with staking on the model we allow Crunchers to:

* Introduces **skin in the game**  
* Surfaces conviction  
* Aligns long-term incentives across participants

### Goals

* Align model creators and coordinators   
* Incentivize robust, long-horizon predictive models  
* Make model quality legible through stake \+ performance

### 

### 

### 

### 

### Mechanism Design

A first version of this mechanism would have the following components: 

#### Staking Period

Staking is done, just like any other staking in our system, using the Epochs of 1 week warmup and one week cooldown. 

We might need to have a longer time window of locking here in case the evaluation period is longer than 1 week. 

#### Evaluation Period

Slashing and Boosting is calculated based on Emission Checkpoint results. Coordinators can furthermore decide how they want to reward on the USDC based checkpoints, as they can run those based on their own logic. 

#### Boosting and Slashing

The payout boosting or slashing will be calculated using the below formula: 

```java
payout_factor = min(1, staking_threshold / total_staked) 
payout = stake * clip(payout_factor * (corr * c_fac + mmc * mm_fac), -0.05, 0.05) 

where: 
staking_threshold = The point at which staking is diluted
total_staked 	   = The total staked on all models in this tournament 
c_fac 		   = How much attribution the accuracy of the model gets
mm_fac		   = How much attribution the novelty of the model gets
corr		   = The correlation / accuracy of the model <- Comes from checkpoint
mmc 		   = The novel signal the model gives        <- Comes from checkpoint
```

Coordinators should probably have control these values **for each Crunch:** 

* Stake\_threshold  
* c\_fac  
* Mm\_fac

Instructions

* Create\_model\_stake\_pool  
* delegate\_on\_model  
* Undelegate\_on\_model  
* crunch\_model\_advance (has the checkpoint data in it)  
  * Calls: Slash\_model  
  * Calls: Emit\_to\_model  
* Claim

Model Pool

* Coordinator  
* Crunch  
* Parameters  
  * C\_fac  
  * Mm\_fac  
  * Min / max slash/emit  
* Models \[\] \<- length of this is set by coordinator when creating  
  * Stake  
  * Delta ← would be good to tie this to advance (or automate it)

## 

### 

### 

### Technical Requirements

1. Only the owner can stake on their models  
2. Staking happens on Model / Crunch combination. Not just the model itself.   
3. Total stakes is the sum of all stake on models in the crunch \-\> needs to be queryable  
4. Some parameters should be flexible per crunch:   
   1. staking Threshhold  
   2. mm\_fac  
   3. c\_fac  
5. Updating models should keep the stake intact, so you stake on model, not submission  
6. Staking on models has the same constraints of warm up / cool down as anything else  
7. A coordinator should be able to query what models have stake on them  
8. On advance (or a separate action that needs to be called per crunch):   
   1. Use formula above and calculate the payout or slash

### 

### 

### User Journeys 

### **Model Creator**

* Register a model  
* Submit predictions  
* If the models performs well and confidence is high the creator can stake on it.   
  * Earn boosted rewards tied to model performance  
  * Loose stake in case the model doesn’t perform well

### **Coordinator**

* Run Crunches. Enable the Stake on Model feature.   
*   
* Publish epoch results  
* Enforce submission and validity rules

### 

#### 

## Ensembling

Update weights using a **proper scoring rule** (log score for probabilistic outputs, squared loss for point estimates, pinball loss for quantiles, etc.):

This is basically “Hedge / Exponentiated Gradient” (very standard in online learning). It’s simple, robust, and adapts fast.

#### Make stake act like a prior, not a multiplier

Let stake influence initial or bounded weight, but don’t let it dominate.

A good pattern:

w\_{i,t} \\propto \\underbrace{\\text{prior}(s\_i)}\_{\\text{stake-based}} \\cdot \\underbrace{\\exp(-\\eta \\cdot L\_{i,t})}\_{\\text{performance-based}}

Where:

* s\_i is stake

* L\_{i,t} is cumulative recent loss (use a rolling window or exponential decay)

* prior(stake) should be **sublinear** (e.g., log or sqrt), and capped.

Example priors:

* \\text{prior}(s)=\\log(1+s)

* \\text{prior}(s)=\\sqrt{s}

* cap: \\text{prior}(s)\\le \\text{maxPrior}

This keeps “confidence signaling” while forcing reality (score) to do the heavy lifting.

Add guardrails:

* **Winsorize** individual predictions (clip to plausible range)  
* Use **median / trimmed mean** as a fallback aggregator

* Or do a *two-stage*: compute consensus center (median), then weight-average only models within a deviation band

This makes it much harder to grief the ensemble with extreme values.

#### Have some selection

1. Performance metrics (uptime, how long it is run, ..)  
2. Stake threshold  
3. Diversity (we don’t want clones)

### **A concrete “default” ensemble recipe (good starting point)**

1. Each timestep/window, each model publishes prediction \+ optional uncertainty.

2. Compute loss with a proper scoring rule.

3. Maintain decayed loss L\_{i,t}.

4. Compute weight:

    w\_{i,t} \\propto \\log(1+s\_i)\\cdot \\exp(-\\eta L\_{i,t})

    normalize to sum to 1\.

5. Aggregate using weighted mean, but:

   * clip predictions

   * drop outliers beyond k·MAD from median

6. Pay rewards based on *marginal contribution* (at least approximate it), not raw score alone.

1. 

