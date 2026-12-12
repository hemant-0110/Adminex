FROM node:22-alpine AS builder
WORKDIR /app

COPY backend/package*.json ./backend/
RUN npm --prefix backend ci

COPY backend/tsconfig.json ./backend/
COPY backend/src ./backend/src
RUN npm --prefix backend run build

FROM node:22-alpine AS runner
WORKDIR /app/backend

ENV NODE_ENV=production
ENV PORT=5000

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/backend/dist ./dist

USER node
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5000/api/v1/health/ready').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/server.js"]
