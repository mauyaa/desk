use anchor_lang::prelude::*;

/// Emitted once when a new circuit breaker register is provisioned via `initialize_breaker`.
#[event]
pub struct BreakerInitialized {
    pub breaker: Pubkey,
    pub authority: Pubkey,
    pub asset_mint: Pubkey,
    pub oracle_feed: Pubkey,
    pub max_threshold: u64,
    pub warning_threshold: u64,
}

/// Emitted on every successful `validate_and_update` cycle.
/// Off-chain indexers (Helius, Yellowstone geyser) subscribe to this for real-time dashboards.
#[event]
pub struct PriceUpdated {
    pub breaker: Pubkey,
    pub price: u64,
    pub variance: u128,
    pub slot: u64,
    pub status: u8,
}

/// Emitted when the EWMA variance crosses the `warning_threshold` but stays
/// below `max_threshold`. The system enters WARNING state (0x01) but does NOT
/// block downstream execution. This gives protocols early warning to hedge.
#[event]
pub struct BreakerWarningEvent {
    pub breaker: Pubkey,
    pub variance: u128,
    pub warning_threshold: u64,
    pub price: u64,
    pub slot: u64,
}

/// Emitted when the EWMA variance crosses `max_threshold`.
/// The circuit breaker enters TRIPPED state (0x02). All subsequent
/// `validate_and_update` calls will fail with `BreakerSystemLocked`.
#[event]
pub struct BreakerTrippedEvent {
    pub breaker: Pubkey,
    pub variance: u128,
    pub max_threshold: u64,
    pub price: u64,
    pub slot: u64,
}

/// Emitted when the authority invokes `reset_breaker` to restore nominal operations.
#[event]
pub struct BreakerResetEvent {
    pub breaker: Pubkey,
    pub authority: Pubkey,
    pub slot: u64,
}

/// Emitted when the authority reconfigures the volatility threshold parameters.
#[event]
pub struct ThresholdUpdated {
    pub breaker: Pubkey,
    pub max_threshold: u64,
    pub warning_threshold: u64,
}
