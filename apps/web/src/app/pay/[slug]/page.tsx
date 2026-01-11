'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getPaymentLinkBySlug, createInvoice } from '@/lib/api';

interface PaymentLinkData {
  id: string;
  slug: string;
  product: {
    id: string;
    name: string;
    description: string | null;
    priceUsdt: string;
    successUrl: string | null;
  };
  merchant: {
    displayName: string;
  };
}

export default function CheckoutPage() {
  const params = useParams();
  const router = useRouter();
  const slug = params.slug as string;

  const [paymentLink, setPaymentLink] = useState<PaymentLinkData | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadPaymentLink() {
      try {
        const { paymentLink } = await getPaymentLinkBySlug(slug);
        setPaymentLink(paymentLink);
      } catch (err: any) {
        setError(err.message || 'Payment link not found');
      } finally {
        setLoading(false);
      }
    }

    loadPaymentLink();
  }, [slug]);

  const handlePay = async () => {
    if (!paymentLink) return;

    setCreating(true);
    setError(null);

    try {
      const { invoice } = await createInvoice(slug);
      router.push(`/invoice/${invoice.id}`);
    } catch (err: any) {
      setError(err.message || 'Failed to create invoice');
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-gray-500">Loading...</div>
      </main>
    );
  }

  if (error && !paymentLink) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8">
        <div className="card max-w-md text-center">
          <div className="text-red-500 text-5xl mb-4">!</div>
          <h1 className="text-xl font-semibold mb-2">Payment Link Not Found</h1>
          <p className="text-gray-600">{error}</p>
        </div>
      </main>
    );
  }

  if (!paymentLink) return null;

  return (
    <main className="min-h-screen flex items-center justify-center p-8 bg-gray-50">
      <div className="card max-w-md w-full">
        <div className="text-center mb-6">
          <div className="text-sm text-gray-500 mb-1">
            {paymentLink.merchant.displayName}
          </div>
          <h1 className="text-2xl font-bold text-gray-900">
            {paymentLink.product.name}
          </h1>
        </div>

        {paymentLink.product.description && (
          <p className="text-gray-600 mb-6 text-center">
            {paymentLink.product.description}
          </p>
        )}

        <div className="bg-gray-50 rounded-lg p-4 mb-6">
          <div className="text-center">
            <div className="text-sm text-gray-500 mb-1">Amount to pay</div>
            <div className="text-3xl font-bold text-gray-900">
              {paymentLink.product.priceUsdt} USDT
            </div>
            <div className="text-sm text-gray-500 mt-1">
              TRON Network (TRC20)
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 px-4 py-3 rounded-lg mb-4 text-sm">
            {error}
          </div>
        )}

        <button
          onClick={handlePay}
          disabled={creating}
          className="btn-primary w-full text-lg py-3"
        >
          {creating ? 'Creating Payment...' : 'Pay Now'}
        </button>

        <p className="text-xs text-gray-400 text-center mt-4">
          You will be shown a unique address to send your payment to.
          <br />
          Payment is processed automatically.
        </p>
      </div>
    </main>
  );
}
