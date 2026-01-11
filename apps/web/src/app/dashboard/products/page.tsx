'use client';

import { useEffect, useState } from 'react';
import { getProducts, createProduct, updateProduct, deleteProduct, createPaymentLink } from '@/lib/api';
import { Plus, Edit2, Trash2, Link as LinkIcon, X } from 'lucide-react';

interface Product {
  id: string;
  name: string;
  description: string | null;
  priceUsdt: string;
  active: boolean;
  successUrl: string | null;
  _count: {
    paymentLinks: number;
    invoices: number;
  };
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    priceUsdt: '',
    successUrl: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadProducts = async () => {
    try {
      const data = await getProducts();
      setProducts(data.products);
    } catch (error) {
      console.error('Failed to load products:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormData({ name: '', description: '', priceUsdt: '', successUrl: '' });
    setError(null);
    setShowModal(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      description: product.description || '',
      priceUsdt: product.priceUsdt,
      successUrl: product.successUrl || '',
    });
    setError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, {
          name: formData.name,
          description: formData.description || undefined,
          priceUsdt: formData.priceUsdt,
          successUrl: formData.successUrl || null,
        });
      } else {
        await createProduct({
          name: formData.name,
          description: formData.description || undefined,
          priceUsdt: formData.priceUsdt,
          successUrl: formData.successUrl || undefined,
        });
      }
      setShowModal(false);
      loadProducts();
    } catch (err: any) {
      setError(err.message || 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product: Product) => {
    if (!confirm(`Are you sure you want to delete "${product.name}"?`)) return;

    try {
      await deleteProduct(product.id);
      loadProducts();
    } catch (err: any) {
      alert(err.message || 'Failed to delete product');
    }
  };

  const handleCreateLink = async (product: Product) => {
    try {
      const { paymentLink } = await createPaymentLink(product.id);
      alert(`Payment link created!\n\n${paymentLink.url}`);
      loadProducts();
    } catch (err: any) {
      alert(err.message || 'Failed to create payment link');
    }
  };

  const handleToggleActive = async (product: Product) => {
    try {
      await updateProduct(product.id, { active: !product.active });
      loadProducts();
    } catch (err: any) {
      alert(err.message || 'Failed to update product');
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
        <h1 className="text-2xl font-bold">Products</h1>
        <button onClick={openCreateModal} className="btn-primary flex items-center gap-2">
          <Plus className="w-5 h-5" />
          Add Product
        </button>
      </div>

      {products.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-gray-500 mb-4">No products yet</p>
          <button onClick={openCreateModal} className="btn-primary">
            Create Your First Product
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {products.map((product) => (
            <div key={product.id} className="card">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="font-semibold text-lg">{product.name}</h3>
                    <span
                      className={`text-xs px-2 py-1 rounded-full ${
                        product.active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {product.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  {product.description && (
                    <p className="text-gray-600 text-sm mb-2">{product.description}</p>
                  )}
                  <p className="text-xl font-bold text-primary-600">
                    {product.priceUsdt} USDT
                  </p>
                  <div className="flex gap-4 mt-2 text-sm text-gray-500">
                    <span>{product._count.paymentLinks} links</span>
                    <span>{product._count.invoices} invoices</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleCreateLink(product)}
                    className="p-2 hover:bg-gray-100 rounded-lg"
                    title="Create Payment Link"
                  >
                    <LinkIcon className="w-5 h-5 text-gray-600" />
                  </button>
                  <button
                    onClick={() => openEditModal(product)}
                    className="p-2 hover:bg-gray-100 rounded-lg"
                    title="Edit"
                  >
                    <Edit2 className="w-5 h-5 text-gray-600" />
                  </button>
                  <button
                    onClick={() => handleDelete(product)}
                    className="p-2 hover:bg-gray-100 rounded-lg"
                    title="Delete"
                  >
                    <Trash2 className="w-5 h-5 text-red-500" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">
                {editingProduct ? 'Edit Product' : 'Create Product'}
              </h2>
              <button onClick={() => setShowModal(false)} className="p-2 hover:bg-gray-100 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="bg-red-50 text-red-600 px-4 py-3 rounded-lg text-sm">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="input"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description <span className="text-gray-400">(optional)</span>
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="input"
                  rows={3}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Price (USDT)
                </label>
                <input
                  type="text"
                  value={formData.priceUsdt}
                  onChange={(e) => setFormData({ ...formData, priceUsdt: e.target.value })}
                  className="input"
                  placeholder="0.00"
                  pattern="^\d+(\.\d{1,6})?$"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Success URL <span className="text-gray-400">(optional)</span>
                </label>
                <input
                  type="url"
                  value={formData.successUrl}
                  onChange={(e) => setFormData({ ...formData, successUrl: e.target.value })}
                  className="input"
                  placeholder="https://example.com/success"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Redirect buyers here after successful payment
                </p>
              </div>

              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary flex-1">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary flex-1">
                  {saving ? 'Saving...' : editingProduct ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
