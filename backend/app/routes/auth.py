from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, AdminRequest, BlockedAdmin
from app.schemas import UserCreate, UserLogin, Token, UserResponse
from app.auth import get_password_hash, verify_password, create_access_token

router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(user_data: UserCreate, db: Session = Depends(get_db)):
    email = user_data.email.lower()
    role = user_data.role.upper()

    # 1. Check if email already exists in users table
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered."
        )

    # 2. Check if email is in blocked admins table
    blocked = db.query(BlockedAdmin).filter(BlockedAdmin.email == email).first()
    if blocked:
        if role == "ADMIN":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This email is blocked from becoming an admin. You may only sign up as a USER."
            )
        # If signing up as USER, it's allowed!

    # 3. Check if email has a PENDING admin request
    pending_request = db.query(AdminRequest).filter(
        AdminRequest.email == email,
        AdminRequest.status == "PENDING"
    ).first()
    if pending_request:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Waiting for approval."
        )

    # 4. Process signup based on role
    hashed_pwd = get_password_hash(user_data.password)

    if role == "USER":
        new_user = User(
            name=user_data.name,
            email=email,
            password_hash=hashed_pwd,
            role="USER"
        )
        db.add(new_user)
        db.commit()
        db.refresh(new_user)
        return {"message": "User registered successfully.", "user": new_user}

    elif role == "ADMIN":
        # Check if they previously had a rejected request. If so, update it to pending, or create new.
        rejected_request = db.query(AdminRequest).filter(
            AdminRequest.email == email,
            AdminRequest.status == "REJECTED"
        ).first()
        
        if rejected_request:
            # If they were rejected, and not blocked in blocked_admins? 
            # Wait, if they were rejected, they are automatically in blocked_admins.
            # If they are in blocked_admins, we already raised 403 above for ADMIN role!
            # So they cannot request admin role again.
            pass

        new_request = AdminRequest(
            name=user_data.name,
            email=email,
            password_hash=hashed_pwd,
            status="PENDING"
        )
        db.add(new_request)
        db.commit()
        db.refresh(new_request)
        return {
            "message": "Admin registration request submitted. Waiting for approval.",
            "status": "PENDING"
        }


@router.post("/login", response_model=Token)
def login(login_data: UserLogin, db: Session = Depends(get_db)):
    email = login_data.email.lower()

    # 1. Search in users table first
    user = db.query(User).filter(User.email == email).first()
    if user:
        if not verify_password(login_data.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password."
            )
        
        # Success! Generate token
        token_data = {"sub": str(user.id), "role": user.role}
        access_token = create_access_token(token_data)
        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user": user
        }

    # 2. Check if there's a pending/rejected admin request
    admin_req = db.query(AdminRequest).filter(AdminRequest.email == email).first()
    if admin_req:
        if admin_req.status == "PENDING":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Your admin registration is waiting for approval."
            )
        elif admin_req.status == "REJECTED":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Admin registration was rejected. You can sign up and login as a USER."
            )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password."
    )
