use {
    crate::constants::MAX_EVENTS,
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
    std::fmt::Debug,
};

use super::coordinator_pool::CrunchCheckpointsReceipt;

const EVENTS_EXPIRE_AFTER_EPOCHS: u8 = 52;

/// Represents emissions for a single epoch that will expire after 52 weeks if unused
#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, PartialEq, Eq)]
#[repr(C)]
pub struct FundBudgetEvent {
    /// Epoch number when these emissions were added
    pub epoch: u64,
    /// Emission allocated to crunches this epoch
    pub crunch_emission: u64,
    /// Emission allocated to coordinators this epoch
    pub coordinator_emission: u64,
    /// Emission allocated to delegators this epoch
    pub delegator_emission: u64,
    /// Amount spent from crunch emissions
    pub crunch_spent: u64,
    /// Amount spent from coordinator emissions
    pub coordinator_spent: u64,
    /// Amount spent from delegator emissions
    pub delegator_spent: u64,
}

impl Default for FundBudgetEvent {
    fn default() -> Self {
        Self {
            epoch: 0,
            crunch_emission: 0,
            coordinator_emission: 0,
            delegator_emission: 0,
            crunch_spent: 0,
            coordinator_spent: 0,
            delegator_spent: 0,
        }
    }
}

impl FundBudgetEvent {
    /// Returns the total emissions for this event
    pub fn total_emission(&self) -> u64 {
        self.crunch_emission
            .saturating_add(self.coordinator_emission)
            .saturating_add(self.delegator_emission)
    }

    /// Returns the unspent portion of crunch emissions
    pub fn crunch_unspent(&self) -> u64 {
        self.crunch_emission.saturating_sub(self.crunch_spent)
    }

    /// Returns the unspent portion of coordinator emissions
    pub fn coordinator_unspent(&self) -> u64 {
        self.coordinator_emission
            .saturating_sub(self.coordinator_spent)
    }

    /// Returns the unspent portion of delegator emissions
    pub fn delegator_unspent(&self) -> u64 {
        self.delegator_emission.saturating_sub(self.delegator_spent)
    }

    /// Returns total unspent emissions across all categories
    pub fn total_unspent(&self) -> u64 {
        self.crunch_unspent()
            .saturating_add(self.coordinator_unspent())
            .saturating_add(self.delegator_unspent())
    }

    /// Checks if this event is empty (no emissions)
    pub fn is_empty(&self) -> bool {
        self.crunch_emission == 0 && self.coordinator_emission == 0 && self.delegator_emission == 0
    }

    pub fn is_expired(&self, current_epoch: u64) -> bool {
        return !self.is_empty() && current_epoch - self.epoch >= EVENTS_EXPIRE_AFTER_EPOCHS as u64;
    }
}

/// Fund budget tracking with expiring emissions (52-week rolling window)
#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, PartialEq, Eq)]
#[repr(C)]
pub struct FundBudget {
    /// Current balance available for crunch rewards
    pub crunch_balance: u64,
    /// Current balance available for coordinator rewards
    pub coordinator_balance: u64,
    /// Current balance available for delegator rewards
    pub delegator_balance: u64,
    /// Total number of events ever created (monotonically increasing)
    pub num_events: u64,
    /// Circular buffer of emission events (52 weeks of data)
    pub events: [FundBudgetEvent; MAX_EVENTS],
}

impl Default for FundBudget {
    fn default() -> Self {
        Self {
            crunch_balance: 0,
            coordinator_balance: 0,
            delegator_balance: 0,
            num_events: 0,
            events: [FundBudgetEvent::default(); MAX_EVENTS],
        }
    }
}

impl FundBudget {
    /// Get the index in the events array for a given event number
    fn event_index(&self, event_num: u64) -> usize {
        (event_num % MAX_EVENTS as u64) as usize
    }

    /// Get a reference to an event by its number
    pub fn get_event(&self, event_num: u64) -> &FundBudgetEvent {
        &self.events[self.event_index(event_num)]
    }

