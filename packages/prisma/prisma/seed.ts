import { PrismaClient } from '@prisma/client';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

// Simple password hash for seed data (in production, use argon2)
async function hashPassword(password: string): Promise<string> {
  // This is a placeholder - the actual app uses argon2
  return crypto.createHash('sha256').update(password + 'seed-salt').digest('hex');
}

async function main() {
  console.log('Seeding database...');

  // Create a test merchant
  const webhookSecret = crypto.randomBytes(32).toString('hex');

  const merchant = await prisma.merchant.upsert({
    where: { email: 'demo@example.com' },
    update: {},
    create: {
      email: 'demo@example.com',
      passwordHash: await hashPassword('demo123456'),
      displayName: 'Demo Merchant',
      defaultPayoutAddress: 'TKVSaJQDWeKFPgfV4TM4czeXfQZ5cPBywd', // Example TRON address
      webhookUrl: 'https://webhook.site/test', // Replace with your webhook.site URL for testing
      webhookSecret: webhookSecret,
      merchantIndex: 0,
    },
  });

  console.log(`Created merchant: ${merchant.email}`);
  console.log(`Webhook secret: ${webhookSecret}`);

  // Create a test product
  const product = await prisma.product.upsert({
    where: { id: 'demo-product-id' },
    update: {},
    create: {
      id: 'demo-product-id',
      merchantId: merchant.id,
      name: 'Premium Subscription',
      description: 'Monthly premium subscription with all features',
      priceUsdt: 9.99,
      active: true,
      successUrl: 'https://example.com/success',
    },
  });

  console.log(`Created product: ${product.name}`);

  // Create a payment link
  const paymentLink = await prisma.paymentLink.upsert({
    where: { slug: 'demo-payment' },
    update: {},
    create: {
      slug: 'demo-payment',
      productId: product.id,
      active: true,
    },
  });

  console.log(`Created payment link: /pay/${paymentLink.slug}`);

  // Create another product for testing
  const product2 = await prisma.product.upsert({
    where: { id: 'demo-product-2' },
    update: {},
    create: {
      id: 'demo-product-2',
      merchantId: merchant.id,
      name: 'One-time Purchase',
      description: 'Digital download - instant delivery',
      priceUsdt: 25.00,
      active: true,
    },
  });

  console.log(`Created product: ${product2.name}`);

  console.log('\n=== Seed completed ===');
  console.log(`Demo login: demo@example.com / demo123456`);
  console.log(`Payment link: /pay/demo-payment`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
