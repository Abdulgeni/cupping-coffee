# The whole app in one container: the website in front, and the API behind it.
FROM node:26.15.0-trixie-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818 AS build
WORKDIR /app
ENV CI=true NEXT_TELEMETRY_DISABLED=1 STANDALONE=1
RUN npm install --global pnpm@12.15.0
# The packages are downloaded again only when the lockfile changes.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
RUN pnpm install --frozen-lockfile --offline && pnpm build
RUN pnpm --filter @addis/api deploy --prod --legacy /out/api \
  && find /out/api apps/web/.next/standalone -name '*.map' -delete

FROM node:26.15.0-trixie-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=10000
COPY --from=build --chown=node:node /app/apps/web/.next/standalone web
COPY --from=build --chown=node:node /app/apps/web/.next/static web/apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public web/apps/web/public
COPY --from=build /out/api/package.json api/package.json
COPY --from=build /out/api/node_modules api/node_modules
COPY --from=build /out/api/dist api/dist
COPY --from=build /out/api/assets api/assets
COPY --from=build /out/api/drizzle api/drizzle
COPY scripts/serve.mjs serve.mjs
USER node
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=10s --start-period=90s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health/live`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "serve.mjs"]
