FROM node:alpine AS build

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

COPY . .
RUN npx prisma generate
RUN npm run build

FROM build AS prod-deps
RUN npm prune --omit=dev

FROM build AS migrate
CMD ["npx", "prisma", "migrate", "deploy"]

FROM node:alpine AS prod
WORKDIR /app
ENV NODE_ENV=production

COPY --from=prod-deps /app/package*.json ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

CMD ["npm", "run", "start:prod"]