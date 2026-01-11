import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8">
      <div className="max-w-2xl text-center">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          Crypto Payment Gateway
        </h1>
        <p className="text-xl text-gray-600 mb-8">
          Accept USDT payments on TRON network. Non-custodial, secure, and instant.
        </p>

        <div className="flex gap-4 justify-center">
          <Link
            href="/dashboard"
            className="btn-primary text-lg px-8 py-3"
          >
            Merchant Dashboard
          </Link>
          <Link
            href="/login"
            className="btn-secondary text-lg px-8 py-3"
          >
            Login
          </Link>
        </div>

        <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-8 text-left">
          <div className="card">
            <div className="text-3xl mb-4">🔒</div>
            <h3 className="font-semibold text-lg mb-2">Non-Custodial</h3>
            <p className="text-gray-600">
              Funds go directly to your wallet. We never hold your money.
            </p>
          </div>

          <div className="card">
            <div className="text-3xl mb-4">⚡</div>
            <h3 className="font-semibold text-lg mb-2">Instant Detection</h3>
            <p className="text-gray-600">
              Payments are detected in seconds on the TRON network.
            </p>
          </div>

          <div className="card">
            <div className="text-3xl mb-4">🔗</div>
            <h3 className="font-semibold text-lg mb-2">Easy Integration</h3>
            <p className="text-gray-600">
              Create payment links or integrate with webhooks.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
