# Build the Vue app, then serve it with nginx (which also proxies /api to the backend).
FROM node:26-slim AS build
WORKDIR /app

RUN npm install -g --ignore-scripts pnpm@12.30.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . .
ARG VITE_SHOP_CODE=SHOP123
ENV VITE_SHOP_CODE=$VITE_SHOP_CODE
RUN pnpm build-only

FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
