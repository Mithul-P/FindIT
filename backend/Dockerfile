FROM python:3.11-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1

# Install the CPU build of torch first (much smaller than the default CUDA wheels).
# For GPU inside Docker: swap this line for the CUDA wheel and use the nvidia runtime.
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch torchvision

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .
RUN mkdir -p /root/.cache

EXPOSE 8000
# Seed demo data only when SEED_DEMO=1 (skips if data already exists), then serve.
CMD ["sh", "-c", "if [ \"$SEED_DEMO\" = \"1\" ]; then python seed.py; fi && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
