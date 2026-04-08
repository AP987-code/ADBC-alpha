.PHONY: dev stop test seed reset build lint install db-migrate db-studio clean help

# ── Local dev stack ───────────────────────────────────────────────────────────
dev:
	docker compose -f docker-compose.dev.yml up

dev-detach:
	docker compose -f docker-compose.dev.yml up -d

stop:
	docker compose -f docker-compose.dev.yml down

stop-clean:
	docker compose -f docker-compose.dev.yml down -v

# ── Monorepo tasks ────────────────────────────────────────────────────────────
install:
	npm install

build:
	npx turbo run build

test:
	npx turbo run test

lint:
	npx turbo run lint

clean:
	npx turbo run clean
	find . -name "dist" -not -path "*/node_modules/*" -exec rm -rf {} + 2>/dev/null || true

# ── Database ──────────────────────────────────────────────────────────────────
db-generate:
	cd packages/database && npx prisma generate

db-migrate:
	cd packages/database && npx prisma migrate dev

db-migrate-prod:
	cd packages/database && npx prisma migrate deploy

db-studio:
	cd packages/database && npx prisma studio

# ── Scripts ───────────────────────────────────────────────────────────────────
seed:
	npx ts-node --project tsconfig.scripts.json scripts/seed.ts

reset:
	npx ts-node --project tsconfig.scripts.json scripts/reset-db.ts

# ── Help ──────────────────────────────────────────────────────────────────────
help:
	@echo ""
	@echo "Aggregator — Available commands"
	@echo "─────────────────────────────────────────────────────"
	@echo "  make dev           Start full local stack (Docker)"
	@echo "  make dev-detach    Start in background"
	@echo "  make stop          Stop Docker services"
	@echo "  make stop-clean    Stop + remove volumes"
	@echo ""
	@echo "  make install       Install npm dependencies"
	@echo "  make build         Build all packages"
	@echo "  make test          Run all tests"
	@echo "  make lint          Lint all packages"
	@echo ""
	@echo "  make db-generate   Generate Prisma client"
	@echo "  make db-migrate    Run DB migrations (dev)"
	@echo "  make db-studio     Open Prisma Studio"
	@echo ""
	@echo "  make seed          Seed database with test data"
	@echo "  make reset         Reset database to clean state"
	@echo "─────────────────────────────────────────────────────"
