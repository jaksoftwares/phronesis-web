# syntax=docker/dockerfile:1
# Phronesis web image: Next.js standalone server on Node 24 LTS (Alpine), running as the non-root `node` user.
# Runtime configuration (API_ORIGIN) comes from the environment, so one image serves staging and production.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# Husky's prepare script is a developer convenience; skip it in the image.
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Image-optimisation cache. With a read-only root filesystem, mount a tmpfs here (see docker-compose files).
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
EXPOSE 3000
CMD ["node", "server.js"]
