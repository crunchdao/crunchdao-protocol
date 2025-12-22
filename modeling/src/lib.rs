use coordinator_pool::{
    constants::{
        MAX_COMPUTE_PROVIDERS_PER_EVENT, MAX_COORDINATORS, MAX_CRUNCHERS_PER_EVENT,
        MAX_CRUNCHES_PER_COORDINATOR, MAX_DATA_PROVIDERS_PER_EVENT, MAX_EVENTS,
    },
    state::{
        coordinator_pool::{
            AdvanceEpochParams as RustAdvanceEpochParams,
            CoordinatorEmissionConfig as RustCoordinatorEmissionConfig,
            CoordinatorPoolData as RustCoordinatorPoolData,
            CrunchFundConfig as RustCrunchFundConfig, DelegationState as RustDelegationState,
        },
        emission_bucket::{
            calculate_coordinator_emission as rust_calculate_coordinator_emission,
            EmissionBuckets as RustEmissionBuckets,
        },
        emission_checkpoint::EmissionCheckpointsBuffer as RustEmissionCheckpointsBuffer,
        event::{
            CoordinatorEventData as RustCoordinatorEventData, CrunchRewards as RustCrunchRewards,
            CruncherRewardClaim as RustCruncherRewardClaim, Event as RustEvent,
            ProviderRewardClaim as RustProviderRewardClaim,
        },
        fund_budget::{FundBudget as RustFundBudget, FundBudgetEvent as RustFundBudgetEvent},
        season::Season as RustSeason,
    },
    utils::types::FRAC_64_MULTIPLIER,
};
use pyo3::prelude::*;
use solana_sdk::pubkey::Pubkey;
use std::str::FromStr;

/// Python wrapper for FundBudgetEvent
#[pyclass]
#[derive(Clone)]
pub struct FundBudgetEvent {
    inner: RustFundBudgetEvent,
}

#[pymethods]
impl FundBudgetEvent {
    #[new]
    fn new(
        epoch: u64,
        crunch_emission: u64,
        coordinator_emission: u64,
        delegator_emission: u64,
    ) -> Self {
        Self {
            inner: RustFundBudgetEvent {
                epoch,
                crunch_emission,
                coordinator_emission,
                delegator_emission,
                crunch_spent: 0,
                coordinator_spent: 0,
                delegator_spent: 0,
            },
        }
    }

    #[getter]
    fn epoch(&self) -> u64 {
        self.inner.epoch
    }

    #[getter]
    fn crunch_emission(&self) -> u64 {
        self.inner.crunch_emission
    }

    #[getter]
    fn coordinator_emission(&self) -> u64 {
        self.inner.coordinator_emission
    }

    #[getter]
    fn delegator_emission(&self) -> u64 {
        self.inner.delegator_emission
    }

    #[getter]
    fn crunch_spent(&self) -> u64 {
        self.inner.crunch_spent
    }

    #[getter]
    fn coordinator_spent(&self) -> u64 {
        self.inner.coordinator_spent
    }

    #[getter]
    fn delegator_spent(&self) -> u64 {
        self.inner.delegator_spent
    }

    fn crunch_unspent(&self) -> u64 {
        self.inner.crunch_unspent()
    }

    fn coordinator_unspent(&self) -> u64 {
        self.inner.coordinator_unspent()
    }

    fn delegator_unspent(&self) -> u64 {
        self.inner.delegator_unspent()
    }

    fn total_emission(&self) -> u64 {
        self.inner.total_emission()
    }

    fn total_unspent(&self) -> u64 {
        self.inner.total_unspent()
    }

    fn is_empty(&self) -> bool {
        self.inner.is_empty()
    }

    fn __repr__(&self) -> String {
        format!(
            "FundBudgetEvent(epoch={}, crunch={}/{}, coordinator={}/{}, delegator={}/{})",
            self.inner.epoch,
            self.inner.crunch_spent,
            self.inner.crunch_emission,
            self.inner.coordinator_spent,
            self.inner.coordinator_emission,
            self.inner.delegator_spent,
            self.inner.delegator_emission
        )
    }
}

/// Python wrapper for FundBudget
#[pyclass]
pub struct FundBudget {
    inner: RustFundBudget,
}

#[pymethods]
impl FundBudget {
    #[new]
    fn new() -> Self {
        Self {
            inner: RustFundBudget::default(),
        }
    }

    #[getter]
    fn crunch_balance(&self) -> u64 {
        self.inner.crunch_balance
    }

    #[getter]
    fn coordinator_balance(&self) -> u64 {
        self.inner.coordinator_balance
    }

    #[getter]
    fn delegator_balance(&self) -> u64 {
        self.inner.delegator_balance
    }

    #[getter]
    fn num_events(&self) -> u64 {
        self.inner.num_events
    }

    fn total_balance(&self) -> u64 {
        self.inner.total_balance()
    }

    fn current_epoch(&self) -> u64 {
        self.inner.current_epoch()
    }

