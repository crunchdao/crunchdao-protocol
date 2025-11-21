#[account(zero_copy)]
#[repr(C)]
pub struct CoordinatorPoolData {
    pub last_updated_epoch: u64,
    pub claimable_rewards: u64,
    pub coordinators: [Pubkey; MAX_COORDINATORS],
    pub del_state: [DelegationState; MAX_COORDINATORS],
    pub self_del_state: [DelegationState; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
}
