FROM rust:latest AS builder
WORKDIR /workspace

RUN apt-get update && apt-get install -y \
    pkg-config libssl-dev cmake clang libsasl2-dev \
    && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml ./
COPY services/gateway/Cargo.toml services/gateway/Cargo.toml
COPY services/auth/Cargo.toml services/auth/Cargo.toml
COPY services/core-api/Cargo.toml services/core-api/Cargo.toml
COPY services/market-data/Cargo.toml services/market-data/Cargo.toml
COPY services/notification/Cargo.toml services/notification/Cargo.toml

RUN mkdir -p services/gateway/src services/auth/src services/core-api/src \
    services/market-data/src services/notification/src && \
    echo "fn main(){}" | tee services/gateway/src/main.rs \
    services/auth/src/main.rs services/core-api/src/main.rs \
    services/market-data/src/main.rs services/notification/src/main.rs

RUN cargo build --release -p wealthos-notification --features wealthos-notification/kafka && \
    rm -rf services/*/src

COPY services/gateway/src services/gateway/src
COPY services/auth/src services/auth/src
COPY services/core-api/src services/core-api/src
COPY services/market-data/src services/market-data/src
COPY services/notification/src services/notification/src

RUN touch services/notification/src/main.rs && \
    cargo build --release -p wealthos-notification --features wealthos-notification/kafka

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y ca-certificates libsasl2-2 && rm -rf /var/lib/apt/lists/*
COPY --from=builder /workspace/target/release/wealthos-notification /usr/local/bin/
EXPOSE 8005
CMD ["wealthos-notification"]