    fn add_emissions(
        &mut self,
        epoch: u64,
        crunch_emission: u64,
        coordinator_emission: u64,
        delegator_emission: u64,
    ) -> PyResult<()> {
        self.inner
            .add_emissions(
                epoch,
                crunch_emission,
                coordinator_emission,
                delegator_emission,
            )
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    fn expire_old_emissions(&mut self) -> PyResult<u64> {
        self.inner
            .expire_old_emissions()
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    fn deduct_crunch_balance(&mut self, amount: u64) -> PyResult<()> {
        self.inner
            .deduct_crunch_balance(amount)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    fn get_latest_event(&self) -> Option<FundBudgetEvent> {
        if self.inner.num_events == 0 {
            return None;
        }
        let latest_event_num = self.inner.num_events - 1;
        Some(FundBudgetEvent {
            inner: *self.inner.get_event(latest_event_num),
        })
    }

    fn deduct_coordinator_balance(&mut self, amount: u64) -> PyResult<()> {
        self.inner
            .deduct_coordinator_balance(amount)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    fn deduct_delegator_balance(&mut self, amount: u64) -> PyResult<()> {
        self.inner
            .deduct_delegator_balance(amount)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    /// Drain crunch balance for emission checkpoint (returns actual amount drained)
    fn drain_crunch_balance_for_checkpoint(&mut self, requested_amount: u64) -> PyResult<u64> {
        let available = self.inner.crunch_balance;
        let actual_amount = std::cmp::min(requested_amount, available);

        if actual_amount > 0 {
            self.inner
                .deduct_crunch_balance(actual_amount)
                .map_err(|e| {
                    PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e))
                })?;
        }

        Ok(actual_amount)
    }

    fn get_event(&self, event_num: u64) -> FundBudgetEvent {
        FundBudgetEvent {
            inner: *self.inner.get_event(event_num),
        }
    }

    fn __repr__(&self) -> String {
        format!(
            "FundBudget(crunch={}, coordinator={}, delegator={}, events={})",
            self.inner.crunch_balance,
            self.inner.coordinator_balance,
            self.inner.delegator_balance,
            self.inner.num_events
        )
    }
}

/// Python wrapper for Season
#[pyclass]
#[derive(Clone)]
pub struct Season {
    inner: RustSeason,
}

#[pymethods]
impl Season {
    #[new]
    fn new(start_epoch: u64, end_epoch: u64, epoch_emission: u64, coordinators: Vec<u64>) -> Self {
        Self {
            inner: RustSeason {
                start_epoch,
                end_epoch,
                epoch_emission,
                coordinators,
            },
        }
    }

    #[getter]
    fn start_epoch(&self) -> u64 {
        self.inner.start_epoch
    }

    #[getter]
    fn end_epoch(&self) -> u64 {
        self.inner.end_epoch
    }

    #[getter]
    fn epoch_emission(&self) -> u64 {
        self.inner.epoch_emission
    }

    #[getter]
    fn coordinators(&self) -> Vec<u64> {
        self.inner.coordinators.clone()
    }

    fn is_active(&self, current_epoch: u64) -> bool {
        self.inner.is_active(current_epoch)
    }

    fn __repr__(&self) -> String {
        format!(
            "Season(epochs={}-{}, emission={}, coordinators={:?})",
            self.inner.start_epoch,
            self.inner.end_epoch,
            self.inner.epoch_emission,
            self.inner.coordinators
        )
    }
}

/// Python wrapper for DelegationState
#[pyclass]
#[derive(Clone)]
pub struct DelegationState {
    #[pyo3(get, set)]
    pub total_delegation: u64,
    #[pyo3(get, set)]
    pub delta_delegation: i64,
}

#[pymethods]
impl DelegationState {
    #[new]
    fn new(total_delegation: u64, delta_delegation: i64) -> Self {
        Self {
            total_delegation,
            delta_delegation,
        }
    }

    fn __repr__(&self) -> String {
        format!(
            "DelegationState(total={}, delta={})",
            self.total_delegation, self.delta_delegation
        )
    }
}

impl From<RustDelegationState> for DelegationState {
    fn from(state: RustDelegationState) -> Self {
        Self {
            total_delegation: state.total_delegation,
            delta_delegation: state.delta_delegation,
        }
    }
}

impl From<DelegationState> for RustDelegationState {
    fn from(state: DelegationState) -> Self {
        Self {
            total_delegation: state.total_delegation,
            delta_delegation: state.delta_delegation,
        }
    }
}

/// Python wrapper for CoordinatorEmissionConfig
#[pyclass]
#[derive(Clone)]
pub struct CoordinatorEmissionConfig {
    #[pyo3(get, set)]
    pub coordinator_pct: u64,
    #[pyo3(get, set)]
    pub staker_pct: u64,
    #[pyo3(get, set)]
    pub crunch_fund_pct: u64,
}

#[pymethods]
impl CoordinatorEmissionConfig {
    #[new]
    fn new(coordinator_pct: u64, staker_pct: u64, crunch_fund_pct: u64) -> Self {
        Self {
            coordinator_pct,
            staker_pct,
            crunch_fund_pct,
        }
    }

    #[staticmethod]
    fn default() -> Self {
        let default_config = RustCoordinatorEmissionConfig::default();
        Self {
            coordinator_pct: default_config.coordinator_pct,
            staker_pct: default_config.staker_pct,
            crunch_fund_pct: default_config.crunch_fund_pct,
        }
    }

    fn __repr__(&self) -> String {
        format!(
            "CoordinatorEmissionConfig(coordinator={}%, staker={}%, crunch_fund={}%)",
            self.coordinator_pct as f64 / 10_000_000.0,
            self.staker_pct as f64 / 10_000_000.0,
            self.crunch_fund_pct as f64 / 10_000_000.0
        )
    }
}

impl From<RustCoordinatorEmissionConfig> for CoordinatorEmissionConfig {
    fn from(config: RustCoordinatorEmissionConfig) -> Self {
        Self {
            coordinator_pct: config.coordinator_pct,
            staker_pct: config.staker_pct,
            crunch_fund_pct: config.crunch_fund_pct,
        }
    }
}

impl From<CoordinatorEmissionConfig> for RustCoordinatorEmissionConfig {
    fn from(config: CoordinatorEmissionConfig) -> Self {
        Self {
            coordinator_pct: config.coordinator_pct,
            staker_pct: config.staker_pct,
            crunch_fund_pct: config.crunch_fund_pct,
        }
    }
}

/// Python wrapper for CrunchEmissionConfig
#[pyclass]
#[derive(Clone)]
pub struct CrunchEmissionConfig {
    #[pyo3(get, set)]
    pub cruncher_emission_amount: u64,
    #[pyo3(get, set)]
    pub dataprovider_emission_amount: u64,
    #[pyo3(get, set)]
    pub compute_provider_emission_amount: u64,
    #[pyo3(get, set)]
    pub crunch: String,
}

#[pymethods]
impl CrunchEmissionConfig {
    #[new]
    fn new(
        cruncher_emission_amount: u64,
        dataprovider_emission_amount: u64,
        compute_provider_emission_amount: u64,
        crunch: String,
    ) -> Self {
        Self {
            cruncher_emission_amount,
            dataprovider_emission_amount,
            compute_provider_emission_amount,
            crunch,
        }
    }

    #[staticmethod]
    fn default() -> Self {
        let default_config = RustCrunchFundConfig::default();
        Self {
            cruncher_emission_amount: default_config.cruncher_emission_amount,
            dataprovider_emission_amount: default_config.dataprovider_emission_amount,
            compute_provider_emission_amount: default_config.compute_provider_emission_amount,
            crunch: default_config.crunch.to_string(),
        }
    }

    fn __repr__(&self) -> String {
        format!(
            "CrunchEmissionConfig(crunch={}, cruncher={}, dataprovider={}, compute={})",
            self.crunch,
            self.cruncher_emission_amount,
            self.dataprovider_emission_amount,
            self.compute_provider_emission_amount
        )
    }
}

impl From<RustCrunchFundConfig> for CrunchEmissionConfig {
    fn from(config: RustCrunchFundConfig) -> Self {
        Self {
            cruncher_emission_amount: config.cruncher_emission_amount,
            dataprovider_emission_amount: config.dataprovider_emission_amount,
            compute_provider_emission_amount: config.compute_provider_emission_amount,
            crunch: config.crunch.to_string(),
        }
    }
}

impl From<CrunchEmissionConfig> for RustCrunchFundConfig {
    fn from(config: CrunchEmissionConfig) -> Self {
        Self {
            cruncher_emission_amount: config.cruncher_emission_amount,
            dataprovider_emission_amount: config.dataprovider_emission_amount,
            compute_provider_emission_amount: config.compute_provider_emission_amount,
            crunch: Pubkey::from_str(&config.crunch).unwrap_or_default(),
        }
    }
}

/// Python wrapper for EmissionBuckets
#[pyclass]
#[derive(Clone)]
pub struct EmissionBuckets {
    #[pyo3(get)]
    pub coordinator_fund: u64,
    #[pyo3(get)]
    pub staker_fund: u64,
    #[pyo3(get)]
    pub crunch_fund: u64,
    #[pyo3(get)]
    pub coordinator_emission: u64,
    #[pyo3(get)]
    pub staker_emission: u64,
}

#[pymethods]
impl EmissionBuckets {
    fn __repr__(&self) -> String {
        format!(
            "EmissionBuckets(coordinator_emission={}, staker_emission={}, coordinator_fund={}, staker_fund={}, crunch_fund={})",
            self.coordinator_emission,
            self.staker_emission,
            self.coordinator_fund,
            self.staker_fund,
            self.crunch_fund
        )
    }
}

impl From<RustEmissionBuckets> for EmissionBuckets {
    fn from(buckets: RustEmissionBuckets) -> Self {
        Self {
            coordinator_fund: buckets.coordinator_fund,
            staker_fund: buckets.staker_fund,
            crunch_fund: buckets.crunch_fund,
            coordinator_emission: buckets.coordinator_emission,
            staker_emission: buckets.staker_emission,
        }
    }
}

/// Python wrapper for emission checkpoint participant
#[pyclass]
#[derive(Clone)]
pub struct EmissionCheckpointParticipant {
    #[pyo3(get, set)]
    pub participant_id: String,
    #[pyo3(get, set)]
    pub reward: u64,
}

#[pymethods]
impl EmissionCheckpointParticipant {
    #[new]
    fn new(participant_id: String, reward: u64) -> Self {
        Self {
            participant_id,
            reward,
        }
    }

    fn __repr__(&self) -> String {
        format!(
            "EmissionCheckpointParticipant(id='{}', reward={})",
            self.participant_id, self.reward
        )
    }
}

/// Python wrapper for emission checkpoint
#[pyclass]
#[derive(Clone)]
pub struct EmissionCheckpoint {
    #[pyo3(get, set)]
    pub epoch: u64,
    #[pyo3(get, set)]
    pub coordinator_index: usize,
    #[pyo3(get, set)]
    pub total_amount: u64,
    #[pyo3(get, set)]
    pub crunchers: Vec<EmissionCheckpointParticipant>,
    #[pyo3(get, set)]
    pub compute_providers: Vec<EmissionCheckpointParticipant>,
    #[pyo3(get, set)]
    pub data_providers: Vec<EmissionCheckpointParticipant>,
}

#[pymethods]
impl EmissionCheckpoint {
    #[new]
    fn new(
        epoch: u64,
        coordinator_index: usize,
        total_amount: u64,
        crunchers: Vec<EmissionCheckpointParticipant>,
        compute_providers: Vec<EmissionCheckpointParticipant>,
        data_providers: Vec<EmissionCheckpointParticipant>,
    ) -> Self {
        Self {
            epoch,
            coordinator_index,
            total_amount,
            crunchers,
            compute_providers,
            data_providers,
        }
    }

    fn __repr__(&self) -> String {
        format!(
            "EmissionCheckpoint(epoch={}, coordinator={}, total={}, crunchers={}, compute={}, data={})",
            self.epoch,
            self.coordinator_index,
            self.total_amount,
            self.crunchers.len(),
            self.compute_providers.len(),
            self.data_providers.len()
        )
    }
}

/// Python wrapper for CruncherRewardClaim
#[pyclass]
#[derive(Clone)]
pub struct CruncherRewardClaim {
    #[pyo3(get)]
    pub amount: u64,
    #[pyo3(get)]
    pub cruncher: u32,
    #[pyo3(get)]
    pub claimed: u8,
}

#[pymethods]
impl CruncherRewardClaim {
    #[new]
    fn new(amount: u64, cruncher: u32, claimed: u8) -> Self {
        Self {
            amount,
            cruncher,
            claimed,
        }
    }

    fn __repr__(&self) -> String {
        format!(
            "CruncherRewardClaim(amount={}, cruncher={}, claimed={})",
            self.amount, self.cruncher, self.claimed
        )
    }
}

impl From<RustCruncherRewardClaim> for CruncherRewardClaim {
    fn from(claim: RustCruncherRewardClaim) -> Self {
        Self {
            amount: claim.amount,
            cruncher: claim.cruncher,
            claimed: claim.claimed,
        }
    }
}

/// Python wrapper for ProviderRewardClaim
#[pyclass]
#[derive(Clone)]
pub struct ProviderRewardClaim {
    #[pyo3(get)]
    pub amount: u64,
    #[pyo3(get)]
    pub wallet: String,
    #[pyo3(get)]
    pub claimed: u8,
}

#[pymethods]
impl ProviderRewardClaim {
    #[new]
    fn new(amount: u64, wallet: String, claimed: u8) -> Self {
        Self {
            amount,
            wallet,
            claimed,
        }
    }

    fn __repr__(&self) -> String {
        format!(
            "ProviderRewardClaim(amount={}, wallet='{}', claimed={})",
            self.amount, self.wallet, self.claimed
        )
    }
}

impl From<RustProviderRewardClaim> for ProviderRewardClaim {
    fn from(claim: RustProviderRewardClaim) -> Self {
        Self {
            amount: claim.amount,
            wallet: claim.wallet.to_string(),
            claimed: claim.claimed,
        }
    }
}

/// Python wrapper for CrunchRewards
#[pyclass]
#[derive(Clone)]
pub struct CrunchRewards {
    inner: RustCrunchRewards,
}

#[pymethods]
impl CrunchRewards {
    #[new]
    fn new() -> Self {
        Self {
            inner: RustCrunchRewards::default(),
        }
    }

    /// Get all cruncher reward claims
    fn get_crunchers(&self) -> Vec<CruncherRewardClaim> {
        self.inner
            .crunchers
            .iter()
            .filter(|c| c.amount > 0) // Only return non-zero claims
            .map(|c| (*c).into())
            .collect()
    }

    /// Get all data provider reward claims
    fn get_data_providers(&self) -> Vec<ProviderRewardClaim> {
        self.inner
            .data_providers
            .iter()
            .filter(|p| p.amount > 0) // Only return non-zero claims
            .map(|p| (*p).into())
            .collect()
    }

    /// Get all compute provider reward claims
    fn get_compute_providers(&self) -> Vec<ProviderRewardClaim> {
        self.inner
            .compute_providers
            .iter()
            .filter(|p| p.amount > 0) // Only return non-zero claims
            .map(|p| (*p).into())
            .collect()
    }

    /// Get total expenditure across all rewards
    fn total_expenditure(&self) -> u64 {
        self.inner.total_expenditure()
    }

    fn __repr__(&self) -> String {
        format!(
            "CrunchRewards(crunchers={}, data_providers={}, compute_providers={}, total={})",
            self.get_crunchers().len(),
            self.get_data_providers().len(),
            self.get_compute_providers().len(),
            self.total_expenditure()
        )
    }
}

impl From<RustCrunchRewards> for CrunchRewards {
    fn from(rewards: RustCrunchRewards) -> Self {
        Self { inner: rewards }
    }
}

/// Python wrapper for CoordinatorEventData
#[pyclass]
#[derive(Clone)]
pub struct CoordinatorEventData {
    #[pyo3(get)]
    pub self_reward_ratio: u64,
    #[pyo3(get)]
    pub other_reward_ratio: u64,
    #[pyo3(get)]
    pub crunch_rewards: CrunchRewards,
}

#[pymethods]
impl CoordinatorEventData {
    #[new]
    fn new(self_reward_ratio: u64, other_reward_ratio: u64) -> Self {
        Self {
            self_reward_ratio,
            other_reward_ratio,
            crunch_rewards: CrunchRewards::new(),
        }
    }

    /// Get total crunch expenditure directly from the event
    fn total_crunch_expenditure(&self) -> u64 {
        self.crunch_rewards.total_expenditure()
    }

    fn __repr__(&self) -> String {
        format!(
            "CoordinatorEventData(self_reward_ratio={}, other_reward_ratio={}, crunch_expenditure={})",
            self.self_reward_ratio,
            self.other_reward_ratio,
            self.total_crunch_expenditure()
        )
    }
}

impl From<RustCoordinatorEventData> for CoordinatorEventData {
    fn from(data: RustCoordinatorEventData) -> Self {
        Self {
            self_reward_ratio: data.self_reward_ratio,
            other_reward_ratio: data.other_reward_ratio,
            crunch_rewards: data.crunch_rewards.into(),
        }
    }
}

/// Python wrapper for Event
#[pyclass]
#[derive(Clone)]
pub struct Event {
    inner: RustEvent,
}

#[pymethods]
impl Event {
    #[new]
    fn new(epoch: u64, total_emission: u64) -> Self {
        Self {
            inner: RustEvent {
                epoch,
                total_emission,
                extra_space: [0; 7],
                event_data: [RustCoordinatorEventData::default(); MAX_COORDINATORS],
            },
        }
    }

    #[getter]
    fn epoch(&self) -> u64 {
        self.inner.epoch
    }

    #[getter]
    fn total_emission(&self) -> u64 {
        self.inner.total_emission
    }

    /// Get event data for a specific coordinator
    fn get_coordinator_event_data(&self, coordinator_index: usize) -> CoordinatorEventData {
        self.inner.event_data[coordinator_index].into()
    }

    /// Calculate reward for a stake amount
    fn calculate_reward(
        &self,
        amount: u64,
        coordinator_index: usize,
        is_coordinator: bool,
    ) -> PyResult<u64> {
        self.inner
            .calculate_reward(amount, coordinator_index, is_coordinator)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    fn __repr__(&self) -> String {
        format!(
            "Event(epoch={}, total_emission={})",
            self.inner.epoch, self.inner.total_emission
        )
    }
}

impl From<RustEvent> for Event {
    fn from(event: RustEvent) -> Self {
        Self { inner: event }
    }
}

/// Python wrapper for EmissionCheckpointsBuffer
#[pyclass]
pub struct EmissionCheckpointsBuffer {
    inner: RustEmissionCheckpointsBuffer,
}

#[pymethods]
impl EmissionCheckpointsBuffer {
    #[new]
    fn new() -> Self {
        Self {
            inner: RustEmissionCheckpointsBuffer::default(),
        }
    }

    #[getter]
    fn last_processed_epoch(&self) -> u64 {
        self.inner.last_processed_epoch
    }

    #[setter]
    fn set_last_processed_epoch(&mut self, epoch: u64) {
        self.inner.last_processed_epoch = epoch;
    }

    /// Add a checkpoint for a coordinator
    ///
    /// Important: reward values are percentages that should sum to 100% within each category
    /// - crunchers: list of (cruncher_index: int, reward_pct: int) tuples - rewards should sum to ~100%
    /// - compute_providers: list of (pubkey: str, reward_pct: int) tuples - rewards should sum to ~100%
    /// - data_providers: list of (pubkey: str, reward_pct: int) tuples - rewards should sum to ~100%
    ///
    /// Percentages are in frac64 format (10_000_000 = 100%)
    fn add_checkpoint(
        &mut self,
        coordinator_index: usize,
        crunch_pubkey: String,
        epoch: u64,
        crunchers: Vec<(u32, u64)>,
        compute_providers: Vec<(String, u64)>,
        data_providers: Vec<(String, u64)>,
    ) -> PyResult<()> {
        use coordinator_pool::state::emission_checkpoint::{
            ComputeProviderReward, CruncherReward, DataProviderReward, EmissionCheckpoint,
            MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT, MAX_CRUNCHERS_PER_CHECKPOINT,
            MAX_DATA_PROVIDERS_PER_CHECKPOINT,
        };

        if coordinator_index >= MAX_COORDINATORS {
            return Err(PyErr::new::<pyo3::exceptions::PyValueError, _>(format!(
                "Coordinator index {} out of range",
                coordinator_index
            )));
        }

        let crunch = Pubkey::from_str(&crunch_pubkey).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid crunch pubkey: {}", e))
        })?;

        // Get current checkpoint count for this coordinator
        let count = self.inner.checkpoint_events.checkpoint_counts[coordinator_index] as usize;

        if count >= coordinator_pool::state::emission_checkpoint::MAX_CHECKPOINTS_PER_COORDINATOR {
            return Err(PyErr::new::<pyo3::exceptions::PyValueError, _>(format!(
                "Maximum checkpoints ({}) reached for coordinator {}",
                coordinator_pool::state::emission_checkpoint::MAX_CHECKPOINTS_PER_COORDINATOR,
                coordinator_index
            )));
        }

        // Create cruncher emissions array
        let mut cruncher_emissions = [CruncherReward {
            reward_pct: 0,
            cruncher_index: 0,
            _padding: [0; 4],
        }; MAX_CRUNCHERS_PER_CHECKPOINT];

        for (i, (cruncher_idx, reward)) in crunchers.iter().enumerate() {
            if i >= MAX_CRUNCHERS_PER_CHECKPOINT {
                break;
            }
            cruncher_emissions[i] = CruncherReward {
                reward_pct: *reward,
                cruncher_index: *cruncher_idx,
                _padding: [0; 4],
            };
        }

        // Create compute provider emissions array
        let mut compute_emissions = [ComputeProviderReward {
            reward_pct: 0,
            provider: Pubkey::default(),
        }; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT];

        for (i, (pubkey_str, reward)) in compute_providers.iter().enumerate() {
            if i >= MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT {
                break;
            }
            let pubkey = Pubkey::from_str(&pubkey_str).unwrap_or_default();
            compute_emissions[i] = ComputeProviderReward {
                reward_pct: *reward,
                provider: pubkey,
            };
        }

        // Create data provider emissions array
        let mut data_emissions = [DataProviderReward {
            reward_pct: 0,
            provider: Pubkey::default(),
        }; MAX_DATA_PROVIDERS_PER_CHECKPOINT];

        for (i, (pubkey_str, reward)) in data_providers.iter().enumerate() {
            if i >= MAX_DATA_PROVIDERS_PER_CHECKPOINT {
                break;
            }
            let pubkey = Pubkey::from_str(&pubkey_str).unwrap_or_default();
            data_emissions[i] = DataProviderReward {
                reward_pct: *reward,
                provider: pubkey,
            };
        }

        // Create the checkpoint
        let checkpoint = EmissionCheckpoint {
            crunch,
            epoch,
            crunchers: cruncher_emissions,
            compute_providers: compute_emissions,
            data_providers: data_emissions,
        };

        // Write checkpoint to buffer
        self.inner.checkpoint_events.checkpoints[coordinator_index][count] = checkpoint;

        // Increment count
        self.inner.checkpoint_events.checkpoint_counts[coordinator_index] += 1;

        Ok(())
    }

    fn __repr__(&self) -> String {
        format!(
            "EmissionCheckpointsBuffer(last_processed_epoch={})",
            self.inner.last_processed_epoch
        )
    }
}

/// Python wrapper for CoordinatorPoolData
#[pyclass]
pub struct CoordinatorPool {
    inner: RustCoordinatorPoolData,
}

#[pymethods]
impl CoordinatorPool {
    #[new]
    fn new() -> Self {
        // Manually construct a zeroed pool similar to Default implementation
        Self {
            inner: RustCoordinatorPoolData {
                last_updated_epoch: 0,
                claimable_rewards: 0,
                coordinators: [Pubkey::default(); MAX_COORDINATORS],
                del_state: [RustDelegationState {
                    total_delegation: 0,
                    delta_delegation: 0,
                }; MAX_COORDINATORS],
                self_del_state: [RustDelegationState {
                    total_delegation: 0,
                    delta_delegation: 0,
                }; MAX_COORDINATORS],
                coordinator_emissions_config: [RustCoordinatorEmissionConfig {
                    coordinator_pct: 0,
                    staker_pct: 0,
                    crunch_fund_pct: 0,
                }; MAX_COORDINATORS],
                coordinator_crunch_fund_config: [[RustCrunchFundConfig {
                    crunch: Pubkey::default(),
                    cruncher_emission_amount: 0,
                    dataprovider_emission_amount: 0,
                    compute_provider_emission_amount: 0,
                }; MAX_CRUNCHES_PER_COORDINATOR];
                    MAX_COORDINATORS],
                fund_budget: [RustFundBudget {
                    crunch_balance: 0,
                    coordinator_balance: 0,
                    delegator_balance: 0,
                    num_events: 0,
                    events: [RustFundBudgetEvent {
                        epoch: 0,
                        crunch_emission: 0,
                        coordinator_emission: 0,
                        delegator_emission: 0,
                        crunch_spent: 0,
                        coordinator_spent: 0,
                        delegator_spent: 0,
                    }; MAX_EVENTS],
                }; MAX_COORDINATORS],
                events: [RustEvent {
                    epoch: 0,
                    total_emission: 0,
                    extra_space: [0; 7],
                    event_data: [RustCoordinatorEventData {
                        self_reward_ratio: 0,
                        other_reward_ratio: 0,
                        crunch_rewards: RustCrunchRewards {
                            crunchers: [RustCruncherRewardClaim {
                                amount: 0,
                                cruncher: 0,
                                claimed: 0,
                                _padding2: [0; 3],
                            }; MAX_CRUNCHERS_PER_EVENT],
                            data_providers: [RustProviderRewardClaim {
                                amount: 0,
                                wallet: Pubkey::default(),
                                claimed: 0,
                                _padding: [0; 7],
                            };
                                MAX_DATA_PROVIDERS_PER_EVENT],
                            compute_providers: [RustProviderRewardClaim {
                                amount: 0,
                                wallet: Pubkey::default(),
                                claimed: 0,
                                _padding: [0; 7],
                            };
                                MAX_COMPUTE_PROVIDERS_PER_EVENT],
                        },
                    }; MAX_COORDINATORS],
                }; MAX_EVENTS],
                num_events: 0,
                num_slash_events: [0; MAX_COORDINATORS],
            },
        }
    }

    #[getter]
    fn last_updated_epoch(&self) -> u64 {
        self.inner.last_updated_epoch
    }

    #[getter]
    fn claimable_rewards(&self) -> u64 {
        self.inner.claimable_rewards
    }

    #[getter]
    fn num_events(&self) -> u64 {
        self.inner.num_events
    }

    /// Add coordinator to the pool (delegates to Rust implementation)
    fn add_coordinator(&mut self, coordinator_pubkey: &str) -> PyResult<usize> {
        let pubkey = Pubkey::from_str(coordinator_pubkey).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid pubkey: {}", e))
        })?;
        self.inner
            .add_coordinator(pubkey)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    /// Get coordinator index by pubkey
    fn get_coordinator_index(&self, coordinator_pubkey: &str) -> PyResult<usize> {
        let pubkey = Pubkey::from_str(coordinator_pubkey).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid pubkey: {}", e))
        })?;
        self.inner
            .get_coordinator_index(&pubkey)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    /// Check if coordinator is active
    fn is_active_coordinator(
        &self,
        coordinator_index: usize,
        coordinator_min_active_stake: u64,
        coordinator_min_activation_selfstake: u64,
    ) -> bool {
        self.inner.is_active_coordinator(
            coordinator_index,
            coordinator_min_active_stake,
            coordinator_min_activation_selfstake,
        )
    }

