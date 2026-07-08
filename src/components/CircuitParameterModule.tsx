'use client';

import { useState } from 'react';
import { useAnchorWallet, useConnection, useWallet } from '@solana/wallet-adapter-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { sound } from '@/lib/audio-engine';
import { Keypair, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import { fetchTokenPrice } from '@/lib/jupiter-api';
import { computeThresholds, deriveBreakerPda, getDeskProgram, toRawPrice } from '@/lib/desk-program';

const ORACLE_ACCOUNT_SPACE = 64;

export default function CircuitParameterModule() {
    const { connected, publicKey, sendTransaction } = useWallet();
    const anchorWallet = useAnchorWallet();
    const { connection } = useConnection();
    const [tokenAddress, setTokenAddress] = useState('');
    const [safetyLimit, setSafetyLimit] = useState('');
    const [isBroadcasting, setIsBroadcasting] = useState(false);

    const emitLog = (msg: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') => {
        window.dispatchEvent(new CustomEvent('terminal_log', { detail: { msg, type } }));
    };

    const handleBroadcast = async () => {
        if (!connected || !publicKey || !anchorWallet) {
            toast.error('Connect a wallet before provisioning a registry.');
            return;
        }

        let assetMint: PublicKey;
        try {
            assetMint = new PublicKey(tokenAddress);
        } catch {
            toast.error('Enter a valid Solana token address.');
            return;
        }

        const parsedSafetyLimit = Number(safetyLimit);
        if (!Number.isFinite(parsedSafetyLimit) || parsedSafetyLimit <= 0 || parsedSafetyLimit > 100) {
            toast.error('Safety limit must be greater than 0 and no more than 100%.');
            return;
        }

        sound.playClick();
        setIsBroadcasting(true);
        emitLog(`[TX] Provisioning on-chain circuit breaker for: ${tokenAddress}`);

        // Pillar III: Optimistic Interaction States
        // Instantly inject the pending registry into the Radar before the network request
        const tempId = `REG-${Date.now().toString().slice(-4)}`;
        window.dispatchEvent(new CustomEvent('registry_provisioning_start', { detail: { id: tempId, address: tokenAddress } }));

        setTokenAddress('');
        setSafetyLimit('');
        toast.loading('Requesting wallet signature...', { id: 'broadcast' });

        try {
            const program = getDeskProgram(connection, anchorWallet);
            const [breakerPda] = deriveBreakerPda(publicKey, assetMint);

            const uiPrice = (await fetchTokenPrice(tokenAddress)) ?? 1.0;
            const initialPriceRaw = toRawPrice(uiPrice);
            const { maxThreshold, warningThreshold } = computeThresholds(initialPriceRaw, parsedSafetyLimit);

            const oracleKeypair = Keypair.generate();
            const rent = await connection.getMinimumBalanceForRentExemption(ORACLE_ACCOUNT_SPACE);

            const createOracleIx = SystemProgram.createAccount({
                fromPubkey: publicKey,
                newAccountPubkey: oracleKeypair.publicKey,
                lamports: rent,
                space: ORACLE_ACCOUNT_SPACE,
                programId: program.programId,
            });

            const writeOracleIx = await program.methods
                .writeOraclePrice(initialPriceRaw)
                .accounts({ signer: publicKey, oracleAccount: oracleKeypair.publicKey })
                .instruction();

            const initIx = await program.methods
                .initializeBreaker(maxThreshold, warningThreshold, initialPriceRaw)
                .accountsPartial({
                    authority: publicKey,
                    assetMint,
                    oracleFeed: oracleKeypair.publicKey,
                    breakerState: breakerPda,
                    systemProgram: SystemProgram.programId,
                })
                .instruction();

            const tx = new Transaction().add(createOracleIx, writeOracleIx, initIx);
            tx.feePayer = publicKey;
            const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
            tx.recentBlockhash = blockhash;

            emitLog(`[RPC_REQ] Awaiting wallet approval for breaker PDA ${breakerPda.toBase58().slice(0, 8)}...`);
            const signature = await sendTransaction(tx, connection, { signers: [oracleKeypair] });

            toast.loading('Confirming on-chain settlement...', { id: 'broadcast' });
            emitLog(`[TX] Confirming settlement on devnet. Signature: ${signature}`);
            await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed');

            setIsBroadcasting(false);
            toast.success('Registry Provisioned On-Chain', { id: 'broadcast' });
            emitLog(`[SIG] Settlement confirmed. Signature: ${signature}`, 'success');

            window.dispatchEvent(new CustomEvent('registry_provisioning_confirm', {
                detail: {
                    id: tempId,
                    breakerPda: breakerPda.toBase58(),
                    oracleFeed: oracleKeypair.publicKey.toBase58(),
                    assetMint: assetMint.toBase58(),
                    authority: publicKey.toBase58(),
                    initialPrice: uiPrice,
                },
            }));
        } catch (err) {
            setIsBroadcasting(false);
            const message = err instanceof Error ? err.message : 'Unknown error broadcasting transaction.';
            toast.error(`Provisioning failed: ${message}`, { id: 'broadcast' });
            emitLog(`[ERR] Provisioning failed: ${message}`, 'error');
            window.dispatchEvent(new CustomEvent('registry_provisioning_fail', { detail: { id: tempId } }));
        }
    };

    return (
        <motion.div
            className="glass-panel"
            style={{ padding: '32px' }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
        >
            <h2 style={{ fontSize: '1.2rem', marginBottom: '24px', fontWeight: 600 }}>Circuit Parameter Module</h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '8px', fontWeight: 500 }}>
                        TARGET TOKEN ADDRESS
                    </label>
                    <input
                        className="recessed-input mono-telemetry"
                        type="text"
                        placeholder="e.g. EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
                        value={tokenAddress}
                        onChange={(e) => setTokenAddress(e.target.value)}
                        disabled={isBroadcasting}
                    />
                </div>

                <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '8px', fontWeight: 500 }}>
                        VOLATILITY SAFETY LIMIT (%)
                    </label>
                    <input
                        className="recessed-input mono-telemetry"
                        type="number"
                        min="0.01"
                        max="100"
                        step="0.01"
                        placeholder="15.00"
                        value={safetyLimit}
                        onChange={(e) => setSafetyLimit(e.target.value)}
                        disabled={isBroadcasting}
                    />
                </div>

                <div style={{ marginTop: '12px' }}>
                    <motion.button
                        className="premium-btn"
                        onClick={handleBroadcast}
                        disabled={isBroadcasting || !tokenAddress || !safetyLimit}
                        whileHover={!(isBroadcasting || !tokenAddress || !safetyLimit) ? { scale: 1.02 } : {}}
                        whileTap={!(isBroadcasting || !tokenAddress || !safetyLimit) ? { scale: 0.98 } : {}}
                    >
                        {isBroadcasting ? (
                            <>
                                <motion.svg
                                    className="animate-spin"
                                    style={{ width: '20px', height: '20px' }}
                                    xmlns="http://www.w3.org/2000/svg"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    animate={{ rotate: 360 }}
                                    transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                                >
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </motion.svg>
                                <span>PROCESSING</span>
                            </>
                        ) : (
                            'EXECUTE DEPLOYMENT'
                        )}
                    </motion.button>
                </div>
            </div>
        </motion.div>
    );
}
