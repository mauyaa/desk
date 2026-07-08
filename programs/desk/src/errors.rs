use anchor_lang::prelude::*;

/// Exhaustive error taxonomy for the DESK circuit breaker runtime.
/// Each variant maps to a precise failure mode in the execution pipeline.
#[error_code]
pub enum CircuitError {
    /// Market price velocity crossed maximum structural safety bounds.
    /// The EWMA variance exceeded `max_threshold`, tripping the circuit breaker.
    #[msg("Market price velocity crossed maximum structural safety bounds. Circuit breaker tripped.")]
    BreakerTripped,

    /// Circuit execution pathways are frozen (status == 2).
    /// Administrative override via `reset_breaker` required to restore operations.
    #[msg("Circuit execution pathways are frozen. Administrative override required to restore operations.")]
    BreakerSystemLocked,

    /// Signer key identity does not match the registered authority pubkey.
    /// Only the original provisioning authority can execute administrative instructions.
    #[msg("Signer key identity deviations reject administrative override execution routes.")]
    UnauthorizedOverride,

    /// The oracle account key passed to `validate_and_update` does not match
    /// the `oracle_feed` pubkey stored in the breaker state register.
    #[msg("Price telemetry account key mismatch against verified state registry values.")]
    InvalidOracleSource,

    /// The oracle account's data buffer is too short to contain a valid price
    /// at the expected byte offset range [32..40].
    #[msg("Target oracle data buffer length metrics fail to satisfy layout boundary offset checks.")]
    MalformedOracleData,

    /// Two `validate_and_update` calls detected in the same network slot.
    /// This neutralizes flash loan and atomic Jito bundle attack vectors.
    #[msg("Flash loan or multi-call exploit sequence detected. Execution blocked within identical slot boundary.")]
    SameSlotExecution,

    /// A Cross-Program Invocation (CPI) attempted to invoke `validate_and_update`.
    /// Only direct transaction-level execution is permitted to prevent reentrancy.
    #[msg("Cross-program invocation reentrancy vector detected. Direct transaction-level execution required.")]
    CpiReentrancyBlocked,

    /// An arithmetic operation (add, sub, mul, div) overflowed or underflowed
    /// inside the precision-critical 128-bit calculation pipeline.
    #[msg("Arithmetic operation caused overflow or underflow in precision-critical calculation pipeline.")]
    ArithmeticOverflow,

    /// The `warning_threshold` must be strictly less than `max_threshold`
    /// to maintain valid multi-tier separation between WARNING and TRIPPED states.
    #[msg("Warning threshold must be strictly less than maximum threshold for valid tier separation.")]
    InvalidThresholdConfig,
}