    /// Get delegation state for a coordinator (other delegations)
    fn get_delegation_state(&self, coordinator_index: usize) -> DelegationState {
        self.inner.del_state[coordinator_index].into()
    }

    /// Get self-delegation state for a coordinator
    fn get_self_delegation_state(&self, coordinator_index: usize) -> DelegationState {
        self.inner.self_del_state[coordinator_index].into()
    }

    /// Set delegation state for a coordinator
    fn set_delegation_state(&mut self, coordinator_index: usize, state: DelegationState) {
        self.inner.del_state[coordinator_index] = state.into();
    }

    /// Set self-delegation state for a coordinator
    fn set_self_delegation_state(&mut self, coordinator_index: usize, state: DelegationState) {
        self.inner.self_del_state[coordinator_index] = state.into();
    }

    /// Add delegation (updates delta)
    fn add_delegation(
        &mut self,
        coordinator_pk: &str,
        staker_pk: &str,
        amount: u64,
    ) -> PyResult<()> {
        let coordinator_pubkey = Pubkey::from_str(coordinator_pk).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid pubkey: {}", e))
        })?;
        let staker_pubkey = Pubkey::from_str(staker_pk).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid pubkey: {}", e))
        })?;
        self.inner
            .add_delegation(&coordinator_pubkey, &staker_pubkey, amount);
        Ok(())
    }

    /// Remove delegation (updates delta)
    fn remove_delegation(
        &mut self,
        coordinator_pk: &str,
        staker_pk: &str,
        amount: u64,
    ) -> PyResult<()> {
        let coordinator_pubkey = Pubkey::from_str(coordinator_pk).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid pubkey: {}", e))
        })?;
        let staker_pubkey = Pubkey::from_str(staker_pk).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid pubkey: {}", e))
        })?;
        self.inner
            .remove_delegation(&coordinator_pubkey, &staker_pubkey, amount, 10_000, true); // TODO: add min_amount_for_coordinator and has_active_crunch
        Ok(())
    }

    /// Get coordinator emission config
    fn get_emission_config(&self, coordinator_index: usize) -> CoordinatorEmissionConfig {
        self.inner.coordinator_emissions_config[coordinator_index].into()
    }

    /// Set coordinator emission config
    fn set_emission_config(&mut self, coordinator_index: usize, config: CoordinatorEmissionConfig) {
        self.inner.coordinator_emissions_config[coordinator_index] = config.into();
    }

    /// Get fund budget for a coordinator
    fn get_fund_budget(&self, coordinator_index: usize) -> FundBudget {
        FundBudget {
            inner: self.inner.fund_budget[coordinator_index],
        }
    }

    /// Drain crunch balance for emission checkpoint
    /// This is a simpler, safer method that just drains the balance
    fn drain_crunch_balance(&mut self, coordinator_index: usize, amount: u64) -> PyResult<u64> {
        if coordinator_index >= MAX_COORDINATORS {
            return Err(PyErr::new::<pyo3::exceptions::PyValueError, _>(
                "Invalid coordinator index",
            ));
        }

        let available = self.inner.fund_budget[coordinator_index].crunch_balance;
        let actual_amount = std::cmp::min(amount, available);

        if actual_amount > 0 {
            self.inner.fund_budget[coordinator_index]
                .deduct_crunch_balance(actual_amount)
                .map_err(|e| {
                    PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e))
                })?;
        }

        Ok(actual_amount)
    }

    /// Create an emission checkpoint by draining crunch fund balance
    /// Returns the checkpoint with actual amounts distributed
    fn add_emission_checkpoint(
        &mut self,
        coordinator_index: usize,
        epoch: u64,
        requested_amount: u64,
        crunchers: Vec<EmissionCheckpointParticipant>,
        compute_providers: Vec<EmissionCheckpointParticipant>,
        data_providers: Vec<EmissionCheckpointParticipant>,
    ) -> PyResult<EmissionCheckpoint> {
        if coordinator_index >= MAX_COORDINATORS {
            return Err(PyErr::new::<pyo3::exceptions::PyValueError, _>(
                "Invalid coordinator index",
            ));
        }

        // Calculate total requested distribution
        let total_requested: u64 = crunchers.iter().map(|c| c.reward).sum::<u64>()
            + compute_providers.iter().map(|c| c.reward).sum::<u64>()
            + data_providers.iter().map(|d| d.reward).sum::<u64>();

        // Get available balance
        let available = self.inner.fund_budget[coordinator_index].crunch_balance;

        // Determine actual amount to drain
        let actual_amount = std::cmp::min(requested_amount, available);
        let actual_amount = std::cmp::min(actual_amount, total_requested);

        if actual_amount == 0 {
            return Ok(EmissionCheckpoint {
                epoch,
                coordinator_index,
                total_amount: 0,
                crunchers: vec![],
                compute_providers: vec![],
                data_providers: vec![],
            });
        }

        // Drain the balance using the safer method
        let drained = self.drain_crunch_balance(coordinator_index, actual_amount)?;

        // Scale distributions proportionally
        let scale_factor = if total_requested > 0 {
            drained as f64 / total_requested as f64
        } else {
            0.0
        };

        let scaled_crunchers = crunchers
            .into_iter()
            .map(|c| EmissionCheckpointParticipant {
                participant_id: c.participant_id,
                reward: (c.reward as f64 * scale_factor) as u64,
            })
            .filter(|c| c.reward > 0)
            .collect();

        let scaled_compute = compute_providers
            .into_iter()
            .map(|c| EmissionCheckpointParticipant {
                participant_id: c.participant_id,
                reward: (c.reward as f64 * scale_factor) as u64,
            })
            .filter(|c| c.reward > 0)
            .collect();

        let scaled_data = data_providers
            .into_iter()
            .map(|d| EmissionCheckpointParticipant {
                participant_id: d.participant_id,
                reward: (d.reward as f64 * scale_factor) as u64,
            })
            .filter(|d| d.reward > 0)
            .collect();

        Ok(EmissionCheckpoint {
            epoch,
            coordinator_index,
            total_amount: drained,
            crunchers: scaled_crunchers,
            compute_providers: scaled_compute,
            data_providers: scaled_data,
        })
    }

    /// Calculate effective stake for a coordinator
    fn calculate_coordinator_effective_stake(
        &mut self,
        coordinator_index: usize,
        max_effective_stake: u64,
    ) -> u64 {
        self.inner
            .calculate_coordinator_effective_stake(coordinator_index, max_effective_stake)
    }

    /// Calculate total effective stake for base emissions
    fn calculate_base_emission_effective_stake(
        &mut self,
        max_effective_stake: u64,
        coordinator_min_active_stake: u64,
        coordinator_min_activation_selfstake: u64,
    ) -> u64 {
        self.inner.calculate_base_emmission_effective_stake(
            max_effective_stake,
            coordinator_min_active_stake,
            coordinator_min_activation_selfstake,
        )
    }

    /// Advance epoch
    #[pyo3(signature = (base_emission, current_epoch, max_effective_stake, coordinator_fund_pct, staker_fund_pct, coordinator_min_activation_selfstake, coordinator_min_active_stake, emission_checkpoints_buffer, season=None))]
    fn advance_epoch(
        &mut self,
        base_emission: u64,
        current_epoch: u64,
        max_effective_stake: u64,
        coordinator_fund_pct: u64,
        staker_fund_pct: u64,
        coordinator_min_activation_selfstake: u64,
        coordinator_min_active_stake: u64,
        emission_checkpoints_buffer: &mut EmissionCheckpointsBuffer,
        season: Option<Season>,
    ) -> PyResult<()> {
        // Convert Python Season to Rust Season (if provided)
        let rust_season = season.map(|s| s.inner);

        let params = RustAdvanceEpochParams {
            base_emission,
            current_epoch,
            season: rust_season,
            max_effective_stake,
            coordinator_fund_pct,
            staker_fund_pct,
            coordinator_min_activation_selfstake,
            coordinator_min_active_stake,
            emission_checkpoints_buffer: &mut emission_checkpoints_buffer.inner,
        };

        self.inner
            .advance(params)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    /// Get an event by index (uses circular buffer with modulo MAX_EVENTS)
    fn get_event(&self, index: usize) -> Event {
        Event {
            inner: *self.inner.get_event(index),
        }
    }

    /// Advance delta delegation (apply deltas to totals)
    fn advance_delta_delegation(&mut self) -> PyResult<()> {
        self.inner
            .advance_delta_delegation()
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    /// Assert that the pool is up to date with the current epoch
    fn assert_up_to_date(&self, current_epoch: u64) -> PyResult<()> {
        self.inner
            .assert_up_to_date(current_epoch)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    /// Get coordinator pubkey as string
    fn get_coordinator_pubkey(&self, coordinator_index: usize) -> String {
        self.inner.coordinators[coordinator_index].to_string()
    }

    /// Get total delegation (self + other) for a coordinator
    fn get_total_delegation(&self, coordinator_index: usize) -> u64 {
        self.inner.del_state[coordinator_index].total_delegation
            + self.inner.self_del_state[coordinator_index].total_delegation
    }

    /// Get all delegation states for all coordinators
    fn get_all_delegation_states(&self) -> Vec<DelegationState> {
        self.inner.del_state.iter().map(|s| (*s).into()).collect()
    }

    /// Get all self-delegation states for all coordinators
    fn get_all_self_delegation_states(&self) -> Vec<DelegationState> {
        self.inner
            .self_del_state
            .iter()
            .map(|s| (*s).into())
            .collect()
    }

    /// Get all events
    fn get_all_events(&self) -> Vec<Event> {
        (0..self.inner.num_events as usize)
            .map(|i| Event {
                inner: *self.inner.get_event(i),
            })
            .collect()
    }

    /// Get all fund budgets for all coordinators
    fn get_all_fund_budgets(&self) -> Vec<FundBudget> {
        self.inner
            .fund_budget
            .iter()
            .map(|fb| FundBudget { inner: *fb })
            .collect()
    }

    /// Get all coordinator emission configs
    fn get_all_emission_configs(&self) -> Vec<CoordinatorEmissionConfig> {
        self.inner
            .coordinator_emissions_config
            .iter()
            .map(|c| (*c).into())
            .collect()
    }

    /// Set a crunch fund config for a specific coordinator
    /// Uses the Rust method which handles finding/creating slots automatically
    fn set_crunch_fund_config(
        &mut self,
        coordinator_index: usize,
        config: CrunchEmissionConfig,
    ) -> PyResult<()> {
        if coordinator_index >= MAX_COORDINATORS {
            return Err(PyErr::new::<pyo3::exceptions::PyValueError, _>(format!(
                "Coordinator index {} out of range",
                coordinator_index
            )));
        }

        let coordinator_pubkey = self.inner.coordinators[coordinator_index];
        let crunch_pubkey = Pubkey::from_str(&config.crunch).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid crunch pubkey: {}", e))
        })?;

        self.inner
            .set_crunch_fund_config(
                &coordinator_pubkey,
                &crunch_pubkey,
                config.cruncher_emission_amount,
                config.dataprovider_emission_amount,
                config.compute_provider_emission_amount,
            )
            .map_err(|e| {
                PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!(
                    "Failed to set crunch fund config: {}",
                    e
                ))
            })?;

        Ok(())
    }

    /// Add a crunch fund config for a coordinator
    /// This is an alias for set_crunch_fund_config since the Rust method handles updates/inserts
    fn add_crunch_fund_config(
        &mut self,
        coordinator_index: usize,
        config: CrunchEmissionConfig,
    ) -> PyResult<()> {
        self.set_crunch_fund_config(coordinator_index, config)
    }

    /// Get crunch fund configs for a specific coordinator
    fn get_crunch_fund_configs(
        &self,
        coordinator_index: usize,
    ) -> PyResult<Vec<CrunchEmissionConfig>> {
        if coordinator_index >= MAX_COORDINATORS {
            return Err(PyErr::new::<pyo3::exceptions::PyValueError, _>(format!(
                "Coordinator index {} out of range",
                coordinator_index
            )));
        }

        let configs: Vec<CrunchEmissionConfig> = self.inner.coordinator_crunch_fund_config
            [coordinator_index]
            .iter()
            .filter(|c| c.crunch != Pubkey::default()) // Only return non-default configs
            .map(|c| (*c).into())
            .collect();

        Ok(configs)
    }

    /// Get all crunch fund configs for all coordinators
    fn get_all_crunch_fund_configs(&self) -> Vec<Vec<CrunchEmissionConfig>> {
        self.inner
            .coordinator_crunch_fund_config
            .iter()
            .map(|coord_configs| {
                coord_configs
                    .iter()
                    .filter(|c| c.crunch != Pubkey::default())
                    .map(|c| (*c).into())
                    .collect()
            })
            .collect()
    }

    /// Get all coordinator pubkeys as strings
    fn get_all_coordinator_pubkeys(&self) -> Vec<String> {
        self.inner
            .coordinators
            .iter()
            .map(|pk| pk.to_string())
            .collect()
    }

    /// Derive coordinator accounts (stake_account, positions_account)
    #[staticmethod]
    fn derive_coordinator_accounts(coordinator_pubkey: &str) -> PyResult<(String, String)> {
        let coordinator = Pubkey::from_str(coordinator_pubkey).map_err(|e| {
            PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid pubkey: {}", e))
        })?;

        let (stake_account, positions_account) =
            RustCoordinatorPoolData::derive_coordinator_accounts(&coordinator);

        Ok((stake_account.to_string(), positions_account.to_string()))
    }

    fn __repr__(&self) -> String {
        format!(
            "CoordinatorPool(epoch={}, events={}, claimable_rewards={})",
            self.inner.last_updated_epoch, self.inner.num_events, self.inner.claimable_rewards
        )
    }
}

