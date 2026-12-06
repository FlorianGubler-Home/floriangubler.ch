FROM node:22.23.5-slim AS build

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22.23.5-slim

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /usr/src/app/dist ./dist

CMD ["node", "dist/floriangubler.ch/server/server.mjs"]