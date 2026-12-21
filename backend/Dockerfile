# NestJS API. Keeps dev dependencies so the image can run TypeORM migrations
# (ts-node) and seeds against the database it is pointed at.
FROM node:26-slim
WORKDIR /app

RUN npm install -g --ignore-scripts pnpm@12.30.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

# Only what the build and the migration/seed commands need; nothing else from the context.
COPY nest-cli.json tsconfig.json tsconfig.build.json typeorm.config.ts ./
COPY src ./src
RUN pnpm build

ENV NODE_ENV=production \
    PORT=3000
EXPOSE 3000

# Run as the image's unprivileged user.
USER node

# Apply pending migrations, then start the API. `exec` replaces the shell, so
# node receives SIGTERM on `docker compose down`/restarts and shuts down cleanly.
CMD ["sh", "-c", "pnpm migration:run && exec node dist/main.js"]
