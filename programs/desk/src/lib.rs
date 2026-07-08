use anchor_lang::prelude::*;
use anchor_lang::solana_program::clock::Clock;

pub mod errors;
pub mod events;
pub mod state;

use errors::CircuitError;
use events::*;
use state::BreakerState;

// Placeholder program ID — replace with `anchor keys list` output after first build.
declare_id!("8AWMpHFfWtdqtjrY5fP2WGUzKnGvrV2pkbKDpNRfhu2B");

/// ═══════════════════════════════════════════════════════════════════════════
/// DESK: Programmatic Oracle Circuit Breaker Middleware
/// ═══════════════════════════════════════════════════════════════════════════
///
/// Architecture Pillars:
///   I.   CU Budget Domination      — Zero-copy oracle byte slicing
///   II.  Fixed-Point Rigidity      — 128-bit checked math, zero floats
///   III. Temporal Isolation         — Same-slot flash loan guard
///   IV.  Structural Alignment       — 176-byte deterministic footprint
///
/// State Machine:
///   NOMINAL (0x00) ──[warn threshold]──▶ WARNING (0x01) ──[max threshold]──▶ TRIPPED (0x02)
///         ▲                                    │                                    │
///         └────────[variance recovery]─────────┘                                    │
///         ▲                                                                         │
///         └────────────────────[admin reset_breaker]────────────────────────────────┘
///
#[program]
pub mod desk {
    use super::*;

    // ═══════════════════════════════════════════════════════════════════════
    // INSTRUCTION 1: INITIALIZE BREAKER
    // Allocates and provisions an isolated 176-byte state tracking register.
    // ═══════════════════════════════════════════════════════════════════════
    pub fn initialize_breaker(
        ctx: Context<InitializeBreaker>,
        max_threshold: u64,
        warning_threshold: u64,
        initial_price: u64,
    ) -> Result<()> {
        // Validate multi-tier threshold separation
        require!(
            warning_threshold < max_threshold,
            CircuitError::InvalidThresholdConfig
        );

        let breaker = &mut ctx.accounts.breaker_state;

        breaker.authority = ctx.accounts.authority.key();
        breaker.asset_mint = ctx.accounts.asset_mint.key();
        breaker.oracle_feed = ctx.accounts.oracle_feed.key();
        breaker.last_price = initial_price;
        breaker.last_slot = Clock::get()?.slot;
        breaker.ewma_variance = 0; // Clean zero-volatility baseline
        breaker.max_threshold = max_threshold;
        breaker.warning_threshold = warning_threshold;
        breaker.status = 0; // NOMINAL
        breaker.bump = ctx.bumps.breaker_state;
        breaker.padding = [0u8; 22]; // Hard-zero upgrade reserve

        emit!(BreakerInitialized {
            breaker: breaker.key(),
            authority: breaker.authority,
            asset_mint: breaker.asset_mint,
            oracle_feed: breaker.oracle_feed,
            max_threshold,
            warning_threshold,
        });

        Ok(())
    }

