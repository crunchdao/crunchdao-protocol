use {
    crate::{
        coordinator_helpers::instructions::helpers::{config_pda, coordinator_pda, crunch_pda},
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

pub async fn approve_coordinator(
    banks_client: &mut BanksClient,
    admin: &Keypair,
    coordinator_authority: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let coordinator = coordinator_pda(coordinator_authority);

    let accounts = coordinator::accounts::ApproveCoordinator {
        signer: admin.pubkey(),
        coordinator,
        coordinator_authority: *coordinator_authority,
        config: config_pda(),
        system_program: system_program::ID,
    };

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data: coordinator::instruction::ApproveCoordinator {}.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &admin.pubkey(),
        &[admin],
        "Approve coordinator",
    )
    .await
}

pub async fn reject_coordinator(
    banks_client: &mut BanksClient,
    admin: &Keypair,
    coordinator_authority: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let coordinator = coordinator_pda(coordinator_authority);

    let accounts = coordinator::accounts::RejectCoordinator {
        signer: admin.pubkey(),
        coordinator,
        coordinator_authority: *coordinator_authority,
        config: config_pda(),
        system_program: system_program::ID,
    };

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data: coordinator::instruction::RejectCoordinator {}.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &admin.pubkey(),
        &[admin],
        "Reject coordinator",
    )
    .await
}

pub async fn coordinator_foundation_takeover(
    banks_client: &mut BanksClient,
    admin: &Keypair,
    crunch_name: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let crunch = crunch_pda(crunch_name);
    let admin_coordinator = coordinator_pda(&admin.pubkey());

    let accounts = coordinator::accounts::CoordinatorFoundationTakeover {
        signer: admin.pubkey(),
        crunch,
        coordinator: admin_coordinator,
        config: config_pda(),
        system_program: system_program::ID,
    };

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data: coordinator::instruction::CoordinatorFoundationTakeover {
            _crunch_name: crunch_name.to_string(),
        }
        .data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &admin.pubkey(),
        &[admin],
        "Coordinator foundation takeover",
    )
    .await
}
