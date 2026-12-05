# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npx -y npm@11 ci
COPY . .
# Chiave PrimeUI opzionale, passata a build-time (vedi src/app/core/primeui-license.ts)
ARG PRIMEUI_LICENSE=""
RUN PRIMEUI_LICENSE="$PRIMEUI_LICENSE" npm run build -- --configuration production

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/rd-fe/browser /usr/share/nginx/html
EXPOSE 8080
