use anchor_lang::prelude::*;

#[event]
pub struct CrunchUpdated {
    pub crunch_pubkey: Pubkey,
}

#[event]
pub struct CrunchStarted {
    pub crunch_pubkey: Pubkey,
}

#[event]
pub struct CrunchEnded {
    pub crunch_pubkey: Pubkey,
}

#[event]
pub struct CrunchPaidout {
    pub crunch_pubkey: Pubkey,
}

#[event]
pub struct CruncherWalletPaidout {
    pub cruncher_pubkey: Pubkey,
}

#[event]
pub struct CruncherMarginsPaidout {
    pub cruncher_pubkey: Pubkey,
}
