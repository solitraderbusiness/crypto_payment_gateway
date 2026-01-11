'use client';

import { useEffect, useState } from 'react';
import { getPaymentLinks, updatePaymentLink } from '@/lib/api';
import { Copy, Check, ExternalLink, ToggleLeft, ToggleRight } from 'lucide-react';

interface PaymentLink {
  id: string;
  slug: string;
  url: string;
  active: boolean;
  createdAt: string;
  product: {
    id: string;
    name: string;
    priceUsdt: string;
  };
  _count: {
    invoices: number;
  };
}

export default function PaymentLinksPage() {
  const [links, setLinks] = useState<PaymentLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);

  const loadLinks = async () => {
    try {
      const data = await getPaymentLinks();
      setLinks(data.paymentLinks);
    } catch (error) {
      console.error('Failed to load payment links:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLinks();
  }, []);

  const copyToClipboard = async (url: string, id: string) => {
    await navigator.clipboard.writeText(url);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleToggleActive = async (link: PaymentLink) => {
    try {
      await updatePaymentLink(link.id, !link.active);
      loadLinks();
    } catch (err: any) {
      alert(err.message || 'Failed to update payment link');
    }
  };

  if (loading) {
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
        <h1 className="text-2xl font-bold">Payment Links</h1>
      </div>

      {links.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-gray-500 mb-4">No payment links yet</p>
          <p className="text-sm text-gray-400">
            Create a product first, then generate payment links from the products page.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {links.map((link) => (
            <div key={link.id} className="card">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="font-semibold">{link.product.name}</h3>
                    <span
                      className={`text-xs px-2 py-1 rounded-full ${
                        link.active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {link.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-primary-600 font-bold mb-2">
                    {link.product.priceUsdt} USDT
                  </p>
                  <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-2">
                    <code className="flex-1 text-sm truncate">{link.url}</code>
                    <button
                      onClick={() => copyToClipboard(link.url, link.id)}
                      className="p-1 hover:bg-gray-200 rounded"
                    >
                      {copied === link.id ? (
                        <Check className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4 text-gray-600" />
                      )}
                    </button>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 hover:bg-gray-200 rounded"
                    >
                      <ExternalLink className="w-4 h-4 text-gray-600" />
                    </a>
                  </div>
                  <div className="flex gap-4 mt-2 text-sm text-gray-500">
                    <span>{link._count.invoices} invoices</span>
                    <span>Created {new Date(link.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
                <button
                  onClick={() => handleToggleActive(link)}
                  className="p-2 hover:bg-gray-100 rounded-lg"
                  title={link.active ? 'Deactivate' : 'Activate'}
                >
                  {link.active ? (
                    <ToggleRight className="w-8 h-8 text-green-600" />
                  ) : (
                    <ToggleLeft className="w-8 h-8 text-gray-400" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
