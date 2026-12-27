FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates python3-gdal \
    && rm -rf /var/lib/apt/lists/*
COPY replica.py /usr/local/bin/replica.py
ENTRYPOINT ["/usr/bin/python3", "/usr/local/bin/replica.py"]
