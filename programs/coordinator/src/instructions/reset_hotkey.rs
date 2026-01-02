use anchor_lang::prelude::*;

use crate::{
    constants::{ANCHOR_DISCRIMINATOR, SMP_HOTKEY},
    state::SmpHotkey,
};

#[derive(Accounts)]
pub struct ResetHotkey<'info> {
    #[account()]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        init_if_needed,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + SmpHotkey::INIT_SPACE,
        seeds = [SMP_HOTKEY.as_bytes(), signer.key().as_ref()],
        bump,
    )]
    pub smp_hotkey: Account<'info, SmpHotkey>,

    pub system_program: Program<'info, System>,
}

pub fn reset_hotkey(ctx: Context<ResetHotkey>, hotkey: Pubkey) -> Result<()> {
    let signer = &ctx.accounts.signer;
    let smp_hotkey = &mut ctx.accounts.smp_hotkey;

    if smp_hotkey.owner == Pubkey::default() {
        smp_hotkey.owner = signer.key();
    } else {
        require_eq!(smp_hotkey.owner, signer.key());
    }
    smp_hotkey.hotkey = hotkey;
    msg!("smp hotkey updated for owner {}", smp_hotkey.owner);
    Ok(())
}
