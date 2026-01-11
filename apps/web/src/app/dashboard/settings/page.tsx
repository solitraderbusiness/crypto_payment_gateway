'use client';

import { useEffect, useState } from 'react';
import {
  getMerchantProfile,
  updateMerchantProfile,
  updatePayoutAddress,
  getWebhookSecret,
  regenerateWebhookSecret,
} from '@/lib/api';
import { Copy, Check, RefreshCw, Eye, EyeOff, AlertTriangle } from 'lucide-react';

interface Profile {
  id: string;
  email: string;
  displayName: string;
  defaultPayoutAddress: string | null;
  webhookUrl: string | null;
}

export default function SettingsPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [webhookSecret, setWebhookSecret] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [formData, setFormData] = useState({
    displayName: '',
    webhookUrl: '',
  });

  const [payoutForm, setPayoutForm] = useState({
    payoutAddress: '',
    currentPassword: '',
  });
  const [showPayoutModal, setShowPayoutModal] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const [profileData, secretData] = await Promise.all([
          getMerchantProfile(),
          getWebhookSecret(),
        ]);
        setProfile(profileData.merchant);
        setWebhookSecret(secretData.webhookSecret);
        setFormData({
          displayName: profileData.merchant.displayName,
          webhookUrl: profileData.merchant.webhookUrl || '',
        });
      } catch (err) {
        console.error('Failed to load settings:', err);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);

    try {
      const { merchant } = await updateMerchantProfile({
        displayName: formData.displayName,
        webhookUrl: formData.webhookUrl || null,
      });
      setProfile(merchant);
      setSuccess('Profile updated successfully');
    } catch (err: any) {
      setError(err.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePayoutAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);

    try {
      const { merchant } = await updatePayoutAddress(
        payoutForm.payoutAddress,
        payoutForm.currentPassword
      );
      setProfile(merchant);
      setShowPayoutModal(false);
      setPayoutForm({ payoutAddress: '', currentPassword: '' });
      setSuccess('Payout address updated successfully');
    } catch (err: any) {
      setError(err.message || 'Failed to update payout address');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateSecret = async () => {
    if (!confirm('Are you sure? This will invalidate any existing webhook integrations.')) {
      return;
    }

    try {
      const { webhookSecret: newSecret } = await regenerateWebhookSecret();
      setWebhookSecret(newSecret);
      setSuccess('Webhook secret regenerated');
    } catch (err: any) {
      setError(err.message || 'Failed to regenerate secret');
    }
  };

  const copySecret = async () => {
    if (!webhookSecret) return;
    await navigator.clipboard.writeText(webhookSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-48 mb-8" />
        <div className="space-y-6">
          <div className="h-64 bg-gray-200 rounded-xl" />
          <div className="h-64 bg-gray-200 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-8">Settings</h1>

      {error && (
        <div className="bg-red-50 text-red-600 px-4 py-3 rounded-lg text-sm mb-6">
          {error}
        </div>
      )}

      {success && (
        <div className="bg-green-50 text-green-600 px-4 py-3 rounded-lg text-sm mb-6">
          {success}
        </div>
      )}

      <div className="space-y-6">
        {/* Profile Settings */}
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Profile</h2>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <input
                type="email"
                value={profile?.email || ''}
                disabled
                className="input bg-gray-50"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Business Name
              </label>
              <input
                type="text"
                value={formData.displayName}
                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                className="input"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Webhook URL <span className="text-gray-400">(optional)</span>
              </label>
              <input
                type="url"
                value={formData.webhookUrl}
                onChange={(e) => setFormData({ ...formData, webhookUrl: e.target.value })}
                className="input"
                placeholder="https://your-server.com/webhook"
              />
              <p className="text-xs text-gray-500 mt-1">
                We'll send POST requests here when invoice status changes
              </p>
            </div>

            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        {/* Payout Address */}
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Payout Address</h2>
          <div className="mb-4">
            <p className="text-sm text-gray-600 mb-2">
              Your default TRON address for receiving payments:
            </p>
            <div className="bg-gray-100 rounded-lg p-3 font-mono text-sm">
              {profile?.defaultPayoutAddress || 'Not set'}
            </div>
          </div>
          <div className="flex items-start gap-2 p-3 bg-yellow-50 rounded-lg mb-4">
            <AlertTriangle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-yellow-700">
              Changing your payout address requires password confirmation for security.
            </p>
          </div>
          <button
            onClick={() => setShowPayoutModal(true)}
            className="btn-secondary"
          >
            Update Payout Address
          </button>
        </div>

        {/* Webhook Secret */}
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Webhook Security</h2>
          <p className="text-sm text-gray-600 mb-4">
            Use this secret to verify webhook signatures. See documentation for details.
          </p>

          <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-3 mb-4">
            <code className="flex-1 text-sm font-mono">
              {showSecret ? webhookSecret : '••••••••••••••••••••••••••••••••'}
            </code>
            <button
              onClick={() => setShowSecret(!showSecret)}
              className="p-1 hover:bg-gray-200 rounded"
            >
              {showSecret ? (
                <EyeOff className="w-4 h-4 text-gray-600" />
              ) : (
                <Eye className="w-4 h-4 text-gray-600" />
              )}
            </button>
            <button onClick={copySecret} className="p-1 hover:bg-gray-200 rounded">
              {copied ? (
                <Check className="w-4 h-4 text-green-600" />
              ) : (
                <Copy className="w-4 h-4 text-gray-600" />
              )}
            </button>
          </div>

          <button
            onClick={handleRegenerateSecret}
            className="btn-secondary flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Regenerate Secret
          </button>
        </div>
      </div>

      {/* Payout Address Modal */}
      {showPayoutModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <h2 className="text-xl font-bold mb-6">Update Payout Address</h2>

            <form onSubmit={handleUpdatePayoutAddress} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  New TRON Address
                </label>
                <input
                  type="text"
                  value={payoutForm.payoutAddress}
                  onChange={(e) =>
                    setPayoutForm({ ...payoutForm, payoutAddress: e.target.value })
                  }
                  className="input font-mono"
                  placeholder="T..."
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  value={payoutForm.currentPassword}
                  onChange={(e) =>
                    setPayoutForm({ ...payoutForm, currentPassword: e.target.value })
                  }
                  className="input"
                  required
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowPayoutModal(false)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary flex-1">
                  {saving ? 'Updating...' : 'Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
