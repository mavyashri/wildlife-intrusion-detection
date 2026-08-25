FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY src ./src
COPY db ./db
COPY scripts ./scripts
USER node
EXPOSE 8080
CMD ["sh", "-c", "node scripts/migrate.js && node src/server.js"]

