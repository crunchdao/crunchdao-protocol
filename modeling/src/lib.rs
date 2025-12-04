use coordinator_pool::state::fund_budget::{FundBudget as RustFundBudget, FundBudgetEvent as RustFundBudgetEvent};
use pyo3::prelude::*;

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
            .add_emissions(epoch, crunch_emission, coordinator_emission, delegator_emission)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    fn expire_old_emissions(&mut self) -> PyResult<()> {
        self.inner
            .expire_old_emissions()
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
    }

    fn deduct_crunch_balance(&mut self, amount: u64) -> PyResult<()> {
        self.inner
            .deduct_crunch_balance(amount)
            .map_err(|e| PyErr::new::<pyo3::exceptions::PyRuntimeError, _>(format!("{:?}", e)))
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

/// Python module
#[pymodule]
fn crunch_modeling(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_class::<FundBudget>()?;
    m.add_class::<FundBudgetEvent>()?;
    Ok(())
}
