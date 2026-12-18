# Bản triển khai một cổng (Render): API + giao diện chung một địa chỉ.
# Lần khởi động đầu tự nạp schema.sql + seed.sql nếu CSDL trống (backend/scripts/init-db.mjs).
FROM node:22-alpine AS fe
WORKDIR /fe
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-alpine AS be
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci
COPY backend/tsconfig.json backend/nest-cli.json ./
COPY backend/src ./src
RUN npx nest build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 PUBLIC_DIR=/app/public TRUST_PROXY=true COOKIE_SECURE=true FILE_DIR=/app/storage
COPY --from=be /app/node_modules ./node_modules
COPY --from=be /app/dist ./dist
COPY backend/package.json ./
COPY backend/assets ./assets
COPY backend/scripts/init-db.mjs ./scripts/init-db.mjs
COPY database/schema.sql database/seed.sql ./sql/
COPY --from=fe /fe/dist ./public
RUN mkdir -p /app/storage && chown node /app/storage
USER node
EXPOSE 3000
CMD ["sh", "-c", "node scripts/init-db.mjs ./sql && node dist/main.js"]