/// Helper function to calculate coordinator emission
#[pyfunction]
fn calculate_coordinator_emission(tes: u64, ces: u64, emission: u64) -> u64 {
    rust_calculate_coordinator_emission(tes, ces, emission)
}

/// Helper function to get the FRAC_64_MULTIPLIER constant
#[pyfunction]
fn frac64_multiplier() -> u64 {
    FRAC_64_MULTIPLIER
}

/// Helper function to convert percentage to frac64 format
#[pyfunction]
fn pct_to_frac64(percentage: f64) -> u64 {
    (percentage * FRAC_64_MULTIPLIER as f64 / 100.0) as u64
}

/// Helper function to convert frac64 to percentage
#[pyfunction]
fn frac64_to_pct(frac64_value: u64) -> f64 {
    frac64_value as f64 * 100.0 / FRAC_64_MULTIPLIER as f64
}

/// Derive coordinator accounts (stake_account, positions_account)
#[pyfunction]
fn derive_coordinator_accounts(coordinator_pubkey: &str) -> PyResult<(String, String)> {
    let coordinator = Pubkey::from_str(coordinator_pubkey).map_err(|e| {
        PyErr::new::<pyo3::exceptions::PyValueError, _>(format!("Invalid pubkey: {}", e))
    })?;

    let (stake_account, positions_account) =
        RustCoordinatorPoolData::derive_coordinator_accounts(&coordinator);

    Ok((stake_account.to_string(), positions_account.to_string()))
}

