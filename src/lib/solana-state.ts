import { PublicKey } from '@solana/web3.js';
import type { Program } from '@coral-xyz/anchor';
import type { Desk } from '@/idl/desk';
import { fromRawPrice } from '@/lib/desk-program';

export interface BreakerRecord {
    pda: string;
    authority: string;
    assetMint: string;
    oracleFeed: string;
    lastPrice: number;
    ewmaVariance: string;
    maxThreshold: string;
    warningThreshold: string;
    status: number;
}

/**
 * Fetches every BreakerState PDA whose `authority` field matches the given
 * wallet. The `authority` pubkey sits immediately after the 8-byte Anchor
 * account discriminator (see programs/desk/src/state.rs), so a single memcmp
 * filter at offset 8 is enough — `program.account.*.all()` already applies
 * the discriminator filter for us.
 */
export async function fetchActiveBreakers(
    program: Program<Desk>,
    walletPubkey: PublicKey
): Promise<BreakerRecord[]> {
    const accounts = await program.account.breakerState.all([
        {
            memcmp: {
                offset: 8,
                bytes: walletPubkey.toBase58(),
            },
        },
    ]);

    return accounts.map(({ publicKey, account }) => ({
        pda: publicKey.toBase58(),
        authority: (account.authority as PublicKey).toBase58(),
        assetMint: (account.assetMint as PublicKey).toBase58(),
        oracleFeed: (account.oracleFeed as PublicKey).toBase58(),
        lastPrice: fromRawPrice(account.lastPrice),
        ewmaVariance: account.ewmaVariance.toString(),
        maxThreshold: account.maxThreshold.toString(),
        warningThreshold: account.warningThreshold.toString(),
        status: account.status as number,
    }));
}
