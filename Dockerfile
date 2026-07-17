# =============================================================================
#  Talk to AI — Multi-stage Dockerfile
#  Single production image containing both the built frontend & the FastAPI
#  backend. The frontend static files are served directly by FastAPI.
# =============================================================================

# ---------------------------------------------------------------------------
#  Stage 1 — Build the React frontend into a dist/ folder
# ---------------------------------------------------------------------------
# NOTE: node:24-*slim* (Debian/glibc) rather than *alpine* (musl). Vite 8 uses
# rolldown, whose native binding is a platform-specific optional dependency.
# Alpine/musl fails to resolve it from a lockfile generated on glibc.
FROM docker.io/library/node:24-slim AS frontend-builder

WORKDIR /build/frontend

# No --omit=dev: the build toolchain (vite, typescript, @tailwindcss/vite) is
# in devDependencies and is required to build.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# ---------------------------------------------------------------------------
#  Stage 2 — Install production Python dependencies with uv
# ---------------------------------------------------------------------------
FROM docker.io/library/python:3.14-slim AS python-deps

# Copy the uv binary from the official, slim image.
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/

WORKDIR /app

# uv configuration:
#  - UV_COMPILE_BYTECODE:    pre-compile .pyc at install time
#  - UV_LINK_MODE=copy:      avoid hardlinks so files copy across stages
#  - UV_PROJECT_ENVIRONMENT: pin the venv path so we can copy it to the runtime
#  - UV_PYTHON_DOWNLOADS=never: use the system Python from the base image
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/app/.venv \
    UV_PYTHON_DOWNLOADS=never

# Install dependencies from the lockfile (cached layer). The project is
# configured with [tool.uv] package = false, so uv only installs deps.
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev

# ---------------------------------------------------------------------------
#  Stage 3 — Production runtime (smallest image)
# ---------------------------------------------------------------------------
FROM docker.io/library/python:3.14-slim AS runtime

# System dependencies required by asyncpg at runtime.
RUN apt-get update && \
    apt-get install -y --no-install-recommends libpq5 && \
    rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

# Copy the venv (with all dependencies) from the deps stage.
COPY --from=python-deps /app/.venv /app/.venv

# Copy the backend application code.
COPY backend/ ./

# Copy the pre-built frontend dist/ from the frontend builder stage.
COPY --from=frontend-builder /build/frontend/dist/ ./dist/

# ── Runtime ────────────────────────────────────────────────────────────────
EXPOSE 8000
CMD ["fastapi", "run", "--port", "8000", "--host", "0.0.0.0"]
