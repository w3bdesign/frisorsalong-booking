# NestJS API. Keeps dev dependencies so the image can run TypeORM migrations
# (ts-node) and seeds against the database it is pointed at.
FROM node:26-slim
WORKDIR /app

RUN npm install -g --ignore-scripts pnpm@12.30.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

ENV NODE_ENV=production \
    PORT=3000
EXPOSE 3000

# Apply pending migrations, then start the API.
CMD ["sh", "-c", "pnpm migration:run && node dist/main.js"]
