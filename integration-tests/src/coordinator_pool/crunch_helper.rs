use {
    shared::{crunch::CrunchState, CRUNCH_DISCRIMINATOR, ID as SHARED_ID},
    solana_program_test::ProgramTestContext,
    solana_sdk::{
        account::Account,
        account::AccountSharedData,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
};

pub fn started_crunch_account_data(coordinator: &Pubkey) -> Account {
    let account_size = 80;
    let rent = solana_sdk::rent::Rent::default();

    let mut data = vec![0u8; account_size];
    data[..8].copy_from_slice(&CRUNCH_DISCRIMINATOR);
    data[8..40].copy_from_slice(coordinator.as_ref());
    data[75] = CrunchState::Started as u8;

    let crunch_lamports = rent.minimum_balance(account_size);

    Account {
        lamports: crunch_lamports,
        data,
        owner: SHARED_ID,
        executable: false,
        rent_epoch: 0,
    }
}

pub fn create_started_crunch(context: &mut ProgramTestContext, coordinator: &Pubkey) -> Pubkey {
    let crunch = Keypair::new();
    let account = started_crunch_account_data(coordinator);
    context.set_account(&crunch.pubkey(), &AccountSharedData::from(account));
    crunch.pubkey()
}
