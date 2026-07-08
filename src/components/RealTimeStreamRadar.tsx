'use client';

import { useEffect, useRef, useState } from 'react';
import { useAnchorWallet, useConnection, useWallet } from '@solana/wallet-adapter-react';
import { PublicKey } from '@solana/web3.js';
import { motion, AnimatePresence } from 'framer-motion';
import { LineChart, Line, ResponsiveContainer, YAxis } from 'recharts';
import { toast } from 'sonner';
import { TokenMetadata, fetchTokenMetadata } from '@/lib/jupiter-api';
import { fetchActiveBreakers } from '@/lib/solana-state';
import { BREAKER_STATUS, fromRawPrice, getDeskProgram } from '@/lib/desk-program';
import { sound } from '@/lib/audio-engine';

const TICK_INTERVAL_MS = 6000;

interface RegistryData {
    id: string;
    address: string;
    authority?: string;
    breakerPda?: string;
    oracleFeed?: string;
    status: 'pending' | 'confirmed' | 'failed';
    meta?: TokenMetadata | null;
    stream: { value: number }[];
    basePrice: number | null;
    onChainStatus?: number;
    maxThreshold?: string;
    warningThreshold?: string;
}

const emitLog = (msg: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') => {
    window.dispatchEvent(new CustomEvent('terminal_log', { detail: { msg, type } }));
};

