# 1막: 화면 만들기. 여기서 쓴 도구는 마지막 상자에 들어가지 않는다
FROM node:24-slim AS screen
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

# 2막: 서버. 이것이 마지막 상자가 된다
FROM python:3.14-slim
WORKDIR /app/server
RUN pip install --no-cache-dir uv
COPY server/pyproject.toml server/uv.lock ./
RUN uv sync --frozen --no-dev --no-cache
COPY server/app ./app
COPY --from=screen /app/dist /app/dist
USER nobody
CMD [".venv/bin/uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
