# Worker image (also used by the one-shot `migrate` service in docker-compose).
# Build from the repo root:  docker build -f apps/worker/Dockerfile .
FROM node:22-slim
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc tsconfig.base.json ./
COPY packages ./packages
COPY apps/worker ./apps/worker
# Dev deps are needed at runtime (tsx runs TS source; drizzle migrator), so install before NODE_ENV=production.
RUN pnpm install --frozen-lockfile --filter "@gw/worker..." --filter "@gw/db..." --filter "@gw/services..." --filter groundwork
ENV NODE_ENV=production STORAGE_DIR=/data/storage
RUN useradd -r -u 10001 gw && mkdir -p /data/storage && chown -R gw /data/storage
USER gw
CMD ["pnpm", "--filter", "@gw/worker", "start"]
