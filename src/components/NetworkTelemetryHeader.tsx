'use client';

import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { useEffect, useState } from 'react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';

export default function NetworkTelemetryHeader() {
    const { publicKey, connected, disconnect } = useWallet();
    const { setVisible } = useWalletModal();
    const { connection } = useConnection();
    const [slot, setSlot] = useState<number>(0);
    const [balance, setBalance] = useState<number | null>(null);

    useEffect(() => {
        // Subscribe to slot changes
        const subscriptionId = connection.onSlotChange((slotInfo) => {
            setSlot(slotInfo.slot);
        });
        
        // Fetch initial slot just in case
        connection.getSlot().then(setSlot).catch(console.error);

        return () => {
            connection.removeSlotChangeListener(subscriptionId);
        };
    }, [connection]);

    // Fetch Wallet Balance
    useEffect(() => {
        if (connected && publicKey) {
            connection.getBalance(publicKey).then((lamports) => {
                setBalance(lamports / LAMPORTS_PER_SOL);
            }).catch(console.error);

            // Set up a subscription for balance changes
            const id = connection.onAccountChange(publicKey, (accountInfo) => {
                setBalance(accountInfo.lamports / LAMPORTS_PER_SOL);
            });

            return () => {
                connection.removeAccountChangeListener(id);
            };
        }
    }, [connected, publicKey, connection]);

    return (
        <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '16px 24px',
            borderBottom: 'var(--border-subtle)',
            background: 'var(--glass-surface)',
            backdropFilter: 'var(--glass-blur)',
            position: 'sticky',
            top: 0,
            zIndex: 50,
            marginBottom: '24px'
        }}>
            {/* Left Section: Logo & Status */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div className="desk-logo-rings">
                    <div className="ring-container">
                        <div className="ring ring-1"></div>
                        <div className="ring ring-2"></div>
                    </div>
                    <span style={{ fontWeight: 800, fontSize: '1.2rem', letterSpacing: '-0.03em' }}>desk</span>
                </div>
                <div style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-secondary)',
                    borderLeft: '1px solid var(--border-subtle)',
                    paddingLeft: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                }}>
                    <span style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        backgroundColor: 'var(--status-nominal)',
                        boxShadow: '0 0 8px var(--status-nominal)'
                    }}></span>
                    devnet // operational
                </div>
            </div>

            {/* Center Section: Telemetry */}
            <div className="mono-telemetry" style={{
                fontSize: '0.9rem',
                color: 'var(--text-secondary)',
                padding: '6px 16px',
                background: 'rgba(0,0,0,0.03)',
                borderRadius: '24px',
                border: 'var(--border-subtle)'
            }}>
                SLOT_HEIGHT: <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{slot.toLocaleString()}</span>
            </div>

            {/* Right Section: Wallet Connect */}
            <button
                type="button"
                aria-label={connected ? 'Disconnect wallet' : 'Connect wallet'}
                style={{
                    padding: '8px 16px',
                    borderRadius: '24px',
                    background: connected ? 'rgba(16, 185, 129, 0.1)' : 'rgba(0,0,0,0.05)',
                    border: 'var(--border-subtle)',
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    transition: 'all 0.3s ease',
                    color: 'inherit'
                }}
                onClick={() => connected ? disconnect() : setVisible(true)}
            >
                {connected && publicKey ? (
                    <>
                        {balance !== null && (
                            <span className="mono-telemetry" style={{ color: 'var(--status-nominal)', borderRight: '1px solid var(--status-nominal)', paddingRight: '12px', opacity: 0.8 }}>
                                {balance.toFixed(4)} SOL
                            </span>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{
                                width: '6px', height: '6px', borderRadius: '50%', background: 'var(--status-nominal)', boxShadow: '0 0 6px var(--status-nominal)'
                            }}></span>
                            <span className="mono-telemetry">{publicKey.toBase58().slice(0, 4)}...{publicKey.toBase58().slice(-4)}</span>
                        </div>
                    </>
                ) : (
                    <span style={{ color: 'var(--alert-breach)' }}>CONNECT_WALLET</span>
                )}
            </button>
        </div>
    );
}
