# Build the Vue app, then serve it with nginx (which also proxies /api to the backend).
FROM node:26-slim AS build
WORKDIR /app

RUN npm install -g --ignore-scripts pnpm@12.30.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

# Only the build inputs; nothing else from the context.
COPY index.html env.d.ts vite.config.ts postcss.config.js tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY public ./public
COPY src ./src
ARG VITE_SHOP_CODE=SHOP123
ENV VITE_SHOP_CODE=$VITE_SHOP_CODE
RUN pnpm build-only

# Unprivileged nginx: runs as a non-root user and listens on 8080.
FROM nginxinc/nginx-unprivileged:1.31-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
