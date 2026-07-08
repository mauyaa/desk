/**
 * Extreme Performance Binary Unpacker
 * Pillar IV: Optimized Binary Account Ingestion
 * 
 * Instead of relying on heavy third-party SDKs to parse JSON RPC payloads,
 * we utilize direct byte-offset memory reading via standard DataView.
 */

// Simulated Binary Payload:
// [0-7] 8 bytes: Int64LE (Price Mantissa)
// [8-11] 4 bytes: Int32LE (Price Exponent)
export function unpackOracleBinary(buffer: ArrayBuffer): number {
    const view = new DataView(buffer);
    
    // Client-Side Binary Unpacking: Exact offset extraction
    const mantissa = Number(view.getBigInt64(0, true)); // offset 0, little-endian
    const exponent = view.getInt32(8, true);            // offset 8, little-endian
    
    return mantissa * Math.pow(10, exponent);
}

/**
 * Pillar I: Real-Time State Pipeline (Zero Polling)
 * We simulate a persistent WebSocket connection returning raw Account buffers.
 */
class BinaryStreamManager {
    private subscriptions = new Map<string, ReturnType<typeof setInterval>>();
    private basePrices: Map<string, number> = new Map();

    // Emulates connection.onAccountChange(...)
    public subscribeToAccount(targetId: string, basePrice: number, callback: (rawBuffer: ArrayBuffer) => void) {
        this.unsubscribe(targetId);
        this.basePrices.set(targetId, basePrice);
        
        // Emulate network validator streaming binary buffer frames
        const intervalId = setInterval(() => {
            const currentBase = this.basePrices.get(targetId) || 50;
            // Generate a +/- 0.5% fluctuation
            const fluctuation = currentBase * (Math.random() * 0.01 - 0.005);
            const newPrice = currentBase + fluctuation;
            
            // Encode to our strict binary format
            const buffer = new ArrayBuffer(12);
            const view = new DataView(buffer);
            
            // We use an exponent of -4
            const exponent = -4;
            const mantissa = BigInt(Math.round(newPrice * 10000));
            
            view.setBigInt64(0, mantissa, true);
            view.setInt32(8, exponent, true);
            
            // Push binary to callback frame
            callback(buffer);
        }, 300); // 300ms network tick rate

        this.subscriptions.set(targetId, intervalId);
    }

    public unsubscribe(targetId: string) {
        if (this.subscriptions.has(targetId)) {
            clearInterval(this.subscriptions.get(targetId));
            this.subscriptions.delete(targetId);
            this.basePrices.delete(targetId);
        }
    }
}

export const binaryStreamManager = new BinaryStreamManager();
