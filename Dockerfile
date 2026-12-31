FROM oven/bun:1.4.5 AS web_deps
WORKDIR /app/web
COPY web/package.json web/bun.lock ./
RUN bun install --frozen-lockfile --production

FROM ghcr.io/astral-sh/uv:0.14.0-python3.12-trixie-slim
WORKDIR /app
COPY --from=web_deps /usr/local/bin/bun /usr/local/bin/bun
# Use the refresh script's pinned dependencies, without downloading data at build time.
COPY pipelines/sync.py ./pipelines/
RUN uv pip install --system --no-cache -r pipelines/sync.py
# Osmium links against the system Expat library.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libexpat1 \
    && rm -rf /var/lib/apt/lists/*
COPY pipelines/ ./pipelines/
RUN useradd --create-home --uid 10001 planner \
    && mkdir -p .temp/network \
    && chown planner .temp/network
COPY data/singapore/ ./data/singapore/
COPY --from=web_deps /app/web/node_modules ./web/node_modules
COPY web/ ./web/

USER planner
RUN python /app/pipelines/sync.py --help > /dev/null && bun --version
WORKDIR /app/web
ENV NODE_ENV=production APCN_HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["bun", "-e", "if (!(await fetch('http://127.0.0.1:' + process.env.PORT + '/api/session')).ok) process.exit(1)"]
CMD ["bun", "server.ts"]
