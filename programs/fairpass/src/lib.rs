//! FairPass Lite: pay upfront into escrow, release money per unlocked module,
//! refund the rest on cancel, and keep aggregate creator stats on-chain.
//!
//! PDA seeds
//!   Course       ["course", course_id (u64 LE)]
//!   CreatorStats ["creator_stats", creator]
//!   Purchase     ["purchase", course, buyer]      (one purchase per buyer per course)
//!   Escrow ATA   ["escrow", purchase]             (SPL token account, authority = Purchase PDA)
use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

// Placeholder. Run `anchor keys sync` after the first build to replace it with your own.
declare_id!("4UJ8avmAvAveu7er1Kh7SnrYjhLhiDJdbko561Ltuo4f");

pub const NUM_MODULES: usize = 3;
/// USDC has 6 decimals: 3, 4 and 5 USDC.
pub const MODULE_PRICES: [u64; NUM_MODULES] = [3_000_000, 4_000_000, 5_000_000];

#[program]
pub mod fairpass {
    use super::*;

    /// Creates the course and the creator's stats account. Signer becomes the creator.
    pub fn initialize_course(ctx: Context<InitializeCourse>, course_id: u64) -> Result<()> {
        let course = &mut ctx.accounts.course;
        course.creator = ctx.accounts.creator.key();
        course.mint = ctx.accounts.mint.key();
        course.course_id = course_id;
        course.module_prices = MODULE_PRICES;
        course.bump = ctx.bumps.course;

        // CreatorStats is created on the creator's first course and reused for every later one,
        // so one creator can run many courses while all reputation counters stay in one account.
        // A fresh account is zero-initialised, so `creator == default` identifies first-time setup.
        let stats = &mut ctx.accounts.creator_stats;
        if stats.creator == Pubkey::default() {
            stats.creator = ctx.accounts.creator.key();
            stats.bump = ctx.bumps.creator_stats;
        }
        Ok(())
    }

    /// Moves the full course price from the buyer into the escrow token account.
    pub fn buy_course(ctx: Context<BuyCourse>) -> Result<()> {
        let course = &ctx.accounts.course;
        let total = course_total(course)?;

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.buyer_ata.to_account_info(),
                    to: ctx.accounts.escrow.to_account_info(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            total,
        )?;

        let now = Clock::get()?.unix_timestamp;
        let purchase = &mut ctx.accounts.purchase;
        purchase.buyer = ctx.accounts.buyer.key();
        purchase.creator = course.creator;
        purchase.course = course.key();
        purchase.course_id = course.course_id;
        purchase.total_paid = total;
        purchase.remaining_escrow = total;
        purchase.unlocked = [false; NUM_MODULES];
        purchase.status = PurchaseStatus::Active;
        purchase.created_at = now;
        purchase.bump = ctx.bumps.purchase;

        // Counting model: a Purchase PDA is unique per (course, buyer), so every
        // purchase is a unique buyer and unique_buyers == total_purchases.
        let stats = &mut ctx.accounts.creator_stats;
        stats.total_purchases = add(stats.total_purchases, 1)?;
        stats.unique_buyers = add(stats.unique_buyers, 1)?;
        stats.escrow_held = add(stats.escrow_held, total)?;

        emit!(PurchaseCreated {
            creator: course.creator,
            buyer: purchase.buyer,
            purchase: purchase.key(),
            amount: total,
            timestamp: now,
        });
        Ok(())
    }

