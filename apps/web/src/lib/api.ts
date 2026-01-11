/**
 * API Client for Payment Gateway
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_URL}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ApiError(response.status, data.message || 'An error occurred');
  }

  return data;
}

// Auth
export async function login(email: string, password: string) {
  return fetchApi<{ token: string; merchant: any }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function register(data: {
  email: string;
  password: string;
  displayName: string;
  defaultPayoutAddress?: string;
}) {
  return fetchApi<{ token: string; merchant: any }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function logout() {
  return fetchApi('/auth/logout', { method: 'POST' });
}

export async function getMe() {
  return fetchApi<{ merchant: any }>('/auth/me');
}

// Products
export async function getProducts(params?: { active?: boolean; page?: number }) {
  const searchParams = new URLSearchParams();
  if (params?.active !== undefined) searchParams.set('active', String(params.active));
  if (params?.page) searchParams.set('page', String(params.page));

  return fetchApi<{ products: any[]; pagination: any }>(
    `/products?${searchParams}`
  );
}

export async function createProduct(data: {
  name: string;
  description?: string;
  priceUsdt: string;
  successUrl?: string;
}) {
  return fetchApi<{ product: any }>('/products', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateProduct(id: string, data: Partial<{
  name: string;
  description: string;
  priceUsdt: string;
  active: boolean;
  successUrl: string | null;
}>) {
  return fetchApi<{ product: any }>(`/products/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteProduct(id: string) {
  return fetchApi(`/products/${id}`, { method: 'DELETE' });
}

// Payment Links
export async function getPaymentLinks(params?: { active?: boolean; page?: number }) {
  const searchParams = new URLSearchParams();
  if (params?.active !== undefined) searchParams.set('active', String(params.active));
  if (params?.page) searchParams.set('page', String(params.page));

  return fetchApi<{ paymentLinks: any[]; pagination: any }>(
    `/payment-links?${searchParams}`
  );
}

export async function createPaymentLink(productId: string, slug?: string) {
  return fetchApi<{ paymentLink: any }>('/payment-links', {
    method: 'POST',
    body: JSON.stringify({ productId, slug }),
  });
}

export async function updatePaymentLink(id: string, active: boolean) {
  return fetchApi<{ paymentLink: any }>(`/payment-links/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ active }),
  });
}

// Invoices
export async function getMerchantInvoices(params?: { status?: string; page?: number }) {
  const searchParams = new URLSearchParams();
  if (params?.status) searchParams.set('status', params.status);
  if (params?.page) searchParams.set('page', String(params.page));

  return fetchApi<{ invoices: any[]; pagination: any }>(
    `/merchant/invoices?${searchParams}`
  );
}

export async function getInvoice(id: string) {
  return fetchApi<{ invoice: any; product: any; successUrl: string | null }>(
    `/invoices/${id}`
  );
}

export async function createInvoice(paymentLinkSlug: string) {
  return fetchApi<{ invoice: any }>('/invoices', {
    method: 'POST',
    body: JSON.stringify({ paymentLinkSlug }),
  });
}

// Public - Payment Link Details
export async function getPaymentLinkBySlug(slug: string) {
  return fetchApi<{ paymentLink: any }>(`/pay/${slug}`);
}

// Merchant Profile
export async function getMerchantProfile() {
  return fetchApi<{ merchant: any }>('/merchant/profile');
}

export async function updateMerchantProfile(data: {
  displayName?: string;
  webhookUrl?: string | null;
}) {
  return fetchApi<{ merchant: any }>('/merchant/profile', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function updatePayoutAddress(payoutAddress: string, currentPassword: string) {
  return fetchApi<{ merchant: any }>('/merchant/payout-address', {
    method: 'PUT',
    body: JSON.stringify({ payoutAddress, currentPassword }),
  });
}

export async function getWebhookSecret() {
  return fetchApi<{ webhookSecret: string }>('/merchant/webhook-secret');
}

export async function regenerateWebhookSecret() {
  return fetchApi<{ webhookSecret: string }>('/merchant/webhook-secret/regenerate', {
    method: 'POST',
  });
}

// Stats
export async function getMerchantStats() {
  return fetchApi<{ stats: any; recentPayments: any[] }>('/merchant/stats');
}
