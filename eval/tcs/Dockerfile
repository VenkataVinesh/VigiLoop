FROM python:3.12-slim
RUN pip install --no-cache-dir pydantic==2.14.4
RUN useradd -m box && mkdir /samples && chown box /samples
USER box