    /// Releases one module's price from escrow to the creator. Modules unlock in order.
    pub fn unlock_module(ctx: Context<UnlockModule>, module_id: u8) -> Result<()> {
        let idx = module_id as usize;
        require!(idx < NUM_MODULES, FairPassError::InvalidModule);

        let purchase = &ctx.accounts.purchase;
        require!(purchase.status == PurchaseStatus::Active, FairPassError::PurchaseNotActive);
        require!(!purchase.unlocked[idx], FairPassError::ModuleAlreadyUnlocked);
        if idx > 0 {
            require!(purchase.unlocked[idx - 1], FairPassError::ModuleOutOfOrder);
        }

        let price = ctx.accounts.course.module_prices[idx];
        require!(purchase.remaining_escrow >= price, FairPassError::InsufficientEscrow);

        let course_key = ctx.accounts.course.key();
        let buyer_key = purchase.buyer;
        let bump = [purchase.bump];
        let seeds: &[&[u8]] = &[b"purchase", course_key.as_ref(), buyer_key.as_ref(), &bump];

        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.escrow.to_account_info(),
                    to: ctx.accounts.creator_ata.to_account_info(),
                    authority: ctx.accounts.purchase.to_account_info(),
                },
                &[seeds],
            ),
            price,
        )?;

        let purchase = &mut ctx.accounts.purchase;
        purchase.unlocked[idx] = true;
        purchase.remaining_escrow = sub(purchase.remaining_escrow, price)?;
        if purchase.unlocked.iter().all(|u| *u) {
            purchase.status = PurchaseStatus::Completed;
        }

        let stats = &mut ctx.accounts.creator_stats;
        match idx {
            0 => stats.module_1_unlocks = add(stats.module_1_unlocks, 1)?,
            1 => stats.module_2_unlocks = add(stats.module_2_unlocks, 1)?,
            _ => stats.module_3_unlocks = add(stats.module_3_unlocks, 1)?,
        }
        stats.total_paid_to_creator = add(stats.total_paid_to_creator, price)?;
        stats.escrow_held = sub(stats.escrow_held, price)?;

        emit!(ModuleUnlocked {
            creator: stats.creator,
            buyer: buyer_key,
            purchase: purchase.key(),
            module_id,
            transferred_amount: price,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }

    /// Refunds whatever is left in escrow to the buyer and closes the purchase.
    pub fn cancel_purchase(ctx: Context<CancelPurchase>) -> Result<()> {
        let purchase = &ctx.accounts.purchase;
        require!(purchase.status == PurchaseStatus::Active, FairPassError::PurchaseNotActive);

        let refund = purchase.remaining_escrow;
        let course_key = ctx.accounts.course.key();
        let buyer_key = purchase.buyer;
        let bump = [purchase.bump];
        let seeds: &[&[u8]] = &[b"purchase", course_key.as_ref(), buyer_key.as_ref(), &bump];

        if refund > 0 {
            token::transfer(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: ctx.accounts.escrow.to_account_info(),
                        to: ctx.accounts.buyer_ata.to_account_info(),
                        authority: ctx.accounts.purchase.to_account_info(),
                    },
                    &[seeds],
                ),
                refund,
            )?;
        }

        let purchase = &mut ctx.accounts.purchase;
        purchase.remaining_escrow = 0;
        purchase.status = PurchaseStatus::Cancelled;

        let stats = &mut ctx.accounts.creator_stats;
        stats.cancelled_purchases = add(stats.cancelled_purchases, 1)?;
        stats.total_refunded = add(stats.total_refunded, refund)?;
        stats.escrow_held = sub(stats.escrow_held, refund)?;

        emit!(PurchaseCancelled {
            creator: stats.creator,
            buyer: buyer_key,
            purchase: purchase.key(),
            refunded_amount: refund,
            timestamp: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }
}

// ---------- helpers ----------
fn add(a: u64, b: u64) -> Result<u64> {
    a.checked_add(b).ok_or(error!(FairPassError::MathOverflow))
}
fn sub(a: u64, b: u64) -> Result<u64> {
    a.checked_sub(b).ok_or(error!(FairPassError::MathOverflow))
}
fn course_total(course: &Course) -> Result<u64> {
    course.module_prices.iter().try_fold(0u64, |acc, p| add(acc, *p))
}

