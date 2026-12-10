FROM node:20-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
ARG SERVICE_PATH
COPY ${SERVICE_PATH}/package.json ${SERVICE_PATH}/tsconfig.json ./
COPY ${SERVICE_PATH}/prisma ./prisma
RUN npm install
COPY ${SERVICE_PATH}/src ./src
RUN npx prisma generate && npm run build

FROM node:20-alpine
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
ARG SERVICE_PATH
COPY ${SERVICE_PATH}/package.json ./
COPY ${SERVICE_PATH}/prisma ./prisma
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY infrastructure/seed-data/catalog.json ./catalog.json
COPY infrastructure/docker/entrypoint.sh ./entrypoint.sh
RUN chmod +x ./entrypoint.sh
CMD ["./entrypoint.sh"]
