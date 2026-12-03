# Web image (Next.js standalone). Build from the repo root:  docker build -f apps/web/Dockerfile .
# Requires next.config: output: "standalone", outputFileTracingRoot: <repo root>, transpilePackages: ["@gw/*"].
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc tsconfig.base.json ./
COPY apps/web/package.json apps/web/
# Workspace packages are TS source (transpilePackages), so copy them whole before install.
COPY packages ./packages
RUN pnpm install --frozen-lockfile --filter "@gw/web..."
COPY apps/web ./apps/web
RUN pnpm --filter @gw/web build

FROM node:22-slim AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 STORAGE_DIR=/data/storage
WORKDIR /app
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
# repoRoot() looks for pnpm-workspace.yaml; the PDS renderer reads the logo from packages/services/assets.
COPY --from=build /app/pnpm-workspace.yaml ./
COPY --from=build /app/packages/services/assets ./packages/services/assets
RUN useradd -r -u 10001 gw && mkdir -p /data/storage && chown -R gw /data/storage
USER gw
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
