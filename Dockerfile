FROM node:alpine

WORKDIR /app

COPY . .
RUN npm ci
RUN npm run build

CMD ["./scripts/start.sh"]
