'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, Check, Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { getInvoice } from '@/lib/api';

interface Invoice {
  id: string;
  amountUsdt: string;
  currency: string;
  chain: string;
  depositAddress: string;
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'EXPIRED';
  paidAmount: string;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  payments: Array<{
    id: string;
    txid: string;
    fromAddress: string;
    amountUsdt: string;
    blockTime: string;
  }>;
}

export default function InvoicePage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [product, setProduct] = useState<any>(null);
  const [successUrl, setSuccessUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [timeLeft, setTimeLeft] = useState<string>('');

  const loadInvoice = useCallback(async () => {
    try {
      const data = await getInvoice(id);
      setInvoice(data.invoice);
      setProduct(data.product);
      setSuccessUrl(data.successUrl);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Invoice not found');
    } finally {
      setLoading(false);
    }
  }, [id]);

  // Initial load and polling
  useEffect(() => {
    loadInvoice();

    // Poll for status updates every 5 seconds
    const interval = setInterval(() => {
      loadInvoice();
    }, 5000);

    return () => clearInterval(interval);
  }, [loadInvoice]);

  // Countdown timer
  useEffect(() => {
    if (!invoice || invoice.status !== 'PENDING') return;

    const updateTimer = () => {
      const expiresAt = new Date(invoice.expiresAt).getTime();
      const now = Date.now();
      const diff = expiresAt - now;

      if (diff <= 0) {
        setTimeLeft('Expired');
        loadInvoice(); // Refresh to get updated status
        return;
      }

      const minutes = Math.floor(diff / 60000);
      const seconds = Math.floor((diff % 60000) / 1000);
      setTimeLeft(`${minutes}:${seconds.toString().padStart(2, '0')}`);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);

    return () => clearInterval(interval);
  }, [invoice, loadInvoice]);

  // Redirect on payment success
  useEffect(() => {
    if (invoice?.status === 'PAID' && successUrl) {
      const timer = setTimeout(() => {
        window.location.href = `${successUrl}?invoice_id=${invoice.id}&status=paid`;
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [invoice, successUrl]);

  const copyToClipboard = async (text: string, type: 'address' | 'amount') => {
    await navigator.clipboard.writeText(text);
    if (type === 'address') {
      setCopiedAddress(true);
      setTimeout(() => setCopiedAddress(false), 2000);
    } else {
      setCopiedAmount(true);
      setTimeout(() => setCopiedAmount(false), 2000);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-gray-500">Loading invoice...</div>
      </main>
    );
  }

  if (error || !invoice) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8">
        <div className="card max-w-md text-center">
          <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-xl font-semibold mb-2">Invoice Not Found</h1>
          <p className="text-gray-600">{error}</p>
        </div>
      </main>
    );
  }

  const isPaid = invoice.status === 'PAID';
  const isExpired = invoice.status === 'EXPIRED';
  const isPartial = invoice.status === 'PARTIAL';
  const isPending = invoice.status === 'PENDING';

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-gray-50">
      <div className="card max-w-md w-full">
        {/* Status Banner */}
        {isPaid && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6 text-center">
            <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-2" />
            <h2 className="text-xl font-semibold text-green-800">Payment Received!</h2>
            <p className="text-green-600 text-sm mt-1">
              {successUrl ? 'Redirecting you shortly...' : 'Thank you for your payment'}
            </p>
          </div>
        )}

        {isExpired && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 text-center">
            <XCircle className="w-12 h-12 text-red-500 mx-auto mb-2" />
            <h2 className="text-xl font-semibold text-red-800">Payment Time Expired</h2>
            <p className="text-red-600 text-sm mt-1">
              This invoice has expired. Please create a new one.
            </p>
          </div>
        )}

        {isPartial && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6 text-center">
            <AlertCircle className="w-12 h-12 text-yellow-500 mx-auto mb-2" />
            <h2 className="text-xl font-semibold text-yellow-800">Partial Payment</h2>
            <p className="text-yellow-600 text-sm mt-1">
              We received {invoice.paidAmount} USDT. Please send the remaining amount.
            </p>
          </div>
        )}

        {/* Product Info */}
        {product && (
          <div className="text-center mb-4">
            <h1 className="text-xl font-semibold">{product.name}</h1>
          </div>
        )}

        {/* Amount */}
        <div className="bg-gray-50 rounded-lg p-4 mb-6">
          <div className="flex justify-between items-center mb-2">
            <span className="text-gray-600">Send exactly</span>
            <button
              onClick={() => copyToClipboard(invoice.amountUsdt, 'amount')}
              className="text-primary-600 hover:text-primary-700 text-sm flex items-center gap-1"
            >
              {copiedAmount ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              Copy
            </button>
          </div>
          <div className="text-3xl font-bold text-center">
            {invoice.amountUsdt} USDT
          </div>
          <div className="text-center text-sm text-gray-500 mt-1">
            Network: TRON (TRC20)
          </div>
        </div>

        {/* QR Code and Address (only show if pending) */}
        {(isPending || isPartial) && (
          <>
            {/* QR Code */}
            <div className="flex justify-center mb-6">
              <div className="p-4 bg-white rounded-lg shadow-inner">
                <QRCodeSVG
                  value={invoice.depositAddress}
                  size={200}
                  level="M"
                  includeMargin
                />
              </div>
            </div>

            {/* Address */}
            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-gray-600 text-sm">Send to this address</span>
                <button
                  onClick={() => copyToClipboard(invoice.depositAddress, 'address')}
                  className="text-primary-600 hover:text-primary-700 text-sm flex items-center gap-1"
                >
                  {copiedAddress ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  Copy
                </button>
              </div>
              <div className="bg-gray-100 rounded-lg p-3 break-all font-mono text-sm">
                {invoice.depositAddress}
              </div>
            </div>

            {/* Timer */}
            <div className="flex items-center justify-center gap-2 text-gray-600 mb-4">
              <Clock className="w-5 h-5" />
              <span>Time remaining: <strong>{timeLeft}</strong></span>
            </div>

            {/* Status */}
            <div className="flex items-center justify-center gap-2 text-gray-500 text-sm">
              <div className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse" />
              Waiting for payment...
            </div>
          </>
        )}

        {/* Payments received */}
        {invoice.payments.length > 0 && (
          <div className="mt-6 pt-6 border-t">
            <h3 className="font-semibold mb-3">Payments Received</h3>
            <div className="space-y-2">
              {invoice.payments.map((payment) => (
                <div key={payment.id} className="bg-gray-50 rounded-lg p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Amount:</span>
                    <span className="font-medium">{payment.amountUsdt} USDT</span>
                  </div>
                  <div className="flex justify-between mt-1">
                    <span className="text-gray-600">TX:</span>
                    <a
                      href={`https://tronscan.org/#/transaction/${payment.txid}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary-600 hover:underline truncate max-w-[200px]"
                    >
                      {payment.txid.slice(0, 16)}...
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Instructions */}
        {(isPending || isPartial) && (
          <div className="mt-6 pt-6 border-t text-xs text-gray-400 space-y-2">
            <p>1. Open your TRON wallet (TronLink, Trust Wallet, etc.)</p>
            <p>2. Send exactly {invoice.amountUsdt} USDT to the address above</p>
            <p>3. Make sure to use the TRON (TRC20) network</p>
            <p>4. Payment will be detected automatically</p>
          </div>
        )}
      </div>
    </main>
  );
}
