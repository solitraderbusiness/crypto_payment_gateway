# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies for native modules
RUN apk add --no-cache python3 make g++

# Copy package files
COPY package.json package-lock.json* ./
COPY packages/prisma/package.json ./packages/prisma/
COPY packages/shared/package.json ./packages/shared/
COPY apps/worker/package.json ./apps/worker/

# Install all dependencies
RUN npm install

# Copy source files
COPY packages/prisma ./packages/prisma
COPY packages/shared ./packages/shared
COPY apps/worker ./apps/worker

# Generate Prisma client
RUN npm run db:generate

# Build shared package
WORKDIR /app/packages/shared
RUN npm run build

# Build worker
WORKDIR /app/apps/worker
RUN npm run build

# Production stage
FROM node:20-alpine AS runner

WORKDIR /app

# Install production dependencies only
COPY package.json package-lock.json* ./
COPY packages/prisma/package.json ./packages/prisma/
COPY packages/shared/package.json ./packages/shared/
COPY apps/worker/package.json ./apps/worker/

RUN npm install --production

# Copy Prisma schema and generate client
COPY packages/prisma ./packages/prisma
RUN cd packages/prisma && npx prisma generate

# Copy built files
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/worker/dist ./apps/worker/dist

# Set environment
ENV NODE_ENV=production

WORKDIR /app/apps/worker

CMD ["node", "dist/index.js"]
