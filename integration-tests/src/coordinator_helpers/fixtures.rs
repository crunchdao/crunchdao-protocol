use {
    anchor_lang::{prelude::*, AccountSerialize},
    bytemuck::from_bytes_mut,
    coordinator::{
        constants::{
            CHECKPOINT_CLAIM_RECORD_SEED, CRUNCHER_SEED, CRUNCH_MODELS_CONFIG_SEED,
            CRUNCH_MODELS_SEED, CRUNCH_SEED, MODEL_SEED,
        },
        state::{
            crunch::Crunch, crunch_models::CrunchModelsConfig,
            crunch_models_zerocopy::CrunchModelsZeroCopy, cruncher::Cruncher,
        },
    },
    shared::checkpoint::CheckpointClaimRecord,
    solana_program_test::ProgramTestContext,
    solana_sdk::{
        account::{Account, AccountSharedData},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    std::mem,
};

pub struct CrunchFixture {
    pub crunch_name: String,
    pub model_id: String,
    pub crunch_pubkey: Pubkey,
    pub cruncher_pubkey: Pubkey,
    pub claim_record_pubkey: Pubkey,
    pub claim_record: CheckpointClaimRecord,
    pub model_pubkey: Pubkey,
    pub crunch_models_pubkey: Pubkey,
    pub crunch_models_bump: u8,
    pub crunch_models_config_pubkey: Pubkey,
    pub crunch_models_config_bump: u8,
    pub zero_copy_pubkey: Pubkey,
}

pub async fn setup_crunch_fixture(
    context: &mut ProgramTestContext,
    signer: &Keypair,
    _payer: &Keypair,
    crunch_name: &str,
    model_id: &str,
) -> CrunchFixture {
    let (crunch_pubkey, crunch_bump) = Pubkey::find_program_address(
        &[CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        &coordinator::ID,
    );

    let crunch_account = Crunch {
        coordinator: signer.pubkey(),
        bump: crunch_bump,
        reward_vault_authority_bump: 0,
        reward_vault: Pubkey::new_unique(),
        reward_vault_bump: 0,
        state: shared::crunch::CrunchState::Started,
        last_checkpoint_index: 0,
        max_models_per_cruncher: 5,
        payout_amount: 0,
        coordinator_node_ip: String::from(""),
        name: crunch_name.to_string(),
        crunchers: Vec::new(),
    };
    store_anchor_account(context, &crunch_pubkey, &crunch_account, coordinator::ID);

    let (cruncher_pubkey, cruncher_bump) = Pubkey::find_program_address(
        &[CRUNCHER_SEED.as_bytes(), signer.pubkey().as_ref()],
        &coordinator::ID,
    );
    let cruncher_account = Cruncher {
        bump: cruncher_bump,
        initialized: true,
        owner: signer.pubkey(),
        wallet: signer.pubkey(),
        name: "test-cruncher".to_string(),
    };
    store_anchor_account(
        context,
        &cruncher_pubkey,
        &cruncher_account,
        coordinator::ID,
    );

    let (claim_record_pubkey, claim_bump) = Pubkey::find_program_address(
        &[
            CHECKPOINT_CLAIM_RECORD_SEED.as_bytes(),
            crunch_pubkey.as_ref(),
            cruncher_pubkey.as_ref(),
        ],
        &coordinator::ID,
    );
    let claim_record = CheckpointClaimRecord {
        cruncher_index: 0,
        crunch: crunch_pubkey,
        checkpoint_index: 0,
        bump: claim_bump,
    };
    store_anchor_account(
        context,
        &claim_record_pubkey,
        &claim_record,
        coordinator::ID,
    );

    let zero_copy_key = Keypair::new();
    let mut zero_copy_body = vec![0u8; mem::size_of::<CrunchModelsZeroCopy>()];
    {
        let zero_copy: &mut CrunchModelsZeroCopy = from_bytes_mut(&mut zero_copy_body);
        zero_copy.crunch_id = crunch_pubkey;
        zero_copy.next_model_id = 0;
    }
    let mut zero_copy_data = Vec::with_capacity(8 + zero_copy_body.len());
    zero_copy_data.extend_from_slice(&CrunchModelsZeroCopy::DISCRIMINATOR);
    zero_copy_data.extend_from_slice(&zero_copy_body);
    let rent = solana_sdk::rent::Rent::default().minimum_balance(zero_copy_data.len());
    context.set_account(
        &zero_copy_key.pubkey(),
        &AccountSharedData::from(Account {
            lamports: rent,
            data: zero_copy_data,
            owner: coordinator::ID,
            executable: false,
            rent_epoch: 0,
        }),
    );

    let (crunch_models_config_pubkey, crunch_models_config_bump) = Pubkey::find_program_address(
        &[CRUNCH_MODELS_CONFIG_SEED.as_bytes(), crunch_pubkey.as_ref()],
        &coordinator::ID,
    );

    let crunch_models_config = CrunchModelsConfig {
        bump: crunch_models_config_bump,
        crunch_models_address: Some(zero_copy_key.pubkey()),
    };
    store_anchor_account(
        context,
        &crunch_models_config_pubkey,
        &crunch_models_config,
        coordinator::ID,
    );

    let (model_pubkey, _) = Pubkey::find_program_address(
        &[
            MODEL_SEED.as_bytes(),
            cruncher_pubkey.as_ref(),
            model_id.as_bytes(),
        ],
        &coordinator::ID,
    );
    let (crunch_models_pubkey, crunch_models_bump) = Pubkey::find_program_address(
        &[CRUNCH_MODELS_SEED.as_bytes(), crunch_pubkey.as_ref()],
        &coordinator::ID,
    );

    CrunchFixture {
        crunch_name: crunch_name.to_string(),
        model_id: model_id.to_string(),
        crunch_pubkey,
        cruncher_pubkey,
        claim_record_pubkey,
        claim_record,
        model_pubkey,
        crunch_models_pubkey,
        crunch_models_bump,
        crunch_models_config_pubkey,
        crunch_models_config_bump,
        zero_copy_pubkey: zero_copy_key.pubkey(),
    }
}

pub fn store_anchor_account<T: AccountSerialize + anchor_lang::Discriminator>(
    context: &mut ProgramTestContext,
    pubkey: &Pubkey,
    account: &T,
    owner: Pubkey,
) {
    let mut data = Vec::new();
    account.try_serialize(&mut data).unwrap();
    let rent = solana_sdk::rent::Rent::default().minimum_balance(data.len());
    context.set_account(
        pubkey,
        &AccountSharedData::from(Account {
            lamports: rent,
            data,
            owner,
            executable: false,
            rent_epoch: 0,
        }),
    );
}
