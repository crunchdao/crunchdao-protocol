# Coordinator Pools

Allows Coordinators and Crunchers to stake on Coordinators. 

As we will calculate emission based on a fixed intervals, distributed at the end of epochs to 
all stakers and coordinators it makes more sense to have one datastructure that contains all 
of the staking information. 

If we don't have this we run into the problem that we won't be able
to fetch all the different coordinator pools in one transaction, as a transaction can only 
get up to ~64 Pubkeys in it. Furthermore the accounts we fetch would need to be 0-copy anyhow
to allow computation on the heap. 

## Prerequisites


Emission -> flows into these pools

Coordinar 1 pool - account
...

Coordinar 120 pool - account



1. Staking Dynamic Array -> Position data, folding positions into one whenever possible
-> allows us 
2. Coordinator Pool - 400 lines of code, pretty easy to replicate
 * 215 can register, get stake
 * the ones getting the most get picked
 * people can restake to back the top 5
 * the more stake a coordinator gets the more they can stake. Crunchers stake 5M CRNCH, then the coordinator can stake as much to get more rewards
 * everybody gets emissions
3. Governance
3.1 Subgovernance
4. Stake on models -> 

Boosting -> needs to be on the stake account and only calculated when emissions happen? 
* Why: because if we are successfull 200.000 = a couple of MB of storage.
* Epochs shouldn't be boosting, as anybody needs to do that to get into and out coordinator positions
* Locking is on the staking account level and only affects your emissions. 
