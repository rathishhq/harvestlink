
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import CORS_ORIGINS
from app.routes.image_routes import router as image_router
from app.routes.auth_routes import router as auth_router
from app.routes.crop_routes import router as crop_router
from app.routes.listing_routes import router as listing_router
from app.routes.marketplace_routes import router as marketplace_router
from app.routes.admin_routes import router as admin_router
from app.routes.cart_routes import router as cart_router
from app.routes.order_routes import router as order_router
from app.routes.payment_routes import router as payment_router
from app.routes.notification_routes import router as notification_router


app = FastAPI(
    title="FarmConnect API",
    description="Backend API for FarmConnect",
    version="1.0.0",
    swagger_ui_parameters={
        "persistAuthorization": True
    }
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API routes
app.include_router(crop_router)
app.include_router(auth_router)
app.include_router(listing_router)
app.include_router(marketplace_router)
app.include_router(admin_router)
app.include_router(cart_router)
app.include_router(order_router)
app.include_router(payment_router)
app.include_router(image_router)
app.include_router(notification_router)

@app.get("/")
def home():
    return {
        "message": "Welcome to FarmConnect API!"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "project": "FarmConnect"
    }
