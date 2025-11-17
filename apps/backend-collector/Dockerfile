# Backend Collector Dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY apps/backend-collector/package*.json ./apps/backend-collector/
COPY packages/shared/package*.json ./packages/shared/

# Install dependencies
RUN npm ci

# Copy source code
COPY apps/backend-collector ./apps/backend-collector
COPY packages/shared ./packages/shared

# Generate Prisma client
WORKDIR /app/apps/backend-collector
RUN npx prisma generate

# Build TypeScript
RUN npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy built files
COPY --from=builder /app/apps/backend-collector/dist ./dist
COPY --from=builder /app/apps/backend-collector/node_modules ./node_modules
COPY --from=builder /app/apps/backend-collector/prisma ./prisma
COPY --from=builder /app/apps/backend-collector/package*.json ./

# Create spool directory
RUN mkdir -p /app/spool

EXPOSE 3000

CMD ["node", "dist/server.js"]