export default function RealTimeStreamRadar() {
    const { publicKey } = useWallet();
    const anchorWallet = useAnchorWallet();
    const { connection } = useConnection();
    const [registries, setRegistries] = useState<RegistryData[]>([]);
    const activeSubscriptions = useRef<Map<string, { sub: number; timer: ReturnType<typeof setInterval> }>>(new Map());
    // Tick intervals are created once per registry and never recreated, so
    // they must read state through a ref rather than closing over `registries`
    // directly — otherwise every tick would see the price as it was the
    // instant the interval was created, not the latest on-chain value.
    const registriesRef = useRef<RegistryData[]>(registries);
    useEffect(() => {
        registriesRef.current = registries;
    }, [registries]);

    // Hydrate with the connected wallet's real on-chain breakers on connect/reload.
    useEffect(() => {
        if (!anchorWallet || !publicKey) return;
        let cancelled = false;

        (async () => {
            try {
                const program = getDeskProgram(connection, anchorWallet);
                const breakers = await fetchActiveBreakers(program, publicKey);
                if (cancelled || breakers.length === 0) return;

                const hydrated: RegistryData[] = await Promise.all(
                    breakers.map(async (b) => {
                        const meta = await fetchTokenMetadata(b.assetMint);
                        return {
                            id: b.pda,
                            address: b.assetMint,
                            authority: b.authority,
                            breakerPda: b.pda,
                            oracleFeed: b.oracleFeed,
                            status: 'confirmed' as const,
                            meta,
                            stream: Array.from({ length: 30 }, () => ({ value: b.lastPrice })),
                            basePrice: b.lastPrice,
                            onChainStatus: b.status,
                            maxThreshold: b.maxThreshold,
                            warningThreshold: b.warningThreshold,
                        };
                    })
                );

                if (!cancelled) {
                    setRegistries((prev) => {
                        const existingIds = new Set(prev.map((r) => r.breakerPda));
                        return [...prev, ...hydrated.filter((h) => !existingIds.has(h.breakerPda))];
                    });
                    emitLog(`[SYS] Restored ${hydrated.length} on-chain circuit breaker(s) for connected wallet.`, 'success');
                }
            } catch (err) {
                console.error('Failed to hydrate active breakers:', err);
            }
        })();

        return () => {
            cancelled = true;
        };
         
    }, [anchorWallet, publicKey, connection]);

    // Optimistic UI flow: provisioning start / confirm / fail
    useEffect(() => {
        const handleStart = async (event: Event) => {
            const { id, address } = (event as CustomEvent<{ id: string; address: string }>).detail;

            setRegistries((prev) => [
                ...prev,
                { id, address, status: 'pending', stream: Array.from({ length: 30 }, () => ({ value: 0 })), basePrice: 0 },
            ]);

            const meta = await fetchTokenMetadata(address);
            setRegistries((prev) => prev.map((reg) => (reg.id === id ? { ...reg, meta } : reg)));
        };

        const handleConfirm = (event: Event) => {
            const { id, breakerPda, oracleFeed, assetMint, authority, initialPrice } = (event as CustomEvent<{
                id: string; breakerPda: string; oracleFeed: string; assetMint: string; authority: string; initialPrice: number;
            }>).detail;

            setRegistries((prev) => prev.map((reg) => (reg.id === id
                ? {
                    ...reg,
                    status: 'confirmed',
                    breakerPda,
                    oracleFeed,
                    authority,
                    address: assetMint,
                    basePrice: initialPrice,
                    onChainStatus: BREAKER_STATUS.NOMINAL,
                    stream: Array.from({ length: 30 }, () => ({ value: initialPrice })),
                }
                : reg)));
        };

        const handleFail = (event: Event) => {
            const { id } = (event as CustomEvent<{ id: string }>).detail;
            setRegistries((prev) => prev.filter((reg) => reg.id !== id));
        };

        window.addEventListener('registry_provisioning_start', handleStart);
        window.addEventListener('registry_provisioning_confirm', handleConfirm);
        window.addEventListener('registry_provisioning_fail', handleFail);

        return () => {
            window.removeEventListener('registry_provisioning_start', handleStart);
            window.removeEventListener('registry_provisioning_confirm', handleConfirm);
            window.removeEventListener('registry_provisioning_fail', handleFail);
        };
    }, []);

    // Drive body-level lockdown styling from real on-chain TRIPPED state.
    useEffect(() => {
        const anyTripped = registries.some((r) => r.onChainStatus === BREAKER_STATUS.TRIPPED);
        document.body.classList.toggle('breach-lockdown', anyTripped);
        return () => {
            document.body.classList.remove('breach-lockdown');
        };
    }, [registries]);

    // Keep each confirmed registry's on-chain state fresh: a live account
    // subscription for push updates, plus a keeper-driven tick loop that
    // advances the mock oracle so there's always something to observe.
    useEffect(() => {
        if (!anchorWallet) return;
        const program = getDeskProgram(connection, anchorWallet);
        const live = new Map(activeSubscriptions.current);

        const confirmedIds = new Set(registries.filter((r) => r.status === 'confirmed' && r.breakerPda).map((r) => r.breakerPda!));

        // Tear down subscriptions for registries no longer present.
        for (const [pda, handle] of live) {
            if (!confirmedIds.has(pda)) {
                connection.removeAccountChangeListener(handle.sub).catch(() => {});
                clearInterval(handle.timer);
                live.delete(pda);
            }
        }

        for (const reg of registries) {
            if (reg.status !== 'confirmed' || !reg.breakerPda || !reg.oracleFeed) continue;
            if (live.has(reg.breakerPda)) continue;

            const breakerPubkey = new PublicKey(reg.breakerPda);

            interface NormalizedState {
                price: number;
                status: number;
                maxThreshold: string;
                warningThreshold: string;
            }

            const applyState = (state: NormalizedState) => {
                setRegistries((prev) => prev.map((r) => (r.breakerPda === reg.breakerPda
                    ? {
                        ...r,
                        basePrice: state.price,
                        onChainStatus: state.status,
                        maxThreshold: state.maxThreshold,
                        warningThreshold: state.warningThreshold,
                        stream: [...r.stream.slice(1), { value: state.price }],
                    }
                    : r)));
            };

            const sub = connection.onAccountChange(breakerPubkey, async () => {
                try {
                    const raw = await program.account.breakerState.fetch(breakerPubkey);
                    applyState({
                        price: fromRawPrice(raw.lastPrice),
                        status: raw.status,
                        maxThreshold: raw.maxThreshold.toString(),
                        warningThreshold: raw.warningThreshold.toString(),
                    });
                } catch (err) {
                    console.error('Failed to refresh breaker state:', err);
                }
            });

            const timer = setInterval(async () => {
                const current = registriesRef.current.find((r) => r.breakerPda === reg.breakerPda);
                if (!current || current.basePrice === null) return;
                try {
                    const res = await fetch('/api/tick', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ breakerPda: reg.breakerPda, oracleFeed: reg.oracleFeed, lastPrice: current.basePrice }),
                    });
                    if (!res.ok) return;
                    const data = await res.json();
                    applyState(data);
                    if (data.status === BREAKER_STATUS.TRIPPED && current.onChainStatus !== BREAKER_STATUS.TRIPPED) {
                        toast.error('SYSTEM LOCKDOWN: VOLATILITY BREACH DETECTED', { duration: 10000 });
                        emitLog('[BREACH] SYSTEM LOCKDOWN ENGAGED — ALL CIRCUITS HALTED', 'error');
                    } else if (data.status === BREAKER_STATUS.WARNING && current.onChainStatus === BREAKER_STATUS.NOMINAL) {
                        emitLog(`[WARN] EWMA variance crossed warning threshold for ${reg.address.slice(0, 6)}...`, 'warning');
                    }
                } catch (err) {
                    console.error('Keeper tick failed:', err);
                }
            }, TICK_INTERVAL_MS);

            live.set(reg.breakerPda, { sub, timer });
        }

        activeSubscriptions.current = live;

        return () => {
            // Cleanup happens on the next effect run / unmount via the map above.
        };
         
    }, [registries, anchorWallet, connection]);

    useEffect(() => {
        return () => {
            for (const handle of activeSubscriptions.current.values()) {
                connection.removeAccountChangeListener(handle.sub).catch(() => {});
                clearInterval(handle.timer);
            }
            activeSubscriptions.current.clear();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleForceSpike = async (reg: RegistryData) => {
        if (!reg.breakerPda || !reg.oracleFeed || reg.basePrice === null) return;
        sound.playAlert();
        try {
            const res = await fetch('/api/tick', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ breakerPda: reg.breakerPda, oracleFeed: reg.oracleFeed, lastPrice: reg.basePrice, forceSpike: true }),
            });
            if (res.ok) {
                const data = await res.json();
                setRegistries((prev) => prev.map((r) => (r.breakerPda === reg.breakerPda
                    ? { ...r, basePrice: data.price, onChainStatus: data.status, stream: [...r.stream.slice(1), { value: data.price }] }
                    : r)));
            }
        } catch (err) {
            console.error('Force spike failed:', err);
        }
    };

    const handleReset = async (reg: RegistryData) => {
        if (!anchorWallet || !publicKey || !reg.breakerPda) return;
        try {
            const program = getDeskProgram(connection, anchorWallet);
            const sig = await program.methods
                .resetBreaker()
                .accountsPartial({ authority: publicKey, breakerState: new PublicKey(reg.breakerPda) })
                .rpc();
            toast.success('System Reset Authorized. Nominal Operations Restored.');
            emitLog(`[SYS] Manual override authorized. Signature: ${sig}`, 'success');
            setRegistries((prev) => prev.map((r) => (r.breakerPda === reg.breakerPda ? { ...r, onChainStatus: BREAKER_STATUS.NOMINAL } : r)));
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Reset failed.';
            toast.error(`Reset failed: ${message}`);
            emitLog(`[ERR] Reset failed: ${message}`, 'error');
        }
    };

    if (registries.length === 0) {
        return (
            <div className="glass-panel" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                No circuit breakers deployed yet. Provision one from the Circuit Parameter Module to see live on-chain telemetry here.
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <AnimatePresence>
                {registries.map((reg) => {
                    const tripped = reg.onChainStatus === BREAKER_STATUS.TRIPPED;
                    const warning = reg.onChainStatus === BREAKER_STATUS.WARNING;
                    return (
                        <motion.div
                            key={reg.id}
                            className="glass-panel"
                            initial={{ opacity: 0, x: 20, scale: 0.95 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{ opacity: 0, x: -20, scale: 0.95 }}
                            transition={{ duration: 0.4 }}
                            style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '180px' }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    {reg.meta?.logoURI && (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={reg.meta.logoURI} alt={`${reg.meta.symbol} token`} width="32" height="32" style={{ borderRadius: '50%' }} />
                                    )}
                                    <div>
                                        <div style={{ fontWeight: 600, fontSize: '1.1rem' }}>
                                            {reg.meta ? `${reg.meta.symbol} Stream Registry` : `Stream Registry // ${reg.id.slice(0, 8)}`}
                                        </div>
                                        <div className="tabular-lock" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                            {reg.status === 'pending' ? 'Provisioning Circuit...' : (
                                                <>
                                                    {reg.meta ? reg.meta.name : 'On-Chain Breaker State'}
                                                    {reg.basePrice !== null && ` • $${reg.basePrice.toFixed(4)}`}
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {reg.status === 'confirmed' && tripped && (
                                        <button
                                            type="button"
                                            onClick={() => handleReset(reg)}
                                            style={{ padding: '4px 12px', borderRadius: '16px', fontSize: '0.75rem', fontWeight: 700, border: '1px solid var(--alert-breach)', background: 'transparent', color: 'var(--alert-breach)', cursor: 'pointer' }}
                                        >
                                            RESET
                                        </button>
                                    )}
                                    {reg.status === 'confirmed' && !tripped && (
                                        <button
                                            type="button"
                                            onClick={() => handleForceSpike(reg)}
                                            title="Force a large price spike to demonstrate the breaker tripping for real"
                                            style={{ padding: '4px 12px', borderRadius: '16px', fontSize: '0.75rem', fontWeight: 600, border: '1px solid var(--border-subtle)', background: 'transparent', color: 'var(--text-secondary)', cursor: 'pointer' }}
                                        >
                                            FORCE SPIKE
                                        </button>
                                    )}
                                    <div style={{
                                        padding: '4px 12px',
                                        borderRadius: '16px',
                                        fontSize: '0.75rem',
                                        fontWeight: 700,
                                        letterSpacing: '0.05em',
                                        background: reg.status === 'pending' ? 'var(--status-pending)' : tripped ? 'var(--alert-breach)' : warning ? 'var(--status-pending)' : 'rgba(16, 185, 129, 0.1)',
                                        color: reg.status === 'pending' ? '#FFFFFF' : (tripped || warning) ? '#FFFFFF' : 'var(--status-nominal)',
                                        border: `1px solid ${reg.status === 'pending' ? 'var(--status-pending)' : tripped ? 'var(--alert-breach)' : warning ? 'var(--status-pending)' : 'var(--status-nominal)'}`,
                                        transition: 'all 0.3s ease'
                                    }}>
                                        {reg.status === 'pending' ? 'PENDING_CONFIRMATION' : tripped ? 'SYSTEM_LOCKDOWN' : warning ? 'WARNING_STATE' : 'NOMINAL_STREAM'}
                                    </div>
                                </div>
                            </div>

                            <div style={{
                                height: '100px',
                                background: 'rgba(0,0,0,0.02)',
                                border: 'var(--border-subtle)',
                                borderRadius: '8px',
                                position: 'relative',
                                overflow: 'hidden'
                            }}>
                                {reg.status === 'pending' ? (
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', opacity: 0.5 }}>
                                        <span className="tabular-lock" style={{ fontSize: '0.8rem', letterSpacing: '0.1em' }}>WAITING FOR SETTLEMENT...</span>
                                    </div>
                                ) : (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={reg.stream}>
                                            <YAxis domain={['auto', 'auto']} hide />
                                            <Line
                                                type="monotone"
                                                dataKey="value"
                                                stroke={tripped ? 'var(--alert-breach)' : warning ? 'var(--status-pending)' : 'var(--status-nominal)'}
                                                strokeWidth={2}
                                                dot={false}
                                                isAnimationActive={false}
                                            />
                                        </LineChart>
                                    </ResponsiveContainer>
                                )}
                                {tripped && (
                                    <motion.div
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        style={{ position: 'absolute', inset: 0, background: 'rgba(239, 68, 68, 0.1)' }}
                                    />
                                )}
                            </div>
                        </motion.div>
                    );
                })}
            </AnimatePresence>
        </div>
    );
}