    /// Get a mutable reference to an event by its number
    pub fn get_event_mut(&mut self, event_num: u64) -> &mut FundBudgetEvent {
        let index = self.event_index(event_num);
        &mut self.events[index]
    }

    /// Add emissions for the current epoch
    /// This increases balances and records the emissions in the circular buffer
    pub fn add_emissions(
        &mut self,
        epoch: u64,
        crunch_emission: u64,
        coordinator_emission: u64,
        delegator_emission: u64,
    ) -> Result<()> {
        // Add to balances
        self.crunch_balance = self
            .crunch_balance
            .checked_add(crunch_emission)
            .ok_or(ProgramError::ArithmeticOverflow)?;

        self.coordinator_balance = self
            .coordinator_balance
            .checked_add(coordinator_emission)
            .ok_or(ProgramError::ArithmeticOverflow)?;

        self.delegator_balance = self
            .delegator_balance
            .checked_add(delegator_emission)
            .ok_or(ProgramError::ArithmeticOverflow)?;

        // Record the event
        let event = self.get_event_mut(self.num_events);
        *event = FundBudgetEvent {
            epoch,
            crunch_emission,
            coordinator_emission,
            delegator_emission,
            crunch_spent: 0,
            coordinator_spent: 0,
            delegator_spent: 0,
        };

        self.num_events = self.num_events.saturating_add(1);

        Ok(())
    }

    /// Expire old emissions (called when advancing epochs, before spending or adding new emissions)
    /// Iterate over all events and expire the events that are too old
    /// Only expires the UNSPENT portion of emissions
    /// Returns the total amount that expired
    pub fn expire_old_emissions(&mut self, epoch: u64) -> Result<u64> {
        let mut total_expired = 0u64;

        // Only expire if we have filled the circular buffer
        for num_event in 0..MAX_EVENTS {
            // The next event to be written will overwrite the oldest one
            // So we need to subtract that oldest event's UNSPENT emissions from balances
            let event_to_epire = *self.get_event(num_event as u64);

            if event_to_epire.is_expired(epoch) {
                // Calculate unspent amounts for this event
                let crunch_unspent = event_to_epire.crunch_unspent();
                let coordinator_unspent = event_to_epire.coordinator_unspent();
                let delegator_unspent = event_to_epire.delegator_unspent();

                // Subtract only the UNSPENT portions from balances
                self.crunch_balance = self
                    .crunch_balance
                    .checked_sub(crunch_unspent)
                    .ok_or(ProgramError::ArithmeticOverflow)?;

                self.coordinator_balance = self
                    .coordinator_balance
                    .checked_sub(coordinator_unspent)
                    .ok_or(ProgramError::ArithmeticOverflow)?;

                self.delegator_balance = self
                    .delegator_balance
                    .checked_sub(delegator_unspent)
                    .ok_or(ProgramError::ArithmeticOverflow)?;

                // Calculate total expired
                total_expired = crunch_unspent
                    .saturating_add(coordinator_unspent)
                    .saturating_add(delegator_unspent);
            }
        }

        Ok(total_expired)
    }

    pub fn deduct_balance(&mut self, receipt: CrunchCheckpointsReceipt) -> Result<()> {
        self.deduct_crunch_balance(receipt.total_crunch_emissions())?;
        self.deduct_coordinator_balance(receipt.coordinator_emission)?;
        self.deduct_delegator_balance(receipt.staker_emission)?;
        Ok(())
    }

    /// Deduct from a specific balance (e.g., when distributing rewards)
    /// Uses FIFO: spends from oldest emissions first
    pub fn deduct_crunch_balance(&mut self, amount: u64) -> Result<()> {
        self.crunch_balance = self
            .crunch_balance
            .checked_sub(amount)
            .ok_or(ProgramError::InsufficientFunds)?;

        // Mark spending in FIFO order (oldest events first)
        let mut remaining = amount;
        // Prevent using a negative index for the loop
        let start_event = self
            .num_events
            .saturating_sub(std::cmp::min(self.num_events, MAX_EVENTS as u64));

        for event_num in start_event..self.num_events {
            if remaining == 0 {
                break;
            }

            let event = self.get_event_mut(event_num);
            let unspent = event.crunch_emission.saturating_sub(event.crunch_spent);
            let to_spend = std::cmp::min(unspent, remaining);

            event.crunch_spent = event.crunch_spent.saturating_add(to_spend);
            remaining = remaining.saturating_sub(to_spend);
        }

        Ok(())
    }

