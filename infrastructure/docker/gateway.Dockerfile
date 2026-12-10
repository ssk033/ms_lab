FROM node:20-alpine AS build
WORKDIR /app
COPY api-gateway/package.json api-gateway/tsconfig.json ./
RUN npm install
COPY api-gateway/src ./src
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY api-gateway/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
EXPOSE 8080
CMD ["node", "dist/index.js"]
