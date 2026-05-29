# Multi-stage Rust build — used for gateway, auth, core-api, market-data, notification
# Build with: docker build --build-arg SERVICE=core-api -f infrastructure/docker/rust.Dockerfile .

ARG SERVICE=core-api

# ── Build stage ───────────────────────────────────────────────────────────────
FROM rust:1.79-slim-bookworm AS builder

ARG SERVICE
ENV SERVICE=${SERVICE}

RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /build

# Cache dependency layer: copy manifests only first
COPY Cargo.toml Cargo.lock ./
COPY services/${SERVICE}/Cargo.toml ./services/${SERVICE}/
RUN mkdir -p services/${SERVICE}/src && \
    echo 'fn main() {}' > services/${SERVICE}/src/main.rs && \
    cargo build --release -p wealthos-${SERVICE} 2>/dev/null || true && \
    rm -rf services/${SERVICE}/src

# Now copy real source and build
COPY services/${SERVICE}/src ./services/${SERVICE}/src
COPY migrations ./migrations
RUN touch services/${SERVICE}/src/main.rs && \
    cargo build --release -p wealthos-${SERVICE}

# ── Runtime stage ─────────────────────────────────────────────────────────────
FROM debian:bookworm-slim AS runtime

ARG SERVICE
ENV SERVICE=${SERVICE}

RUN apt-get update && apt-get install -y \
    ca-certificates \
    libssl3 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home --shell /bin/bash wealthos

WORKDIR /app
COPY --from=builder /build/target/release/wealthos-${SERVICE} ./service
RUN chown wealthos:wealthos ./service

USER wealthos

EXPOSE 8000 8001 8002 8004 8005
CMD ["./service"]
