# ==============================================================================
# Stage 1: Build Rust Core Engine -> WebAssembly (wasm-bindgen / wasm-pack)
# ==============================================================================
FROM rust:1.83-slim AS rust-wasm-builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    pkg-config \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN rustup target add wasm32-unknown-unknown \
    && curl https://rustwasm.github.io/wasm-pack/installer/init.sh -sSf | sh

WORKDIR /app/rust-engine
COPY rust-engine/Cargo.toml ./
COPY rust-engine/src ./src

RUN wasm-pack build --target web --release --out-dir pkg

# ==============================================================================
# Stage 2: Build React + TypeScript + Tailwind Frontend (Vite + PWA)
# ==============================================================================
FROM node:22-alpine AS frontend-builder

WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm install

COPY frontend/ ./
# Copy compiled Rust WASM package into frontend so Vite bundles it
COPY --from=rust-wasm-builder /app/rust-engine/pkg ./src/wasm-pkg

RUN npm run build

# ==============================================================================
# Stage 3: Lightweight Privacy-First Static Server (Nginx)
# ==============================================================================
FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend-builder /app/frontend/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:80/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
