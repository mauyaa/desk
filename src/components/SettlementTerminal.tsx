'use client';

import { useEffect, useState, useRef } from 'react';

interface LogEntry {
    id: number;
    timestamp: string;
    msg: string;
    type: 'info' | 'success' | 'error' | 'warning';
}

interface TerminalLogDetail {
    msg: string;
    type?: LogEntry['type'];
}

export default function SettlementTerminal() {
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const endRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const appendLog = ({ msg, type = 'info' }: TerminalLogDetail) => {
            const now = new Date();
            const timestamp = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}.${now.getMilliseconds().toString().padStart(3, '0')}`;
            
            setLogs(prev => {
                const newLogs = [...prev, { id: Date.now() + Math.random(), timestamp, msg, type }];
                // Keep only last 50 logs to prevent memory bloat
                return newLogs.slice(-50);
            });
        };

        const handleLog = (event: Event) => {
            appendLog((event as CustomEvent<TerminalLogDetail>).detail);
        };

        const handleClear = () => setLogs([]);

        window.addEventListener('terminal_log', handleLog);
        window.addEventListener('terminal_clear', handleClear);
        
        // Initial boot sequence log
        appendLog({ msg: '[SYS] Settlement Terminal Initialized. Awaiting RPC events...' });

        return () => {
            window.removeEventListener('terminal_log', handleLog);
            window.removeEventListener('terminal_clear', handleClear);
        };
    }, []);

    // Auto-scroll to bottom
    useEffect(() => {
        if (endRef.current) {
            endRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [logs]);

    const getColor = (type: string) => {
        switch (type) {
            case 'success': return 'var(--status-nominal)';
            case 'error': return 'var(--alert-breach)';
            case 'warning': return '#F59E0B'; // Amber
            default: return 'var(--text-secondary)';
        }
    };

    return (
        <div style={{
            marginTop: '24px',
            background: 'var(--glass-surface)',
            backdropFilter: 'var(--glass-blur)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            height: '250px'
        }}>
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid var(--border-subtle)',
                paddingBottom: '8px'
            }}>
                <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>RPC SETTLEMENT LOGS</span>
                <span className="mono-telemetry" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>CONNECTION: STABLE</span>
            </div>
            
            <div style={{
                flex: 1,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.8rem',
                paddingRight: '8px'
            }} className="custom-scrollbar">
                {logs.map(log => (
                    <div key={log.id} style={{ display: 'flex', gap: '16px' }}>
                        <span style={{ color: 'var(--text-secondary)', opacity: 0.6, flexShrink: 0 }}>[{log.timestamp}]</span>
                        <span style={{ color: getColor(log.type), wordBreak: 'break-all' }}>{log.msg}</span>
                    </div>
                ))}
                <div ref={endRef} />
            </div>
            <style>{`
                .custom-scrollbar::-webkit-scrollbar { width: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: rgba(0,0,0,0.02); }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.1); border-radius: 4px; }
            `}</style>
        </div>
    );
}
