import { AnchorProvider, BN, Program } from '@coral-xyz/anchor';
import type { Connection } from '@solana/web3.js';
import { PublicKey } from '@solana/web3.js';
import type { AnchorWallet } from '@solana/wallet-adapter-react';
import idl from '@/idl/desk.json';
import type { Desk } from '@/idl/desk';

export const DESK_PROGRAM_ID = new PublicKey(idl.address);

// All prices/thresholds on-chain use a 6-decimal fixed-point representation (×1,000,000).
export const PRICE_DECIMALS = 1_000_000;

export function getDeskProgram(connection: Connection, wallet: AnchorWallet): Program<Desk> {
    const provider = new AnchorProvider(connection, wallet, { commitment: 'confirmed' });
    return new Program<Desk>(idl as Desk, provider);
}

const BREAKER_SEED = new TextEncoder().encode('breaker');

export function deriveBreakerPda(authority: PublicKey, assetMint: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
        [BREAKER_SEED, authority.toBuffer(), assetMint.toBuffer()],
        DESK_PROGRAM_ID
    );
}

export function toRawPrice(uiPrice: number): BN {
    return new BN(Math.round(uiPrice * PRICE_DECIMALS));
}

export function fromRawPrice(raw: BN | string | number): number {
    return Number(raw.toString()) / PRICE_DECIMALS;
}

/**
 * Maps the "safety limit %" the operator enters to on-chain velocity thresholds.
 * The EWMA tracks |Δprice| × 1,000,000 / Δslot, so a `percent` limit models the
 * maximum single-slot price move (as a % of the initial price) that should still
 * read as NOMINAL. The warning tier trips at 10% of the hard limit, mirroring the
 * ratio used in the program's own integration test suite (tests/desk.ts).
 */
export function computeThresholds(initialPriceRaw: BN, percent: number): { maxThreshold: BN; warningThreshold: BN } {
    const basisPoints = Math.max(1, Math.round(percent * 100));
    const maxThreshold = initialPriceRaw
        .mul(new BN(basisPoints))
        .mul(new BN(PRICE_DECIMALS))
        .div(new BN(10_000));
    const warningThreshold = maxThreshold.div(new BN(10));
    return { maxThreshold, warningThreshold };
}

export const BREAKER_STATUS = {
    NOMINAL: 0,
    WARNING: 1,
    TRIPPED: 2,
} as const;
