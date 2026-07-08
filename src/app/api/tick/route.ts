import { NextRequest, NextResponse } from 'next/server';
import { AnchorProvider, Program } from '@coral-xyz/anchor';
import { Connection, Keypair, PublicKey, Transaction, VersionedTransaction } from '@solana/web3.js';
import idl from '@/idl/desk.json';
import type { Desk } from '@/idl/desk';
import { fromRawPrice, toRawPrice } from '@/lib/desk-program';

interface KeeperWallet {
    publicKey: PublicKey;
    signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
    signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
}

// A minimal in-memory Wallet implementation for the keeper keypair. We avoid
// @coral-xyz/anchor's own `Wallet`/NodeWallet class here since its ESM build
// doesn't re-export it (it's built around Node-only fs/os APIs meant for CLI
// use, not route handlers) — AnchorProvider only needs this narrower shape.
function keeperWallet(keypair: Keypair): KeeperWallet {
    return {
        publicKey: keypair.publicKey,
        async signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T> {
            if (tx instanceof VersionedTransaction) {
                tx.sign([keypair]);
            } else {
                tx.partialSign(keypair);
            }
            return tx;
        },
        async signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> {
            for (const tx of txs) {
                if (tx instanceof VersionedTransaction) {
                    tx.sign([keypair]);
                } else {
                    tx.partialSign(keypair);
                }
            }
            return txs;
        },
    };
}

// Server-side "keeper" that advances the mock oracle and calls
// validate_and_update on a timer, so the live feed doesn't require a wallet
// signature on every tick. See write_oracle_price's doc comment in
// programs/desk/src/lib.rs — it can only ever touch program-owned mock
// oracle accounts, never a real Pyth/Switchboard feed.
function getKeeperProgram(): Program<Desk> {
    const secret = process.env.KEEPER_SECRET_KEY;
    if (!secret) {
        throw new Error('KEEPER_SECRET_KEY is not configured on the server.');
    }
    const keypair = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));
    const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? 'https://api.devnet.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');
    const provider = new AnchorProvider(connection, keeperWallet(keypair), { commitment: 'confirmed' });
    return new Program<Desk>(idl as Desk, provider);
}

export async function POST(request: NextRequest) {
    let body: { breakerPda?: string; oracleFeed?: string; lastPrice?: number; forceSpike?: boolean };
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: 'Malformed request body.' }, { status: 400 });
    }

    const { breakerPda, oracleFeed, lastPrice, forceSpike } = body;
    if (!breakerPda || !oracleFeed || typeof lastPrice !== 'number') {
        return NextResponse.json({ error: 'breakerPda, oracleFeed, and lastPrice are required.' }, { status: 400 });
    }

    let breakerPubkey: PublicKey;
    let oracleFeedPubkey: PublicKey;
    try {
        breakerPubkey = new PublicKey(breakerPda);
        oracleFeedPubkey = new PublicKey(oracleFeed);
    } catch {
        return NextResponse.json({ error: 'breakerPda / oracleFeed are not valid pubkeys.' }, { status: 400 });
    }

    try {
        const program = getKeeperProgram();
        const keeper = program.provider.publicKey!;

        const fluctuation = forceSpike
            ? lastPrice * (0.35 + Math.random() * 0.25) * (Math.random() < 0.5 ? -1 : 1)
            : lastPrice * (Math.random() * 0.01 - 0.005);
        const nextPrice = Math.max(0.000001, lastPrice + fluctuation);

        await program.methods
            .writeOraclePrice(toRawPrice(nextPrice))
            .accounts({ signer: keeper, oracleAccount: oracleFeedPubkey })
            .rpc();

        let rejected = false;
        try {
            await program.methods
                .validateAndUpdate()
                .accountsPartial({ caller: keeper, oracleFeed: oracleFeedPubkey, breakerState: breakerPubkey })
                .rpc();
        } catch {
            // The breaker may be TRIPPED (BreakerSystemLocked) or the same-slot
            // guard may have fired — both are expected safety outcomes, not bugs.
            rejected = true;
        }

        const state = await program.account.breakerState.fetch(breakerPubkey);

        return NextResponse.json({
            price: fromRawPrice(state.lastPrice),
            variance: state.ewmaVariance.toString(),
            maxThreshold: state.maxThreshold.toString(),
            warningThreshold: state.warningThreshold.toString(),
            status: state.status,
            slot: state.lastSlot.toString(),
            rejected,
        });
    } catch (err) {
        return NextResponse.json(
            { error: err instanceof Error ? err.message : 'Unknown keeper error.' },
            { status: 500 }
        );
    }
}
