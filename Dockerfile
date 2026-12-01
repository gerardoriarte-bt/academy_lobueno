# syntax=docker/dockerfile:1
# Academy LoBueno · imagen de producción (D16). Multi-stage, Next `output: "standalone"`.
#
#   docker build -t academia:prod .                                    # PRODUCCIÓN (sin login de pruebas)
#   docker build --build-arg AUTH_TEST_PROVIDER=1 -t academia:demo .   # DEMO (con login de pruebas)
#
# La imagen de producción NUNCA lleva el login de pruebas: el build falla si `route.prueba.ts` entra.
FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /app

# 1) Dependencias (capa cacheable: solo cambia con el lockfile).
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile

# 2) Build. `AUTH_TEST_PROVIDER` solo existe aquí si se pasa como --build-arg (imagen de DEMO).
FROM base AS build
ARG AUTH_TEST_PROVIDER=""
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build
# Barrera (a) del login de pruebas: en una imagen que no sea demo, la ruta NO puede estar compilada.
RUN set -eu; \
    en_build=$(grep -c 'test-login' .next/server/app-paths-manifest.json || true); \
    if [ "${AUTH_TEST_PROVIDER}" = "1" ]; then \
      echo "Imagen DEMO: rutas test-login en el build: ${en_build}"; \
      [ "${en_build}" -ge 1 ] || { echo "ERROR: la imagen demo debería traer /api/test-login"; exit 1; }; \
    else \
      [ "${en_build}" -eq 0 ] || { echo "ERROR: /api/test-login aparece en una imagen que no es demo"; exit 1; }; \
      if grep -rlq 'test-login' .next/standalone/.next/server/app 2>/dev/null; then echo "ERROR: rastro de test-login en el standalone"; exit 1; fi; \
      echo "Imagen de producción: sin login de pruebas (OK)"; \
    fi

# 3) Runtime mínimo, sin root.
FROM node:22-alpine AS runner
ARG AUTH_TEST_PROVIDER=""
LABEL org.opencontainers.image.title="academia-lobueno" \
      academia.login-de-pruebas="${AUTH_TEST_PROVIDER:-0}"
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs
# El servidor mínimo trae solo los node_modules que la app usa.
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public
# El contenido (MDX, glosario, rutas) se lee en runtime desde process.cwd().
COPY --from=build --chown=nextjs:nodejs /app/content ./content
# Migraciones y scripts de operación (sin drizzle-kit): `node scripts/migrar.ts`, `node scripts/seed-demo.ts`.
COPY --from=build --chown=nextjs:nodejs /app/db/migrations ./db/migrations
COPY --from=build --chown=nextjs:nodejs /app/db/conexion.ts /app/db/demo-datos.ts ./db/
COPY --from=build --chown=nextjs:nodejs /app/scripts/migrar.ts /app/scripts/seed-demo.ts ./scripts/
# Demo mínima (infra/aws/minimo): el seed normal del superadmin real (`node scripts/seed.ts`, con
# SUPERADMIN_EMAIL) y la creación del bucket de MinIO (`node scripts/storage-init.ts`). Solo archivos
# que ya existen; el seed y el almacenamiento usan los mismos módulos que la app.
COPY --from=build --chown=nextjs:nodejs /app/db/index.ts /app/db/schema.ts ./db/
COPY --from=build --chown=nextjs:nodejs /app/lib/ayuda/motivos.ts ./lib/ayuda/
COPY --from=build --chown=nextjs:nodejs /app/lib/auth/seed.ts /app/lib/auth/email.ts ./lib/auth/
COPY --from=build --chown=nextjs:nodejs /app/lib/storage/index.ts ./lib/storage/
COPY --from=build --chown=nextjs:nodejs /app/scripts/seed.ts /app/scripts/storage-init.ts ./scripts/
# El trazado deja drizzle-orm incompleto (sin el migrador) y sin enlace de primer nivel: los scripts de
# operación lo necesitan entero. Se copia el paquete real (no el symlink de pnpm).
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/drizzle-orm/ ./node_modules/drizzle-orm/
RUN node -e "require.resolve('drizzle-orm/postgres-js/migrator'); require.resolve('postgres')"
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/salud || exit 1
CMD ["node", "server.js"]
