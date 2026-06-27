import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base, SessionLocal
from app.models import User
from app.auth import get_password_hash
from app.routes import auth, admin, forms

app = FastAPI(title="Form Management System API")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For local development we allow all origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routers
app.include_router(auth.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(forms.router, prefix="/api")

@app.on_event("startup")
def startup_event():
    # 1. Create database tables if they do not exist
    Base.metadata.create_all(bind=engine)
    
    # 2. Seed default admin if there are no ADMIN users
    db = SessionLocal()
    try:
        admin_user = db.query(User).filter(User.role == "ADMIN").first()
        if not admin_user:
            default_email = "admin@example.com"
            # Ensure it is not already taken by a USER
            existing_user = db.query(User).filter(User.email == default_email).first()
            if not existing_user:
                default_admin = User(
                    name="System Admin",
                    email=default_email,
                    password_hash=get_password_hash("admin123"),
                    role="ADMIN"
                )
                db.add(default_admin)
                db.commit()
                print("Default admin created: admin@example.com / admin123")
    except Exception as e:
        print(f"Error seeding database: {e}")
    finally:
        db.close()


@app.get("/")
def read_root():
    return {"message": "Form Management System API is running successfully!"}


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
