FROM node:22-slim AS base
WORKDIR /app

# Install dependencies (using --legacy-peer-deps for Vite 8 / esbuild peer alignment)
COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps

# Copy application source and assets
COPY . .

# Build Vite frontend into /app/dist
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npx", "tsx", "server.ts"]
