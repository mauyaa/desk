use anchor_lang::prelude::*;

/// Persistent Account Memory Footprint: 176 Bytes (Deterministic)
///
/// ┌──────────────────────┬──────────────────────┬──────────────────────┐
/// │  Anchor Disc (8B)    │  Authority Pub (32B) │  Asset Mint Pub (32B)│
/// ├──────────────────────┼──────────────────────┼──────────────────────┤
/// │  Oracle Feed (32B)   │  Last Price (8B)     │  Last Slot (8B)      │
/// ├──────────────────────┼──────────────────────┼──────────────────────┤
/// │  EWMA Variance (16B) │  Max Threshold (8B)  │  Warn Thresh (8B)   │
/// ├──────────────────────┼──────────────────────┼──────────────────────┤
/// │  Status (1B)         │  Bump (1B)           │  PADDING (22B)       │
/// └──────────────────────┴──────────────────────┴──────────────────────┘
///
/// Total: 8 + 32 + 32 + 32 + 8 + 8 + 16 + 8 + 8 + 1 + 1 + 22 = 176 bytes
///
/// Status Register Encoding:
///   0x00 = NOMINAL       — All circuits operational, variance within safe bounds
///   0x01 = WARNING        — Soft threshold crossed, event emitted, execution continues
///   0x02 = TRIPPED        — Hard threshold breached, all downstream execution blocked
///
/// Upgrade Discipline:
///   The 22-byte padding array is zeroed on initialization and reserved for future
///   field expansion (e.g., dynamic alpha weights, multi-token tracking vectors).
///   Existing field offsets remain permanently fixed to prevent state corruption
///   across live Mainnet deployments.
#[account]
#[derive(InitSpace)]
pub struct BreakerState {
    /// The administrative authority pubkey. Also part of the PDA seed derivation.
    /// Only this key can invoke `reset_breaker` and `update_threshold`.
    pub authority: Pubkey,          // 32 bytes [offset 8]

    /// The SPL token mint address this circuit breaker monitors.
    /// Immutable after initialization. Part of the PDA seed derivation.
    pub asset_mint: Pubkey,         // 32 bytes [offset 40]

    /// The on-chain oracle price feed account (e.g., Pyth, Switchboard).
    /// Validated on every `validate_and_update` call via explicit key constraint.
    pub oracle_feed: Pubkey,        // 32 bytes [offset 72]

    /// The last committed price reading from the oracle, stored as raw u64.
    /// Used to compute the price delta on the next validation cycle.
    pub last_price: u64,            // 8 bytes  [offset 104]

    /// The network slot index of the last successful `validate_and_update` execution.
    /// Enforces the same-slot temporal isolation guard against flash loan vectors.
    pub last_slot: u64,             // 8 bytes  [offset 112]

    /// Exponentially Weighted Moving Average (EWMA) of price velocity variance.
    /// Stored in 128-bit space with 6-decimal fixed-point scaling (×1,000,000).
    /// Formula: σ²_t = (velocity × α + σ²_{t-1} × β) / 1,000,000
    pub ewma_variance: u128,        // 16 bytes [offset 120]

    /// Hard threshold ceiling. If `ewma_variance` exceeds this value,
    /// the circuit breaker enters TRIPPED state (status = 0x02).
    pub max_threshold: u64,         // 8 bytes  [offset 136]

    /// Soft threshold floor. If `ewma_variance` exceeds this value but stays
    /// below `max_threshold`, the system enters WARNING state (status = 0x01).
    pub warning_threshold: u64,     // 8 bytes  [offset 144]

    /// Circuit breaker status register. See Status Register Encoding above.
    pub status: u8,                 // 1 byte   [offset 152]

    /// PDA bump seed cached for efficient re-derivation in account constraints.
    pub bump: u8,                   // 1 byte   [offset 153]

    /// Reserved upgrade padding. Zero-filled on initialization.
    /// Future parameters unpack into these bytes without shifting existing offsets.
    pub padding: [u8; 22],          // 22 bytes [offset 154]
}
