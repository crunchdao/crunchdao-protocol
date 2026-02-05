use crate::errors::ErrorCode;
use crate::state::Coordinator;
use crate::{
    constants::{ANCHOR_DISCRIMINATOR, CONFIG_SEED, SMP_HOTKEY},
    state::{CoordinatorConfig, SmpHotkey},
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct CreateHotkeyForCoordinator<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = coordinator_config.bump,
        constraint = coordinator_config.coordinator_admin_authority == signer.key() @ ErrorCode::OnlyAdminAllowed,
    )]
    pub coordinator_config: Account<'info, CoordinatorConfig>,

    #[account(
        init_if_needed,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + SmpHotkey::INIT_SPACE,
        seeds = [SMP_HOTKEY.as_bytes(), coordinator.owner.key().as_ref()],
        bump,
    )]
    pub smp_hotkey: Account<'info, SmpHotkey>,

    #[account()]
    pub coordinator: Account<'info, Coordinator>,

    pub system_program: Program<'info, System>,
}

pub fn create_hotkey_for_coordinator(
    ctx: Context<CreateHotkeyForCoordinator>,
    hotkey: Pubkey,
) -> Result<()> {
    let smp_hotkey = &mut ctx.accounts.smp_hotkey;
    let coordinator = &ctx.accounts.coordinator;

    if smp_hotkey.owner == Pubkey::default() {
        smp_hotkey.hotkey = hotkey;
        smp_hotkey.owner = coordinator.owner;
        msg!("hotkey created for owner {}", smp_hotkey.owner);
    }
    Ok(())
}
