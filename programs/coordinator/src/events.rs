use anchor_lang::prelude::*;

use crate::FunctionType;

#[event]
pub struct CrunchUpdated {
    pub crunchn_pubkey: Pubkey,
}

#[event]
pub struct CrunchStarted {
    pub crunch_pubkey: Pubkey
}

#[event]
pub struct CrunchEnded {
    pub crunch_pubkey: Pubkey
}

#[event]
pub struct CrunchPaidout {
    pub crunch_pubkey: Pubkey
}

#[event]
pub struct CruncherWalletPaidout {
    pub cruncher_pubkey: Pubkey
}

#[event]
pub struct CruncherMarginsPaidout {
    pub cruncher_pubkey: Pubkey
}

#[event]
pub struct AggregatorPromoted {
    pub crunch_pubkey: Pubkey,
    pub aggregator_pubkey: Pubkey,
}

#[event]
pub struct AggregatorAdded {
    pub crunch_pubkey: Pubkey,
    pub aggregator_pubkey: Pubkey,
}

pub struct AggregatorConfigChanged {
    pub crunch_pubkey: Pubkey,
    pub function: FunctionType,
    pub models: Vec<String>,
}
