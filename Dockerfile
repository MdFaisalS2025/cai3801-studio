# Build course pages from the checkout so Git-based deployments work on a fresh clone.
FROM node:24-slim AS pages
WORKDIR /src
COPY build-*.js studio-*.js tutor-engine.js sync-tutor.js ollama-shim.js sw.js manifest.webmanifest icon.svg ./
COPY *.src.html companion.html login.html studio-blueprint.html ./
COPY graphs.js graphs.css reviewed-reading-content.js ./
COPY core ./core
RUN node build-site.js

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY platform/backend/package.json platform/backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY platform/backend/llm ./llm
COPY platform/backend/classroom ./classroom
COPY core ./core
COPY --from=pages /src/site ./site
ENV SITE_DIR=/app/site PORT=8080 COOKIE_SECURE=on
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 8080
CMD ["node", "classroom/server.js"]
