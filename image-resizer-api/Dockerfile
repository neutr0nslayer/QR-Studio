# ==============================================================================
# Stage 1: Build Rust + Axum Image Resizer Binary
# ==============================================================================
FROM rust:1.83-slim AS builder

WORKDIR /app
COPY Cargo.toml ./
COPY src ./src

RUN cargo build --release

# ==============================================================================
# Stage 2: Minimal Non-Root Runtime Image
# ==============================================================================
FROM debian:bookworm-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -r resizer \
    && useradd -r -g resizer -d /app -s /sbin/nologin resizer \
    && mkdir -p /tmp/image-resizer \
    && chown -R resizer:resizer /tmp/image-resizer

WORKDIR /app
COPY --from=builder /app/target/release/rust-image-resizer /usr/local/bin/rust-image-resizer

USER resizer

ENV HOST=0.0.0.0
ENV PORT=3000
ENV TEMP_DIR=/tmp/image-resizer

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -fsS http://localhost:3000/health || exit 1

CMD ["rust-image-resizer"]