// ---------- accounts ----------
#[derive(Accounts)]
#[instruction(course_id: u64)]
pub struct InitializeCourse<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    pub mint: Account<'info, Mint>,
    #[account(init, payer = creator, space = 8 + Course::INIT_SPACE,
        seeds = [&b"course"[..], &course_id.to_le_bytes()[..]], bump)]
    pub course: Account<'info, Course>,
    #[account(init_if_needed, payer = creator, space = 8 + CreatorStats::INIT_SPACE,
        seeds = [b"creator_stats", creator.key().as_ref()], bump,
        constraint = creator_stats.creator == Pubkey::default()
            || creator_stats.creator == creator.key())]
    pub creator_stats: Account<'info, CreatorStats>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct BuyCourse<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
    #[account(seeds = [&b"course"[..], &course.course_id.to_le_bytes()[..]], bump = course.bump)]
    pub course: Account<'info, Course>,
    #[account(mut, seeds = [b"creator_stats", course.creator.as_ref()], bump = creator_stats.bump)]
    pub creator_stats: Account<'info, CreatorStats>,
    #[account(address = course.mint @ FairPassError::WrongMint)]
    pub mint: Account<'info, Mint>,
    #[account(mut,
        constraint = buyer_ata.mint == course.mint @ FairPassError::WrongMint,
        constraint = buyer_ata.owner == buyer.key() @ FairPassError::WrongTokenOwner,
        constraint = buyer_ata.amount >= course_total(&course)? @ FairPassError::InsufficientBalance)]
    pub buyer_ata: Account<'info, TokenAccount>,
    // `init` on a fixed (course, buyer) PDA means a second purchase attempt fails.
    #[account(init, payer = buyer, space = 8 + Purchase::INIT_SPACE,
        seeds = [b"purchase", course.key().as_ref(), buyer.key().as_ref()], bump)]
    pub purchase: Account<'info, Purchase>,
    #[account(init, payer = buyer,
        seeds = [b"escrow", purchase.key().as_ref()], bump,
        token::mint = mint, token::authority = purchase)]
    pub escrow: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UnlockModule<'info> {
    pub buyer: Signer<'info>,
    #[account(seeds = [&b"course"[..], &course.course_id.to_le_bytes()[..]], bump = course.bump)]
    pub course: Account<'info, Course>,
    #[account(mut, seeds = [b"creator_stats", course.creator.as_ref()], bump = creator_stats.bump)]
    pub creator_stats: Account<'info, CreatorStats>,
    #[account(mut,
        seeds = [b"purchase", course.key().as_ref(), buyer.key().as_ref()], bump = purchase.bump,
        has_one = buyer @ FairPassError::Unauthorized,
        constraint = purchase.course == course.key() @ FairPassError::Unauthorized)]
    pub purchase: Account<'info, Purchase>,
    #[account(mut, seeds = [b"escrow", purchase.key().as_ref()], bump,
        constraint = escrow.owner == purchase.key() @ FairPassError::WrongTokenOwner)]
    pub escrow: Account<'info, TokenAccount>,
    /// Must be the creator's token account for the accepted mint (validated against Course).
    #[account(mut,
        constraint = creator_ata.owner == course.creator @ FairPassError::WrongCreator,
        constraint = creator_ata.mint == course.mint @ FairPassError::WrongMint)]
    pub creator_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct CancelPurchase<'info> {
    pub buyer: Signer<'info>,
    #[account(seeds = [&b"course"[..], &course.course_id.to_le_bytes()[..]], bump = course.bump)]
    pub course: Account<'info, Course>,
    #[account(mut, seeds = [b"creator_stats", course.creator.as_ref()], bump = creator_stats.bump)]
    pub creator_stats: Account<'info, CreatorStats>,
    #[account(mut,
        seeds = [b"purchase", course.key().as_ref(), buyer.key().as_ref()], bump = purchase.bump,
        has_one = buyer @ FairPassError::Unauthorized,
        constraint = purchase.course == course.key() @ FairPassError::Unauthorized)]
    pub purchase: Account<'info, Purchase>,
    #[account(mut, seeds = [b"escrow", purchase.key().as_ref()], bump,
        constraint = escrow.owner == purchase.key() @ FairPassError::WrongTokenOwner)]
    pub escrow: Account<'info, TokenAccount>,
    #[account(mut,
        constraint = buyer_ata.owner == buyer.key() @ FairPassError::WrongTokenOwner,
        constraint = buyer_ata.mint == course.mint @ FairPassError::WrongMint)]
    pub buyer_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

// ---------- state ----------
#[account]
#[derive(InitSpace)]
pub struct Course {
    pub creator: Pubkey,
    pub mint: Pubkey,
    pub course_id: u64,
    pub module_prices: [u64; NUM_MODULES],
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Purchase {
    pub buyer: Pubkey,
    pub creator: Pubkey,
    pub course: Pubkey,
    pub course_id: u64,
    pub total_paid: u64,
    pub remaining_escrow: u64,
    pub unlocked: [bool; NUM_MODULES],
    pub status: PurchaseStatus,
    pub created_at: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum PurchaseStatus {
    Active,
    Cancelled,
    Completed,
}

#[account]
#[derive(InitSpace)]
pub struct CreatorStats {
    pub creator: Pubkey,
    pub total_purchases: u64,
    pub unique_buyers: u64,
    pub module_1_unlocks: u64,
    pub module_2_unlocks: u64,
    pub module_3_unlocks: u64,
    pub cancelled_purchases: u64,
    pub total_refunded: u64,
    pub total_paid_to_creator: u64,
    pub escrow_held: u64,
    pub bump: u8,
}

// ---------- events ----------
#[event]
pub struct PurchaseCreated { pub creator: Pubkey, pub buyer: Pubkey, pub purchase: Pubkey, pub amount: u64, pub timestamp: i64 }
#[event]
pub struct ModuleUnlocked { pub creator: Pubkey, pub buyer: Pubkey, pub purchase: Pubkey, pub module_id: u8, pub transferred_amount: u64, pub timestamp: i64 }
#[event]
pub struct PurchaseCancelled { pub creator: Pubkey, pub buyer: Pubkey, pub purchase: Pubkey, pub refunded_amount: u64, pub timestamp: i64 }

// ---------- errors ----------
#[error_code]
pub enum FairPassError {
    #[msg("Invalid module id")] InvalidModule,
    #[msg("Module already unlocked")] ModuleAlreadyUnlocked,
    #[msg("Previous module must be unlocked first")] ModuleOutOfOrder,
    #[msg("Purchase is not active")] PurchaseNotActive,
    #[msg("Wrong token mint")] WrongMint,
    #[msg("Token account has the wrong owner")] WrongTokenOwner,
    #[msg("Wrong creator account")] WrongCreator,
    #[msg("Insufficient token balance")] InsufficientBalance,
    #[msg("Insufficient escrow balance")] InsufficientEscrow,
    #[msg("Unauthorized")] Unauthorized,
    #[msg("Math overflow")] MathOverflow,
}
