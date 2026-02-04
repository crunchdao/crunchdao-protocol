use {
    crate::{
        coordinator_helpers::pda::{crunch_pda, smp_hotkey_pda},
        shared_helpers::pda as shared_pda,
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator::constants::CRUNCH_REGISTRATION_STATE_SEED,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

pub async fn register_cruncher(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    payer: &Keypair,
    crunch_name: &str,
    cruncher_name: String,
    hotkey: Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let crunch = crunch_pda(crunch_name);
    let (cruncher, _) = shared_pda::cruncher_pda(&signer.pubkey());
    let (payout_claim_record, _) = shared_pda::checkpoint_claim_record_pda(&crunch, &cruncher);

    let crunch_registration_state = Pubkey::find_program_address(
        &[CRUNCH_REGISTRATION_STATE_SEED.as_bytes(), crunch.as_ref()],
        &coordinator::ID,
    )
    .0;

    let (smp_hotkey_pda, _) = smp_hotkey_pda(&signer.pubkey());

    let accounts = coordinator::accounts::RegisterCruncher {
        signer: signer.pubkey(),
        payer: payer.pubkey(),
        cruncher,
        payout_claim_record,
        crunch_registration_state,
        smp_hotkey: smp_hotkey_pda,
        crunch,
        system_program: system_program::ID,
    };

    let data = coordinator::instruction::RegisterCruncher {
        _crunch_name: crunch_name.to_string(),
        name: cruncher_name,
        smp_hotkey: hotkey,
    };

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer, signer],
        "Register Cruncher",
    )
    .await
}