    // ═══════════════════════════════════════════════════════════════════════
    // INSTRUCTION 2: VALIDATE AND UPDATE
    // Primary interceptor gate loop. Evaluates time-normalized price velocity
    // vectors using 128-bit fixed-point math to detect exploit sequences.
    // ═══════════════════════════════════════════════════════════════════════
    pub fn validate_and_update(ctx: Context<ValidateAndUpdate>) -> Result<()> {
        // ── CPI Reentrancy Guard ──────────────────────────────────────────
        // Blocks any Cross-Program Invocation from reaching this instruction.
        // A malicious contract could CPI into validate_and_update recursively
        // to manipulate state. We reject when stack_height > 1.
        //
        // Stack Height Reference:
        //   1 = Direct transaction-level invocation (PERMITTED)
        //   2+ = CPI invocation depth (BLOCKED)
        let stack_height = anchor_lang::solana_program::instruction::get_stack_height();
        require!(stack_height <= 1, CircuitError::CpiReentrancyBlocked);

        let current_slot = Clock::get()?.slot;
        let breaker = &mut ctx.accounts.breaker_state;

        // ── Status Gate ───────────────────────────────────────────────────
        // Hard stop all downstream transactions if the breaker is TRIPPED.
        // Only `reset_breaker` can restore operations.
        require!(breaker.status != 2, CircuitError::BreakerSystemLocked);

        // ── Same-Slot Temporal Isolation Guard ─────────────────────────────
        // Enforces an ironclad assertion: S_current ≠ S_last.
        // Neutralizes flash loan and Jito bundle attack vectors that
        // manipulate oracle price, trade, and correct within one slot.
        require!(
            current_slot != breaker.last_slot,
            CircuitError::SameSlotExecution
        );

        // ── Zero-Copy Oracle Ingestion (Pillar I & IV) ────────────────────
        // Direct-offset raw byte array parsing. No Borsh deserialization,
        // no third-party SDK overhead. We slice exactly 8 bytes from
        // offset [32..40] of the oracle account data buffer.
        let oracle_info = &ctx.accounts.oracle_feed;
        let data = oracle_info.try_borrow_data()?;

        require!(data.len() >= 40, CircuitError::MalformedOracleData);

        let mut price_bytes = [0u8; 8];
        price_bytes.copy_from_slice(&data[32..40]);
        let current_price = u64::from_le_bytes(price_bytes);

        // ── 128-Bit Fixed-Point Price Velocity Computation ────────────────
        // All calculations run in u128 space with 6-decimal scaling (×1,000,000).
        // Every operation uses checked wrappers to prevent panic on overflow.
        let slot_delta = current_slot
            .checked_sub(breaker.last_slot)
            .ok_or(CircuitError::ArithmeticOverflow)?;

        let price_delta = (current_price as i128)
            .checked_sub(breaker.last_price as i128)
            .ok_or(CircuitError::ArithmeticOverflow)?
            .unsigned_abs();

        // Normalized Velocity Vector:
        //   V = |P_current - P_last| × 1,000,000 / (S_current - S_last)
        let velocity = price_delta
            .checked_mul(1_000_000)
            .ok_or(CircuitError::ArithmeticOverflow)?
            .checked_div(slot_delta as u128)
            .unwrap_or(0);

        // ── EWMA Volatility Metric ────────────────────────────────────────
        // Exponentially Weighted Moving Average with fixed hyperparameters:
        //   α = 0.25 (250,000 / 1,000,000) — New sample weight
        //   β = 0.75 (750,000 / 1,000,000) — Historical memory weight
        //
        //   σ²_t = (V × α + σ²_{t-1} × β) / 1,000,000
        let alpha: u128 = 250_000;
        let beta: u128 = 750_000;

        let sample_component = velocity
            .checked_mul(alpha)
            .ok_or(CircuitError::ArithmeticOverflow)?;

        let history_component = breaker
            .ewma_variance
            .checked_mul(beta)
            .ok_or(CircuitError::ArithmeticOverflow)?;

        let next_variance = sample_component
            .checked_add(history_component)
            .ok_or(CircuitError::ArithmeticOverflow)?
            .checked_div(1_000_000)
            .ok_or(CircuitError::ArithmeticOverflow)?;

        // ── Commit State ──────────────────────────────────────────────────
        // Write newly calculated parameters to persistent register space
        // BEFORE evaluating thresholds, so the state is committed regardless
        // of whether the breaker trips on this cycle.
        breaker.ewma_variance = next_variance;
        breaker.last_price = current_price;
        breaker.last_slot = current_slot;

        // ── Multi-Tier Threshold Evaluation ───────────────────────────────
        // Three-state evaluation: TRIPPED > WARNING > NOMINAL
        // The state is committed first, then evaluated. This ensures the
        // TRIPPED status persists even though the instruction returns Ok.
        if next_variance > (breaker.max_threshold as u128) {
            // TRIPPED: Hard threshold breached. Lock all circuits.
            breaker.status = 2;

            emit!(BreakerTrippedEvent {
                breaker: breaker.key(),
                variance: next_variance,
                max_threshold: breaker.max_threshold,
                price: current_price,
                slot: current_slot,
            });
        } else if next_variance > (breaker.warning_threshold as u128) {
            // WARNING: Soft threshold crossed. Emit warning but allow execution.
            breaker.status = 1;

            emit!(BreakerWarningEvent {
                breaker: breaker.key(),
                variance: next_variance,
                warning_threshold: breaker.warning_threshold,
                price: current_price,
                slot: current_slot,
            });
        } else {
            // NOMINAL: Variance within safe bounds. Can recover from WARNING.
            breaker.status = 0;
        }

        // Always emit the update event for indexer consumption
        emit!(PriceUpdated {
            breaker: breaker.key(),
            price: current_price,
            variance: next_variance,
            slot: current_slot,
            status: breaker.status,
        });

        Ok(())
    }

    // ═══════════════════════════════════════════════════════════════════════
    // INSTRUCTION 3: RESET BREAKER
    // Restricted administrative override. Clears TRIPPED/WARNING status and
    // resets the EWMA variance matrix back to zero baseline metrics.
    // ═══════════════════════════════════════════════════════════════════════
    pub fn reset_breaker(ctx: Context<ResetBreaker>) -> Result<()> {
        let breaker = &mut ctx.accounts.breaker_state;
        let clock = Clock::get()?;

        breaker.status = 0; // Restore NOMINAL
        breaker.ewma_variance = 0; // Zero the variance tracker
        breaker.last_slot = clock.slot; // Shift timeline to current slot

        emit!(BreakerResetEvent {
            breaker: breaker.key(),
            authority: breaker.authority,
            slot: clock.slot,
        });

        Ok(())
    }

