# Canal web: build estático con Vite servido por Nginx, que además hace de
# proxy inverso hacia el API Gateway.
FROM node:22-alpine AS build
WORKDIR /app
COPY . .
RUN npm ci --workspace @erp/web && npm run build -w @erp/web

FROM nginx:1.27-alpine
COPY infra/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
