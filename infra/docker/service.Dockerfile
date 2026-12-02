# Imagen genérica para cualquier microservicio del monorepo.
# Uso: docker build -f infra/docker/service.Dockerfile --build-arg SERVICE=captacion -t erp/captacion .
FROM node:22-alpine
ARG SERVICE
ENV NODE_ENV=production
WORKDIR /app

# Se copia el monorepo completo (filtrado por .dockerignore) para que
# package-lock.json coincida con los workspaces declarados.
COPY . .
RUN npm ci --omit=dev --workspace @erp/${SERVICE} && npm cache clean --force

WORKDIR /app/services/${SERVICE}
USER node
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://localhost:${PORT:-3000}/health || exit 1
CMD ["node", "--import", "tsx", "src/main.ts"]
