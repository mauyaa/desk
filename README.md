# DESK — Programmatic Oracle Circuit Breaker

DESK is a Solana middleware program that sits in front of a price oracle and
trips a circuit breaker when price velocity looks like an exploit (flash
loan, oracle manipulation, or a genuine market dislocation). It ships with a
live Next.js dashboard that provisions real on-chain breakers, streams their
state, and lets you demonstrate a trip/reset cycle end to end.

```
┌─────────────────────┐        ┌──────────────────────────┐
│  Next.js dashboard   │◀──────▶│  Solana devnet           │
│  (wallet-signed txs) │        │  programs/desk (Anchor)  │
└─────────────────────┘        └──────────────────────────┘
          ▲
          │ server-signed keeper ticks (/api/tick)
          │ advance the mock oracle so there's always
          │ something to watch without spamming wallet
          │ signature prompts
          ▼
   src/app/api/tick/route.ts
```

## How the breaker works

Each `BreakerState` PDA (`programs/desk/src/state.rs`) tracks an EWMA of
price velocity: `V = |Δprice| × 1,000,000 / Δslot`, smoothed as
`σ²_t = (V × 0.25 + σ²_{t-1} × 0.75) / 1,000,000`. Every `validate_and_update`
call re-evaluates thresholds and moves the breaker through three states:

```
NOMINAL (0) ──[warning_threshold]──▶ WARNING (1) ──[max_threshold]──▶ TRIPPED (2)
   ▲                                      │                                │
   └──────────[variance recovers]─────────┘                                │
   ▲                                                                       │
   └──────────────────────[authority calls reset_breaker]──────────────────┘
```

Safety properties enforced on-chain (`programs/desk/src/lib.rs`):

- **Same-slot guard** — two `validate_and_update` calls in the same slot are
  rejected, neutralizing flash-loan/Jito-bundle price manipulation.
- **CPI reentrancy guard** — `validate_and_update` only accepts direct,
  transaction-level invocations (stack height ≤ 1).
- **Zero-copy oracle read** — the price is sliced directly from bytes
  `[32..40]` of the oracle account, no Borsh/SDK overhead.
- **Deterministic 176-byte account layout** with reserved padding for
  forward-compatible upgrades.

`write_oracle_price` is explicitly test/demo-only: it can only ever write to
an account owned by the `desk` program itself (enforced by an `owner`
constraint), so it can never touch a real Pyth/Switchboard feed.

## Project layout

```
programs/desk/src/        Anchor program (state, instructions, events, errors)
tests/desk.ts              11-case integration suite (init → warning → tripped → reset)
src/idl/                   Generated IDL + TS types (checked in so the frontend
                           doesn't need a local Anchor toolchain to build)
src/lib/desk-program.ts    PDA derivation, threshold math, Program<Desk> client
src/lib/solana-state.ts    Fetches a wallet's real BreakerState accounts on-chain
src/app/api/tick/route.ts  Server-signed keeper: advances the mock oracle +
                           calls validate_and_update on a timer
src/components/            Dashboard UI (wallet auth, provisioning form,
                           live stream radar, settlement terminal, ⌘K palette)
```

## Prerequisites

- Node.js 20.9+
- A Solana wallet browser extension (e.g. Phantom) set to **Devnet**
- To rebuild/redeploy the on-chain program: Rust, the Solana CLI, and Anchor
  CLI (this repo was built against `anchor-cli 1.1.2` / `solana-cli 4.0.2` —
  see `wsl_install.sh` for a scripted install under WSL/Linux, since the
  Solana/Anchor toolchain doesn't run natively on Windows)

## Running the dashboard

```bash
npm install
npm run dev
```

Open http://localhost:3000, connect a devnet wallet, and provision a circuit
breaker for any SPL token mint. This sends a real wallet-signed transaction
that creates a mock oracle account and calls `initialize_breaker` on the
deployed program.

### Environment variables (`.env.local`)

| Variable                      | Purpose                                                                 |
| ------------------------------ | ------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SOLANA_RPC_URL`   | RPC endpoint used by both the browser and the server keeper             |
| `KEEPER_SECRET_KEY`            | JSON secret-key array for a **devnet-only** keypair with no real value. Used exclusively by `/api/tick` to advance the mock oracle and call `validate_and_update` without prompting a wallet signature on every tick. Regenerate freely; fund with a small devnet airdrop (fees only, a few thousand lamports per tick). |

## Rebuilding / redeploying the Anchor program

```bash
# One-time toolchain setup (WSL/Linux)
bash wsl_install.sh

# Build + run the 11-case integration suite against a local validator
bash wsl_build.sh   # or: bash run_tests.sh

# Deploy to devnet (needs a funded ~/.config/solana/id.json)
anchor build
anchor deploy --provider.cluster devnet
```

After redeploying, copy the freshly generated `target/idl/desk.json` and
`target/types/desk.ts` into `src/idl/` so the frontend picks up any IDL
changes.

## Live demo controls

Each provisioned registry card exposes:

- **FORCE SPIKE** — asks the keeper to push a large (±35–60%) price jump on
  the next tick, so you can watch the breaker trip for real without waiting
  for organic volatility.
- **RESET** — calls `reset_breaker` with your connected wallet (must be the
  original `authority`) to restore NOMINAL operation.

`⌘K` / `Ctrl+K` opens the command palette for wallet connect/disconnect and
clearing the terminal log.
