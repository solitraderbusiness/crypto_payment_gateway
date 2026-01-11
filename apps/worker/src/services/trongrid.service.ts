/**
 * TronGrid Service
 *
 * Fetches TRC20 transfer events from the TRON blockchain
 */

import { config, trongridUrl } from '../config';
import { hexToTronAddress, rawToUsdt, sleep } from '@payment-gateway/shared';

export interface TRC20Transfer {
  transaction_id: string;
  token_info: {
    symbol: string;
    address: string;
    decimals: number;
    name: string;
  };
  block_timestamp: number;
  from: string;
  to: string;
  type: string;
  value: string;
}

export interface TRC20TransfersResponse {
  data: TRC20Transfer[];
  success: boolean;
  meta?: {
    at: number;
    fingerprint?: string;
    page_size: number;
  };
}

/**
 * Fetch TRC20 transfers to a specific address
 */
export async function getTRC20Transfers(
  address: string,
  options: {
    contractAddress?: string;
    minTimestamp?: number;
    limit?: number;
  } = {}
): Promise<TRC20Transfer[]> {
  const { contractAddress = config.USDT_CONTRACT_ADDRESS, minTimestamp, limit = 50 } = options;

  // Build URL
  const params = new URLSearchParams({
    only_to: 'true',
    limit: limit.toString(),
  });

  if (contractAddress) {
    params.set('contract_address', contractAddress);
  }

  if (minTimestamp) {
    params.set('min_timestamp', minTimestamp.toString());
  }

  const url = `${trongridUrl}/v1/accounts/${address}/transactions/trc20?${params}`;

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (config.TRONGRID_API_KEY) {
      headers['TRON-PRO-API-KEY'] = config.TRONGRID_API_KEY;
    }

    const response = await fetch(url, { headers });

    if (!response.ok) {
      // Handle rate limiting
      if (response.status === 429) {
        console.warn('TronGrid rate limit hit, backing off...');
        await sleep(5000);
        return getTRC20Transfers(address, options);
      }

      throw new Error(`TronGrid API error: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as TRC20TransfersResponse;

    if (!data.success) {
      throw new Error('TronGrid API returned unsuccessful response');
    }

    return data.data || [];
  } catch (error) {
    console.error(`Error fetching transfers for ${address}:`, error);
    throw error;
  }
}

/**
 * Parse a TRC20 transfer into a standardized format
 */
export function parseTransfer(transfer: TRC20Transfer): {
  txid: string;
  fromAddress: string;
  toAddress: string;
  amountUsdt: string;
  amountRaw: string;
  blockTime: Date;
  rawJson: TRC20Transfer;
} {
  return {
    txid: transfer.transaction_id,
    fromAddress: transfer.from,
    toAddress: transfer.to,
    amountUsdt: rawToUsdt(transfer.value),
    amountRaw: transfer.value,
    blockTime: new Date(transfer.block_timestamp),
    rawJson: transfer,
  };
}

/**
 * Mock TronGrid service for sandbox mode
 */
export class MockTronGridService {
  private mockTransfers: Map<string, TRC20Transfer[]> = new Map();

  /**
   * Add a mock transfer for testing
   */
  addMockTransfer(toAddress: string, transfer: Partial<TRC20Transfer>) {
    const fullTransfer: TRC20Transfer = {
      transaction_id: transfer.transaction_id || `mock_tx_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      token_info: {
        symbol: 'USDT',
        address: config.USDT_CONTRACT_ADDRESS,
        decimals: 6,
        name: 'Tether USD',
      },
      block_timestamp: transfer.block_timestamp || Date.now(),
      from: transfer.from || 'TTestSenderAddress123456789012345',
      to: toAddress,
      type: 'Transfer',
      value: transfer.value || '1000000', // 1 USDT
    };

    const existing = this.mockTransfers.get(toAddress) || [];
    existing.push(fullTransfer);
    this.mockTransfers.set(toAddress, existing);
  }

  /**
   * Get mock transfers
   */
  getTransfers(address: string): TRC20Transfer[] {
    return this.mockTransfers.get(address) || [];
  }

  /**
   * Clear all mock transfers
   */
  clearAll() {
    this.mockTransfers.clear();
  }
}

// Export singleton for sandbox mode
export const mockTronGrid = new MockTronGridService();

/**
 * Get transfers - uses mock in sandbox mode
 */
export async function getTransfersForAddress(
  address: string,
  minTimestamp?: number
): Promise<TRC20Transfer[]> {
  if (config.SANDBOX_MODE) {
    console.log(`[SANDBOX] Getting mock transfers for ${address}`);
    const transfers = mockTronGrid.getTransfers(address);
    if (minTimestamp) {
      return transfers.filter((t) => t.block_timestamp >= minTimestamp);
    }
    return transfers;
  }

  return getTRC20Transfers(address, { minTimestamp });
}