    // ═══════════════════════════════════════════════════════════════════════
    // INSTRUCTION 4: UPDATE THRESHOLD
    // Live reconfiguration of the volatility safety parameters.
    // Allows the authority to adjust sensitivity without redeploying.
    // ═══════════════════════════════════════════════════════════════════════
    pub fn update_threshold(
        ctx: Context<UpdateThreshold>,
        new_max_threshold: u64,
        new_warning_threshold: u64,
    ) -> Result<()> {
        require!(
            new_warning_threshold < new_max_threshold,
            CircuitError::InvalidThresholdConfig
        );

        let breaker = &mut ctx.accounts.breaker_state;
        breaker.max_threshold = new_max_threshold;
        breaker.warning_threshold = new_warning_threshold;

        emit!(ThresholdUpdated {
            breaker: breaker.key(),
            max_threshold: new_max_threshold,
            warning_threshold: new_warning_threshold,
        });

        Ok(())
    }

    // ═══════════════════════════════════════════════════════════════════════
    // INSTRUCTION 5: WRITE ORACLE PRICE (Test Infrastructure)
    // Writes a mock price value to a program-owned oracle account at the
    // expected byte offset [32..40]. Used exclusively for integration testing.
    // In production, oracle accounts are owned by Pyth/Switchboard and
    // this instruction cannot affect them (owner constraint prevents it).
    // ═══════════════════════════════════════════════════════════════════════
    pub fn write_oracle_price(ctx: Context<WriteOraclePrice>, price: u64) -> Result<()> {
        let oracle = &ctx.accounts.oracle_account;
        let mut data = oracle.try_borrow_mut_data()?;

        require!(data.len() >= 40, CircuitError::MalformedOracleData);

        let price_bytes = price.to_le_bytes();
        data[32..40].copy_from_slice(&price_bytes);

        Ok(())
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// ACCOUNT VALIDATION STRUCTS
// ═══════════════════════════════════════════════════════════════════════════

#[derive(Accounts)]
pub struct InitializeBreaker<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    /// CHECK: System asset identifier reference point.
    /// Used only as a PDA seed — no data is read or written.
    pub asset_mint: AccountInfo<'info>,

    /// CHECK: Price provider origin node account.
    /// The key is stored in BreakerState for validation on future calls.
    pub oracle_feed: AccountInfo<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + BreakerState::INIT_SPACE,
        seeds = [b"breaker", authority.key().as_ref(), asset_mint.key().as_ref()],
        bump
    )]
    pub breaker_state: Account<'info, BreakerState>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ValidateAndUpdate<'info> {
    /// CHECK: Downstream contract invocation authority.
    /// Any signer can trigger validation — this is a permissionless middleware gate.
    pub caller: Signer<'info>,

    /// CHECK: Core telemetry data feed account.
    /// Validated via explicit key constraint against the stored `oracle_feed` pubkey.
    /// Data is read via zero-copy byte slicing at offset [32..40].
    pub oracle_feed: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [b"breaker", breaker_state.authority.as_ref(), breaker_state.asset_mint.as_ref()],
        bump = breaker_state.bump,
        constraint = breaker_state.oracle_feed == oracle_feed.key() @ CircuitError::InvalidOracleSource,
    )]
    pub breaker_state: Account<'info, BreakerState>,
}

#[derive(Accounts)]
pub struct ResetBreaker<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"breaker", authority.key().as_ref(), breaker_state.asset_mint.as_ref()],
        bump = breaker_state.bump,
        constraint = breaker_state.authority == authority.key() @ CircuitError::UnauthorizedOverride,
    )]
    pub breaker_state: Account<'info, BreakerState>,
}

#[derive(Accounts)]
pub struct UpdateThreshold<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"breaker", authority.key().as_ref(), breaker_state.asset_mint.as_ref()],
        bump = breaker_state.bump,
        constraint = breaker_state.authority == authority.key() @ CircuitError::UnauthorizedOverride,
    )]
    pub breaker_state: Account<'info, BreakerState>,
}

#[derive(Accounts)]
pub struct WriteOraclePrice<'info> {
    pub signer: Signer<'info>,

    /// CHECK: Mock oracle data account for integration testing.
    /// Must be owned by this program (enforced by `owner` constraint).
    /// In production, real oracle accounts are owned by Pyth/Switchboard,
    /// so this instruction inherently cannot affect live oracle data.
    #[account(mut, owner = crate::ID)]
    pub oracle_account: AccountInfo<'info>,
}
