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
    
    # 2. Seed default users
    db = SessionLocal()
    try:
        # Seed Admin: admin@gmail.com / admin
        admin_user = db.query(User).filter(User.email == "admin@gmail.com").first()
        if not admin_user:
            default_admin = User(
                name="System Admin",
                email="admin@gmail.com",
                password_hash=get_password_hash("admin"),
                role="ADMIN"
            )
            db.add(default_admin)
            db.commit()
            print("Default admin seeded: admin@gmail.com / admin")
            
        # Seed User: user@gmail.com / user
        regular_user = db.query(User).filter(User.email == "user@gmail.com").first()
        if not regular_user:
            default_user = User(
                name="Regular User",
                email="user@gmail.com",
                password_hash=get_password_hash("user"),
                role="USER"
            )
            db.add(default_user)
            db.commit()
            print("Default user seeded: user@gmail.com / user")
    except Exception as e:
        print(f"Error seeding database: {e}")
    finally:
        db.close()


@app.get("/")
def read_root():
    return {"message": "Form Management System API is running successfully!"}


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
