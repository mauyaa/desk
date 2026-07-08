'use client';

import { useEffect, useState } from 'react';
import { Command } from 'cmdk';
import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { sound } from '@/lib/audio-engine';

export default function CommandPalette() {
    const [open, setOpen] = useState(false);
    const { connected, disconnect } = useWallet();
    const { setVisible } = useWalletModal();

    useEffect(() => {
        const down = (e: KeyboardEvent) => {
            if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                setOpen((open) => !open);
            }
        };

        document.addEventListener('keydown', down);
        return () => document.removeEventListener('keydown', down);
    }, []);

    if (!open) return null;

    const runCommand = (command: () => void) => {
        sound.playClick();
        setOpen(false);
        command();
    };

    const emitLog = (msg: string, type: 'info' | 'success' | 'error' | 'warning' = 'info') => {
        window.dispatchEvent(new CustomEvent('terminal_log', { detail: { msg, type } }));
    };

    return (
        <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(250, 250, 250, 0.4)',
            backdropFilter: 'blur(8px)',
            zIndex: 200,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            paddingTop: '15vh'
        }} onClick={() => setOpen(false)}>
            <div 
                style={{
                    width: '100%',
                    maxWidth: '640px',
                    background: 'var(--glass-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '16px',
                    boxShadow: '0 24px 48px rgba(0,0,0,0.05)',
                    overflow: 'hidden'
                }}
                onClick={(e) => e.stopPropagation()}
            >
                <Command label="Global Command Palette">
                    <Command.Input 
                        placeholder="Type a command or search..." 
                        style={{
                            width: '100%',
                            padding: '20px 24px',
                            fontSize: '1.1rem',
                            border: 'none',
                            borderBottom: '1px solid var(--border-subtle)',
                            background: 'transparent',
                            color: 'var(--text-primary)',
                            outline: 'none'
                        }}
                        autoFocus
                    />
                    <Command.List style={{ padding: '12px', maxHeight: '300px', overflowY: 'auto' }}>
                        <Command.Empty style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                            No results found.
                        </Command.Empty>

                        <Command.Group heading={<div style={{ padding: '8px 12px', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Wallet Connectivity</div>}>
                            {!connected ? (
                                <Command.Item onSelect={() => runCommand(() => setVisible(true))} className="cmdk-item">
                                    Authenticate / Connect Wallet
                                </Command.Item>
                            ) : (
                                <Command.Item onSelect={() => runCommand(() => { disconnect(); emitLog('[SYS] Wallet disconnected', 'warning'); })} className="cmdk-item">
                                    Terminate Wallet Session
                                </Command.Item>
                            )}
                        </Command.Group>

                        <Command.Group heading={<div style={{ padding: '8px 12px', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginTop: '12px' }}>System Diagnostics</div>}>
                            <Command.Item onSelect={() => runCommand(() => {
                                window.dispatchEvent(new Event('terminal_clear'));
                            })} className="cmdk-item">
                                Clear Terminal Logs
                            </Command.Item>
                        </Command.Group>
                    </Command.List>
                </Command>
            </div>
            
            <style>{`
                .cmdk-item {
                    padding: 12px;
                    border-radius: 8px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    color: var(--text-primary);
                    font-size: 0.95rem;
                }
                .cmdk-item[data-selected="true"], .cmdk-item:hover {
                    background: rgba(0,0,0,0.04);
                }
            `}</style>
        </div>
    );
}
