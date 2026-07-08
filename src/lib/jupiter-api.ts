export interface TokenMetadata {
    address: string;
    symbol: string;
    name: string;
    logoURI: string;
}

export async function fetchTokenMetadata(mintAddress: string): Promise<TokenMetadata | null> {
    try {
        const response = await fetch(`https://tokens.jup.ag/token/${mintAddress}`);
        if (!response.ok) return null;
        const data = await response.json();
        return {
            address: data.address,
            symbol: data.symbol,
            name: data.name,
            logoURI: data.logoURI,
        };
    } catch (e) {
        console.error('Failed to fetch token metadata:', e);
        return null;
    }
}

export async function fetchTokenPrice(mintAddress: string): Promise<number | null> {
    try {
        const response = await fetch(`https://price.jup.ag/v6/price?ids=${mintAddress}`);
        if (!response.ok) return null;
        const data = await response.json();
        if (data && data.data && data.data[mintAddress] && data.data[mintAddress].price) {
            return data.data[mintAddress].price;
        }
        return null;
    } catch (e) {
        console.error('Failed to fetch token price:', e);
        return null;
    }
}
