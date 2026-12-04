FROM node:22-slim

WORKDIR /app

COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

COPY tsconfig.json ./
COPY src ./src
RUN yarn build && yarn install --frozen-lockfile --production && yarn cache clean

ENV NODE_ENV=production
# config.json is mounted at run time, never built into the image.
CMD ["node", "dist/index.js"]
