# Only headless Chromium: about a quarter of the size of the official Playwright image.
FROM node:24-bookworm-slim
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /e2e
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force
RUN npx playwright install --with-deps --only-shell chromium && rm -rf /var/lib/apt/lists/*
COPY playwright.config.ts ./
COPY tests ./tests
RUN chown node:node /e2e
USER node
CMD ["npx", "playwright", "test"]
