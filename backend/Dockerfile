FROM mcr.microsoft.com/playwright/python:v1.66.0-noble

WORKDIR /app

COPY pyproject.toml uv.lock README.md alembic.ini ./
COPY backend ./backend

RUN pip install --no-cache-dir uv \
    && uv sync --frozen --no-dev \
    && chown -R pwuser:pwuser /app

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONPATH="/app/backend" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

USER pwuser

EXPOSE 8000 8001

CMD ["uvicorn", "warden.main:app", "--app-dir", "backend", "--host", "0.0.0.0", "--port", "8000"]