/// Python module
#[pymodule]
fn crunch_modeling(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_class::<FundBudget>()?;
    m.add_class::<FundBudgetEvent>()?;
    m.add_class::<DelegationState>()?;
    m.add_class::<Season>()?;
    m.add_class::<CoordinatorEmissionConfig>()?;
    m.add_class::<CrunchEmissionConfig>()?;
    m.add_class::<EmissionBuckets>()?;
    m.add_class::<EmissionCheckpointParticipant>()?;
    m.add_class::<EmissionCheckpoint>()?;
    m.add_class::<EmissionCheckpointsBuffer>()?;
    m.add_class::<CruncherRewardClaim>()?;
    m.add_class::<ProviderRewardClaim>()?;
    m.add_class::<CrunchRewards>()?;
    m.add_class::<CoordinatorEventData>()?;
    m.add_class::<Event>()?;
    m.add_class::<CoordinatorPool>()?;
    m.add_function(wrap_pyfunction!(calculate_coordinator_emission, m)?)?;
    m.add_function(wrap_pyfunction!(frac64_multiplier, m)?)?;
    m.add_function(wrap_pyfunction!(pct_to_frac64, m)?)?;
    m.add_function(wrap_pyfunction!(frac64_to_pct, m)?)?;
    m.add_function(wrap_pyfunction!(derive_coordinator_accounts, m)?)?;
    Ok(())
}
