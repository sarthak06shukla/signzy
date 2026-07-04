FROM node:22-slim

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV API_KEYS=demo-key

COPY package.json ./
COPY src ./src
COPY config ./config
COPY docs ./docs

EXPOSE 3000

CMD ["node", "src/server.js"]
