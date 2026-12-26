FROM python:3.12-slim

WORKDIR /app
COPY pyproject.toml LICENSE README.md ./
COPY src/ ./src/
COPY tests/ ./tests/

ENV PYTHONPATH=/app/src
CMD ["python3", "-m", "unittest", "discover", "-s", "tests", "-v"]
