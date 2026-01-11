# Crypto Payment Gateway

A **non-custodial, watch-only** USDT payment gateway for the TRON network (TRC20). Merchants can create products, generate payment links, and receive payments directly to their wallets without the platform ever holding funds.

## Features

- **Non-Custodial**: Funds go directly to merchants' wallets. The platform never holds or sweeps funds.
- **Watch-Only Security**: Only extended public keys (xpub) are stored. Private keys never touch the server.
- **HD Wallet Derivation**: Unique deposit address per invoice using BIP44/BIP32 derivation.
- **Real-Time Detection**: Monitors TRON blockchain for incoming USDT TRC20 transfers.
- **Webhook Notifications**: Signed webhooks with HMAC-SHA256 for payment events.
- **Merchant Dashboard**: Full-featured dashboard for products, payment links, and invoices.
- **Docker Ready**: Single VPS deployment with Docker Compose.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                      │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────┐  │
│  │   Next.js    │    │   Fastify    │    │    Worker Process    │  │
│  │   Frontend   │───▶│     API      │◀───│  (Watcher + Webhooks)│  │
│  │  (Checkout   │    │  (Auth,CRUD) │    │                      │  │
│  │  Dashboard)  │    └──────┬───────┘    └──────────┬───────────┘  │
│  └──────────────┘           │                       │              │
│                             │                       │              │
│                    ┌────────▼───────────────────────▼────────┐     │
│                    │              PostgreSQL                  │     │
│                    │  (merchants, products, invoices, etc.)   │     │
│                    └─────────────────────────────────────────┘     │
│                                                                      │
│  SECURITY: Only xpub stored. HD derivation: m/44'/195'/0'/0        │
│            then xpub/{merchantIndex}/{invoiceIndex}                 │
└─────────────────────────────────────────────────────────────────────┘
```

## Quick Start

### 1. Generate Extended Public Key (OFFLINE)

**⚠️ SECURITY: Run this on an air-gapped computer!**

```bash
# Install dependencies locally
npm install bip39 bip32 tiny-secp256k1 ethers bs58check

# Generate seed and xpub
node scripts/offline-generate-xpub.js
```

This generates:
- A 24-word seed phrase (write down, store securely, NEVER digitize)
- An extended public key (xpub) to use in `.env`

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
# Required - from offline script
MASTER_XPUB="xpub..."

# Required - generate with: openssl rand -hex 32
JWT_SECRET="your-random-secret-here"

# Optional - for higher rate limits
TRONGRID_API_KEY="your-trongrid-api-key"

# For production
API_URL="https://api.yourdomain.com"
WEB_URL="https://yourdomain.com"
```

### 3. Deploy with Docker

```bash
# Start all services
docker-compose up -d

# Run database migrations (first time only)
docker-compose --profile migrate up migrate

# View logs
docker-compose logs -f
```

### 4. Access

- **Web Dashboard**: http://localhost:3000
- **API**: http://localhost:3001

## API Endpoints

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register` | Create merchant account |
| POST | `/auth/login` | Login |
| POST | `/auth/logout` | Logout |
| GET | `/auth/me` | Get current user |

### Products
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/products` | List products |
| POST | `/products` | Create product |
| GET | `/products/:id` | Get product |
| PUT | `/products/:id` | Update product |
| DELETE | `/products/:id` | Delete/deactivate product |

### Payment Links
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/payment-links` | List payment links |
| POST | `/payment-links` | Create payment link |
| PUT | `/payment-links/:id` | Activate/deactivate |

### Invoices
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/invoices` | Create invoice |
| GET | `/invoices/:id` | Get invoice status (public) |

### Merchant
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/merchant/profile` | Get profile |
| PUT | `/merchant/profile` | Update profile |
| PUT | `/merchant/payout-address` | Update payout (requires password) |
| GET | `/merchant/webhook-secret` | Get webhook secret |
| POST | `/merchant/webhook-secret/regenerate` | Regenerate secret |
| GET | `/merchant/invoices` | List all invoices |
| GET | `/merchant/stats` | Get statistics |

### Public
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/pay/:slug` | Get payment link details |

## Invoice Flow