    pub fn deduct_coordinator_balance(&mut self, amount: u64) -> Result<()> {
        self.coordinator_balance = self
            .coordinator_balance
            .checked_sub(amount)
            .ok_or(ProgramError::InsufficientFunds)?;

        // Mark spending in FIFO order (oldest events first)
        let mut remaining = amount;
        // Prevent using a negative index for the loop
        let start_event = self
            .num_events
            .saturating_sub(std::cmp::min(self.num_events, MAX_EVENTS as u64));

        for event_num in start_event..self.num_events {
            if remaining == 0 {
                break;
            }

            let event = self.get_event_mut(event_num);
            let unspent = event
                .coordinator_emission
                .saturating_sub(event.coordinator_spent);
            let to_spend = std::cmp::min(unspent, remaining);

            event.coordinator_spent = event.coordinator_spent.saturating_add(to_spend);
            remaining = remaining.saturating_sub(to_spend);
        }

        Ok(())
    }

    pub fn deduct_delegator_balance(&mut self, amount: u64) -> Result<()> {
        self.delegator_balance = self
            .delegator_balance
            .checked_sub(amount)
            .ok_or(ProgramError::InsufficientFunds)?;

        // Mark spending in FIFO order (oldest events first)
        let mut remaining = amount;
        // Prevent using a negative index for the loop
        let start_event = self
            .num_events
            .saturating_sub(std::cmp::min(self.num_events, MAX_EVENTS as u64));

        for event_num in start_event..self.num_events {
            if remaining == 0 {
                break;
            }

            let event = self.get_event_mut(event_num);
            let unspent = event
                .delegator_emission
                .saturating_sub(event.delegator_spent);
            let to_spend = std::cmp::min(unspent, remaining);

            event.delegator_spent = event.delegator_spent.saturating_add(to_spend);
            remaining = remaining.saturating_sub(to_spend);
        }

        Ok(())
    }

    /// Get total balance across all three categories
    pub fn total_balance(&self) -> u64 {
        self.crunch_balance
            .saturating_add(self.coordinator_balance)
            .saturating_add(self.delegator_balance)
    }

