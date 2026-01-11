'use client';

import { useEffect, useState } from 'react';
import { getMerchantInvoices } from '@/lib/api';
import { ExternalLink, Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';

interface Invoice {
  id: string;
  amountUsdt: string;
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'EXPIRED';
  paidAmount: string;
  depositAddress: string;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  product: {
    name: string;
  } | null;
  payments: Array<{
    id: string;
    txid: string;
    amountUsdt: string;
    fromAddress: string;
    blockTime: string;
  }>;
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadInvoices = async () => {
    try {
      const data = await getMerchantInvoices({ status: filter || undefined, page });
      setInvoices(data.invoices);
      setTotalPages(data.pagination.totalPages);
    } catch (error) {
      console.error('Failed to load invoices:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    loadInvoices();
  }, [filter, page]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return (
          <span className="flex items-center gap-1 text-green-700 bg-green-100 px-2 py-1 rounded-full text-xs">
            <CheckCircle className="w-3 h-3" />
            Paid
          </span>
        );
      case 'PENDING':
        return (
          <span className="flex items-center gap-1 text-yellow-700 bg-yellow-100 px-2 py-1 rounded-full text-xs">
            <Clock className="w-3 h-3" />
            Pending
          </span>
        );
      case 'PARTIAL':
        return (
          <span className="flex items-center gap-1 text-orange-700 bg-orange-100 px-2 py-1 rounded-full text-xs">
            <AlertCircle className="w-3 h-3" />
            Partial
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="flex items-center gap-1 text-red-700 bg-red-100 px-2 py-1 rounded-full text-xs">
            <XCircle className="w-3 h-3" />
            Expired
          </span>
        );
      default:
        return null;
    }
  };

  if (loading && invoices.length === 0) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-48 mb-8" />
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-gray-200 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold">Invoices</h1>
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(1);
          }}
          className="input w-auto"
        >
          <option value="">All Status</option>
          <option value="PENDING">Pending</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partial</option>
          <option value="EXPIRED">Expired</option>
        </select>
      </div>

      {invoices.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-gray-500">No invoices found</p>
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {invoices.map((invoice) => (
              <div key={invoice.id} className="card">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <div className="flex items-center gap-3 mb-1">
                      <h3 className="font-semibold">
                        {invoice.product?.name || 'Custom Invoice'}
                      </h3>
                      {getStatusBadge(invoice.status)}
                    </div>
                    <p className="text-sm text-gray-500">
                      {new Date(invoice.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold">{invoice.amountUsdt} USDT</p>
                    {invoice.paidAmount !== '0' && invoice.paidAmount !== invoice.amountUsdt && (
                      <p className="text-sm text-gray-500">
                        Received: {invoice.paidAmount} USDT
                      </p>
                    )}
                  </div>
                </div>

                <div className="text-sm">
                  <div className="flex items-center gap-2 text-gray-500 mb-2">
                    <span>Address:</span>
                    <code className="bg-gray-100 px-2 py-1 rounded text-xs">
                      {invoice.depositAddress}
                    </code>
                  </div>

                  {invoice.payments.length > 0 && (
                    <div className="mt-3 pt-3 border-t">
                      <p className="text-gray-600 mb-2">Payments:</p>
                      <div className="space-y-1">
                        {invoice.payments.map((payment) => (
                          <div
                            key={payment.id}
                            className="flex justify-between items-center text-sm"
                          >
                            <a
                              href={`https://tronscan.org/#/transaction/${payment.txid}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary-600 hover:underline flex items-center gap-1"
                            >
                              {payment.txid.slice(0, 16)}...
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <span>{payment.amountUsdt} USDT</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-6">
              <button
                onClick={() => setPage(page - 1)}
                disabled={page === 1}
                className="btn-secondary disabled:opacity-50"
              >
                Previous
              </button>
              <span className="px-4 py-2">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage(page + 1)}
                disabled={page === totalPages}
                className="btn-secondary disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
