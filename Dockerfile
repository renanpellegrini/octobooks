# Etapa 1: compila a interface
FROM node:22-alpine AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npx vite build --outDir /out

# Etapa 2: PocketBase servindo API + interface
FROM alpine:3.20
ARG PB_VERSION=0.40.0
ARG TARGETARCH=amd64
RUN apk add --no-cache ca-certificates unzip wget tzdata \
 && wget -q https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip -O /tmp/pb.zip \
 && unzip /tmp/pb.zip pocketbase -d /pb && rm /tmp/pb.zip
WORKDIR /pb
COPY server/pb_migrations ./pb_migrations
COPY server/pb_hooks ./pb_hooks
COPY --from=web /out ./pb_public
ENV TZ=America/Sao_Paulo
EXPOSE 8090
VOLUME /pb/pb_data
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb/pb_data"]