1. **Buyer** visits payment link (`/pay/abc123`)
2. **Frontend** shows product info and "Pay" button
3. **API** creates invoice with unique deposit address
4. **Frontend** shows QR code, address, amount, countdown timer
5. **Worker** monitors blockchain for payments to that address
6. **Worker** detects payment → updates invoice status
7. **Frontend** polls and shows "Payment Received!"
8. **Worker** sends webhook to merchant (if configured)
9. **Buyer** is redirected to success URL (if configured)

## Webhook Integration

### Event Types

- `invoice.paid` - Invoice fully paid
- `invoice.partial` - Partial payment received
- `invoice.expired` - Invoice expired

### Webhook Headers

```
X-Signature: <hmac-sha256-hex>
X-Timestamp: <unix-timestamp>
X-Event-Id: <uuid>
Content-Type: application/json
```

### Payload Format

```json
{
  "event_id": "uuid",
  "event_type": "invoice.paid",
  "created_at": "2024-01-15T10:30:00.000Z",
  "data": {
    "invoice": {
      "id": "uuid",
      "merchant_id": "uuid",
      "amount_usdt": "25.000000",
      "deposit_address": "T...",
      "status": "PAID",
      "paid_amount": "25.000000",
      "paid_at": "2024-01-15T10:29:45.000Z"
    },
    "payment": {
      "id": "uuid",
      "txid": "abc123...",
      "from_address": "T...",
      "amount_usdt": "25.000000"
    }
  }
}
```

### Verifying Signatures

```javascript
const crypto = require('crypto');

function verifySignature(payload, signature, timestamp, secret) {
  const message = `${timestamp}.${JSON.stringify(payload)}`;
  const expected = crypto
    .createHmac('sha256', Buffer.from(secret, 'hex'))
    .update(message)
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(expected, 'hex')
  );
}
```

## Security Considerations

### What This Platform Does

✅ Stores only extended public keys (xpub)
✅ Derives unique addresses per invoice
✅ Monitors blockchain for incoming payments
✅ Signs webhooks with HMAC-SHA256
✅ Hashes passwords with Argon2id
✅ Uses HTTP-only cookies for sessions
✅ Rate limits public endpoints
✅ Requires password re-entry for payout address changes
✅ Logs all sensitive operations for audit

### What This Platform Does NOT Do

❌ Store or process private keys
❌ Hold merchant or buyer funds
❌ Sweep funds from deposit addresses
❌ Have access to merchant wallets

### Threat Model

| Threat | Mitigation |
|--------|------------|
| Attacker steals xpub | Cannot spend funds (xpub is public key only) |
| Attacker changes payout address | Requires password re-entry + audit log |
| Webhook endpoint compromised | Merchant verifies HMAC signature |
| TronGrid API lies | Raw transaction data stored for audit |
| Database breach | Passwords hashed with Argon2id, no private keys |

## Development

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+ (optional, for future scaling)

### Local Setup

```bash
# Install dependencies
npm install

# Generate Prisma client
npm run db:generate

# Start PostgreSQL and Redis (or use Docker)
docker-compose up postgres redis -d

# Run migrations
npm run db:migrate

# Seed database
npm run db:seed

# Start development servers
npm run dev
```

### Testing

```bash
# Run tests
npm test

# Enable sandbox mode (mocks TRON API)
SANDBOX_MODE=true npm run dev
```

### Sandbox Mode

Set `SANDBOX_MODE=true` to use mock blockchain data for testing.

## Production Checklist

- [ ] Generate strong JWT_SECRET (`openssl rand -hex 32`)
- [ ] Generate xpub offline and store seed phrase securely
- [ ] Get TronGrid API key for higher rate limits
- [ ] Configure proper API_URL and WEB_URL
- [ ] Set up HTTPS (nginx/Caddy reverse proxy)
- [ ] Configure backups for PostgreSQL
- [ ] Set up monitoring and alerting
- [ ] Review and test webhook integration

## Technology Stack

- **Backend**: Node.js, TypeScript, Fastify
- **Database**: PostgreSQL, Prisma ORM
- **Frontend**: Next.js 14, React, Tailwind CSS
- **Blockchain**: TronGrid API, BIP32/BIP39
- **Auth**: JWT, Argon2id
- **Deployment**: Docker, Docker Compose

## License

MIT

## Support

For issues and feature requests, please open a GitHub issue.
