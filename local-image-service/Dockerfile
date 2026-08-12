# Reference container for the local image service. Requires the NVIDIA
# Container Toolkit on the host to actually use a GPU (--gpus all).
FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

ENV PORT=8088
EXPOSE 8088

CMD ["python", "app.py"]
