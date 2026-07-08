'use client';

import NetworkTelemetryHeader from '@/components/NetworkTelemetryHeader';
import CircuitParameterModule from '@/components/CircuitParameterModule';
import RealTimeStreamRadar from '@/components/RealTimeStreamRadar';
import SettlementTerminal from '@/components/SettlementTerminal';
import CommandPalette from '@/components/CommandPalette';
import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { AnimatePresence, motion } from 'framer-motion';

export default function Home() {
    const { connected } = useWallet();
    const { setVisible } = useWalletModal();

    return (
        <main style={{ position: 'relative', paddingBottom: '32px' }}>
            <NetworkTelemetryHeader />
            
            <div className="desk-grid">
                <CircuitParameterModule />
                <RealTimeStreamRadar />
            </div>

            <div style={{ padding: '0 24px', maxWidth: '1440px', margin: '0 auto' }}>
                <SettlementTerminal />
            </div>

            <CommandPalette />

            {/* Stage 1: Wallet Authentication Handshake Overlay */}
            <AnimatePresence>
                {!connected && (
                    <motion.div 
                        className="auth-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, backdropFilter: 'blur(0px)' }}
                        transition={{ duration: 0.5 }}
                    >
                        <motion.div 
                            className="glass-panel auth-card"
                            initial={{ scale: 0.9, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            transition={{ duration: 0.4 }}
                        >
                            <h2 style={{ fontSize: '1.5rem', marginBottom: '16px', fontWeight: 600 }}>Authentication Required</h2>
                            <p style={{ color: 'var(--text-secondary)', marginBottom: '32px', fontSize: '0.95rem', lineHeight: 1.5 }}>
                                Connect your developer wallet to authorize telemetry access and provision settlement circuits.
                                <br /><br />
                                <span style={{ opacity: 0.7 }}>Power User: Press <kbd style={{ background: 'rgba(0,0,0,0.1)', padding: '2px 6px', borderRadius: '4px' }}>Cmd + K</kbd> to open Command Palette.</span>
                            </p>
                            <motion.button 
                                className="premium-btn" 
                                onClick={() => setVisible(true)}
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                            >
                                AUTHORIZE WALLET
                            </motion.button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </main>
    );
}
