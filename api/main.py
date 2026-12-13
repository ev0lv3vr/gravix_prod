"""FastAPI application entry point."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from config import settings
from routers import health, analyze, specify, users, cases, reports, billing, stats, feedback, cron, admin, investigations, comments, notifications, templates, email_inbound, products, guided, patterns, pricing, auth_test, auth_facade
from middleware.request_logger import RequestLoggerMiddleware
from middleware.rate_limiter import RateLimitMiddleware

logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


def _apply_error_cors_headers(request: Request, response: JSONResponse) -> JSONResponse:
    """Attach CORS headers to exception responses that bypass CORSMiddleware."""
    origin = request.headers.get("origin")
    if not origin:
        return response

    allowed_origins = set(settings.cors_origins)
    is_vercel_preview = origin.startswith("https://") and origin.endswith(".vercel.app")
    if origin in allowed_origins or is_vercel_preview:
        response.headers["Access-Control-Allow-Origin"] = origin
        response.headers["Access-Control-Allow-Credentials"] = "true"
        response.headers["Vary"] = "Origin"

    return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan — startup and shutdown."""
    logger.info(f"Starting Gravix API ({settings.environment})")
    logger.info(f"CORS origins: {settings.cors_origins}")
    yield
    logger.info("Shutting down Gravix API")


app = FastAPI(
    title="Gravix API",
    description="Industrial materials intelligence API",
    version="2.0.0",
    lifespan=lifespan,
)

# Request logging middleware (best-effort; never blocks requests)
app.add_middleware(RequestLoggerMiddleware)

# Rate limiting middleware (Sprint 10.2)
app.add_middleware(RateLimitMiddleware)


# CORS must wrap the limiter so preflights are free and browsers can read 429s.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    # Allow all Vercel preview subdomains while preserving explicit production origins.
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Retry-After"],
)

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Global exception handler for unhandled errors.
    
    Sprint 10.1: Structured error logging for production monitoring.
    """
    # Structured error log with request context
    logger.error(
        "Unhandled exception",
        extra={
            "error_type": type(exc).__name__,
            "error_message": str(exc),
            "path": request.url.path,
            "method": request.method,
            "client_host": request.client.host if request.client else None,
            "user_id": getattr(request.state, "user_id", None),
        },
        exc_info=True,
    )
    response = JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"},
    )
    return _apply_error_cors_headers(request, response)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    response = JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail},
        headers=exc.headers,
    )
    if exc.status_code >= 500:
        return _apply_error_cors_headers(request, response)
    return response


# Include routers
app.include_router(health.router)
app.include_router(analyze.router)
app.include_router(analyze.api_router)
app.include_router(specify.router)
app.include_router(specify.api_router)
app.include_router(users.router)
app.include_router(cases.router)
app.include_router(reports.router)
app.include_router(billing.router)
app.include_router(stats.router)
app.include_router(stats.legacy_router)
app.include_router(feedback.router, prefix="/v1/feedback")
app.include_router(cron.router, prefix="/v1/cron")
app.include_router(admin.router)
app.include_router(admin.metrics_router)
app.include_router(investigations.router)
app.include_router(investigations.api_router)
app.include_router(comments.router)
app.include_router(comments.api_router)
app.include_router(notifications.router)
app.include_router(templates.router)
app.include_router(email_inbound.router)
app.include_router(email_inbound.api_router)
# Sprint 11: AI-Forward routers
app.include_router(products.router)
app.include_router(products.public_router)
app.include_router(guided.router)
app.include_router(patterns.router)
app.include_router(pricing.router)
app.include_router(auth_test.router)
app.include_router(auth_facade.router)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=settings.api_host,
        port=settings.api_port,
        reload=settings.debug,
    )