    /// Get the current epoch based on the most recent event
    pub fn current_epoch(&self) -> u64 {
        if self.num_events == 0 {
            0
        } else {
            self.get_event(self.num_events - 1).epoch
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_add_emissions() {
        let mut budget = FundBudget::default();

        budget.add_emissions(1, 1000, 2000, 3000).unwrap();

        assert_eq!(budget.crunch_balance, 1000);
        assert_eq!(budget.coordinator_balance, 2000);
        assert_eq!(budget.delegator_balance, 3000);
        assert_eq!(budget.num_events, 1);
        assert_eq!(budget.total_balance(), 6000);
    }

    #[test]
    fn test_circular_buffer() {
        let mut budget = FundBudget::default();

        // Add 52 events
        for i in 0..52 {
            budget.add_emissions(i, 100, 200, 300).unwrap();
        }

        assert_eq!(budget.num_events, 52);
        assert_eq!(budget.crunch_balance, 5200); // 52 * 100
        assert_eq!(budget.coordinator_balance, 10400); // 52 * 200
        assert_eq!(budget.delegator_balance, 15600); // 52 * 300
    }

    #[test]
    fn test_expire_emissions() {
        let mut budget = FundBudget::default();

        // Fill the circular buffer
        for i in 0..52 {
            budget.add_emissions(i, 100, 200, 300).unwrap();
        }

        // Before expiring
        assert_eq!(budget.crunch_balance, 5200);

        // Expire and add new emission
        let _expired = budget.expire_old_emissions(52).unwrap();
        budget.add_emissions(52, 100, 200, 300).unwrap();

        // Should still be the same (added 100, removed 100)
        assert_eq!(budget.crunch_balance, 5200);
        assert_eq!(budget.num_events, 53);
    }

    #[test]
    fn test_deduct_balance() {
        let mut budget = FundBudget::default();
        budget.add_emissions(1, 1000, 2000, 3000).unwrap();

        budget.deduct_crunch_balance(500).unwrap();
        assert_eq!(budget.crunch_balance, 500);

        // Should fail - insufficient funds
        assert!(budget.deduct_crunch_balance(600).is_err());
    }

    // ============================================================================
    // Edge Case Tests
    // ============================================================================

    #[test]
    fn test_deduct_exact_balance() {
        let mut budget = FundBudget::default();
        budget.add_emissions(1, 1000, 2000, 3000).unwrap();

        // Deduct exact amounts
        budget.deduct_crunch_balance(1000).unwrap();
        budget.deduct_coordinator_balance(2000).unwrap();
        budget.deduct_delegator_balance(3000).unwrap();

        assert_eq!(budget.crunch_balance, 0);
        assert_eq!(budget.coordinator_balance, 0);
        assert_eq!(budget.delegator_balance, 0);
        assert_eq!(budget.total_balance(), 0);
    }

    #[test]
    fn test_circular_buffer_wrapping() {
        let mut budget = FundBudget::default();

        // Add 100 events (wraps around twice)
        for i in 0..100 {
            let expired = budget.expire_old_emissions(i);
            match expired {
                Ok(expired_amount) => {
                    budget.add_emissions(i, 100, 200, 300);
                }
                Err(e) => panic!(
                    "Expected expire_old_emissions to succeed, got error: {:?}",
                    e
                ),
            }
        }

        assert_eq!(budget.num_events, 100);

        // Balance should only contain the last 52 events
        assert_eq!(budget.crunch_balance, 52 * 100);
        assert_eq!(budget.coordinator_balance, 52 * 200);
        assert_eq!(budget.delegator_balance, 52 * 300);

        // Verify the most recent event
        let last_event = budget.get_event(99);
        assert_eq!(last_event.epoch, 99);
        assert_eq!(last_event.crunch_emission, 100);
    }

    #[test]
    fn test_circular_buffer_at_boundary() {
        let mut budget = FundBudget::default();

        // Fill exactly to MAX_EVENTS
        for i in 0..MAX_EVENTS as u64 {
            budget.add_emissions(i, 10, 20, 30).unwrap();
        }

        assert_eq!(budget.num_events, MAX_EVENTS as u64);

        // Get first and last events
        let first_event = budget.get_event(0);
        let last_event = budget.get_event((MAX_EVENTS - 1) as u64);

        assert_eq!(first_event.epoch, 0);
        assert_eq!(last_event.epoch, (MAX_EVENTS - 1) as u64);
    }

    #[test]
    fn test_circular_buffer_after_wrapping() {
        let mut budget = FundBudget::default();

        // Add exactly 52 events
        for i in 0..52 {
            budget.add_emissions(i, 100, 200, 300).unwrap();
        }

        // Add 53rd event - should wrap and overwrite first
        let _expired = budget.expire_old_emissions(52).unwrap();
        budget.add_emissions(52, 150, 250, 350).unwrap();

        // Check that event at index 0 is now the 53rd event
        let wrapped_event = budget.get_event(52);
        assert_eq!(wrapped_event.epoch, 52);
        assert_eq!(wrapped_event.crunch_emission, 150);

        // Balance should reflect the change
        assert_eq!(budget.crunch_balance, 51 * 100 + 150); // 51 old + 1 new
    }

    // ============================================================================
    // Tests for Spending and Expiring Logic
    // ============================================================================

    #[test]
    fn test_spending_tracks_per_event() {
        let mut budget = FundBudget::default();

        // Add two emissions
        budget.add_emissions(1, 1000, 0, 0).unwrap();
        budget.add_emissions(2, 1000, 0, 0).unwrap();

        assert_eq!(budget.crunch_balance, 2000);

        // Spend 600 - should come from first event (FIFO)
        budget.deduct_crunch_balance(600).unwrap();

        assert_eq!(budget.crunch_balance, 1400);
        assert_eq!(budget.get_event(0).crunch_spent, 600);
        assert_eq!(budget.get_event(0).crunch_unspent(), 400);
        assert_eq!(budget.get_event(1).crunch_spent, 0);
        assert_eq!(budget.get_event(1).crunch_unspent(), 1000);
    }

    #[test]
    fn test_spending_across_multiple_events() {
        let mut budget = FundBudget::default();

        // Add three emissions of 500 each
        budget.add_emissions(1, 500, 0, 0).unwrap();
        budget.add_emissions(2, 500, 0, 0).unwrap();
        budget.add_emissions(3, 500, 0, 0).unwrap();

        assert_eq!(budget.crunch_balance, 1500);

        // Spend 1100 - should span across first two events and part of third
        budget.deduct_crunch_balance(1100).unwrap();

        assert_eq!(budget.crunch_balance, 400);
        assert_eq!(budget.get_event(0).crunch_spent, 500); // fully spent
        assert_eq!(budget.get_event(1).crunch_spent, 500); // fully spent
        assert_eq!(budget.get_event(2).crunch_spent, 100); // partially spent
        assert_eq!(budget.get_event(2).crunch_unspent(), 400);
    }

    #[test]
    fn test_expire_only_unspent_emissions() {
        let mut budget = FundBudget::default();

        // Fill the circular buffer with 52 events of 1000 each
        for i in 0..52 {
            budget.add_emissions(i, 1000, 0, 0).unwrap();
        }

        assert_eq!(budget.crunch_balance, 52_000);

        // Spend 600 from the oldest event
        budget.deduct_crunch_balance(600).unwrap();
        assert_eq!(budget.crunch_balance, 51_400);
        assert_eq!(budget.get_event(0).crunch_spent, 600);
        assert_eq!(budget.get_event(0).crunch_unspent(), 400);

        // Now expire and add a new emission
        let _expired = budget.expire_old_emissions(52).unwrap();
        budget.add_emissions(52, 1000, 0, 0).unwrap();

        // Should have: (52 * 1000) - 600 spent - 400 expired + 1000 new
        // = 52000 - 600 - 400 + 1000 = 52000
        assert_eq!(budget.crunch_balance, 52_000);
    }

    #[test]
    fn test_expire_fully_spent_emissions() {
        let mut budget = FundBudget::default();

        // Fill the circular buffer
        for i in 0..52 {
            budget.add_emissions(i, 1000, 0, 0).unwrap();
        }

        assert_eq!(budget.crunch_balance, 52_000);

        // Fully spend the oldest event
        budget.deduct_crunch_balance(1000).unwrap();
        assert_eq!(budget.crunch_balance, 51_000);
        assert_eq!(budget.get_event(0).crunch_spent, 1000);
        assert_eq!(budget.get_event(0).crunch_unspent(), 0);

        // Now expire and add new emission
        let _expired = budget.expire_old_emissions(52).unwrap();
        budget.add_emissions(52, 1000, 0, 0).unwrap();

        // Should have: 51000 (after spending) - 0 expired (fully spent) + 1000 new
        // = 52000
        assert_eq!(budget.crunch_balance, 52_000);
    }

    #[test]
    fn test_complex_spending_and_expiring_scenario() {
        let mut budget = FundBudget::default();

        // Add 52 events
        for i in 0..52 {
            budget.add_emissions(i, 1000, 2000, 3000).unwrap();
        }

        assert_eq!(budget.crunch_balance, 52_000);
        assert_eq!(budget.coordinator_balance, 104_000);
        assert_eq!(budget.delegator_balance, 156_000);

        // Spend from different categories
        budget.deduct_crunch_balance(5500).unwrap(); // Spans 6 events
        budget.deduct_coordinator_balance(2500).unwrap(); // Spans 2 events (2000 + 500)
        budget.deduct_delegator_balance(800).unwrap(); // Within first event

        // Check spending was tracked
        assert_eq!(budget.get_event(0).crunch_spent, 1000);
        assert_eq!(budget.get_event(0).coordinator_spent, 2000);
        assert_eq!(budget.get_event(0).delegator_spent, 800);
        assert_eq!(budget.get_event(1).crunch_spent, 1000);
        assert_eq!(budget.get_event(1).coordinator_spent, 500);

        // Now expire the first event
        let _expired = budget.expire_old_emissions(52).unwrap();
        budget.add_emissions(52, 1000, 2000, 3000).unwrap();

        // Event 0 was fully spent for crunch and coordinator, partially for delegator
        // Unspent: crunch=0, coordinator=0, delegator=2200
        // After expiring event 0 and adding event 52:
        // - Crunch: 46500 (after spending) - 0 (unspent) + 1000 (new) = 47500
        // - Coordinator: 101500 (after spending) - 0 (unspent) + 2000 (new) = 103500
        // - Delegator: 155200 (after spending) - 2200 (unspent) + 3000 (new) = 156000
        assert_eq!(budget.crunch_balance, 52_000 - 5500 + 1000); // Added new emission
        assert_eq!(budget.coordinator_balance, 104_000 - 2500 + 2000); // Added new emission
        assert_eq!(budget.delegator_balance, 156_000 - 800 - 2200 + 3000); // Expired 2200 unspent + added new
    }

    #[test]
    fn test_unspent_helper_methods() {
        let mut budget = FundBudget::default();
        budget.add_emissions(1, 1000, 2000, 3000).unwrap();

        let event = budget.get_event(0);
        assert_eq!(event.crunch_unspent(), 1000);
        assert_eq!(event.coordinator_unspent(), 2000);
        assert_eq!(event.delegator_unspent(), 3000);
        assert_eq!(event.total_unspent(), 6000);

        // Spend some
        budget.deduct_crunch_balance(400).unwrap();

        let event = budget.get_event(0);
        assert_eq!(event.crunch_unspent(), 600);
        assert_eq!(event.coordinator_unspent(), 2000);
        assert_eq!(event.total_unspent(), 5600);
    }

    #[test]
    fn test_expire_returns_total_expired_amount() {
        let mut budget = FundBudget::default();

        // Fill the circular buffer with 52 events
        for i in 0..52 {
            budget.add_emissions(i, 100, 200, 300).unwrap();
        }

        // Initial balances: 52 * 100 = 5200, 52 * 200 = 10400, 52 * 300 = 15600
        assert_eq!(budget.crunch_balance, 5200);
        assert_eq!(budget.coordinator_balance, 10400);
        assert_eq!(budget.delegator_balance, 15600);
        assert_eq!(budget.total_balance(), 31200);

        // Spend some from the oldest event (event 0)
        budget.deduct_crunch_balance(60).unwrap();
        budget.deduct_coordinator_balance(150).unwrap();
        budget.deduct_delegator_balance(200).unwrap();

        // Now balances are reduced
        assert_eq!(budget.crunch_balance, 5140); // 5200 - 60
        assert_eq!(budget.coordinator_balance, 10250); // 10400 - 150
        assert_eq!(budget.delegator_balance, 15400); // 15600 - 200

        // Oldest event now has: crunch=40 unspent, coordinator=50 unspent, delegator=100 unspent
        // Total unspent in oldest event = 40 + 50 + 100 = 190

        // Expire the oldest event
        let expired = budget.expire_old_emissions(52).unwrap();

        // Should return the total unspent amount
        assert_eq!(expired, 190);

        // Balances should be reduced by the unspent amounts
        assert_eq!(budget.crunch_balance, 5100); // 5140 - 40
        assert_eq!(budget.coordinator_balance, 10200); // 10250 - 50
        assert_eq!(budget.delegator_balance, 15300); // 15400 - 100
        assert_eq!(budget.total_balance(), 30600);
    }
}
