from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models import User, AdminRequest, BlockedAdmin
from app.schemas import AdminRequestResponse, BlockedAdminResponse
from app.auth import get_current_admin

router = APIRouter(prefix="/admin", tags=["Admin Management"])

@router.get("/requests", response_model=List[AdminRequestResponse])
def get_pending_requests(
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    requests = db.query(AdminRequest).filter(AdminRequest.status == "PENDING").all()
    return requests


@router.post("/requests/{request_id}/approve")
def approve_admin_request(
    request_id: int, 
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    req = db.query(AdminRequest).filter(
        AdminRequest.id == request_id, 
        AdminRequest.status == "PENDING"
    ).first()
    
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Pending admin request not found."
        )

    # Check if a user with this email has been created since the request was made
    existing_user = db.query(User).filter(User.email == req.email).first()
    if existing_user:
        req.status = "APPROVED"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, 
            detail="A user with this email is already registered."
        )

    # Create new Admin User
    new_admin = User(
        name=req.name,
        email=req.email,
        password_hash=req.password_hash,
        role="ADMIN"
    )
    db.add(new_admin)
    req.status = "APPROVED"
    db.commit()

    return {"message": f"Admin request for {req.email} approved and account created."}


@router.post("/requests/{request_id}/reject")
def reject_admin_request(
    request_id: int, 
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    req = db.query(AdminRequest).filter(
        AdminRequest.id == request_id, 
        AdminRequest.status == "PENDING"
    ).first()
    
    if not req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Pending admin request not found."
        )

    # Update request status
    req.status = "REJECTED"

    # Add email to blocked admins list
    blocked_email = db.query(BlockedAdmin).filter(BlockedAdmin.email == req.email).first()
    if not blocked_email:
        new_blocked = BlockedAdmin(email=req.email)
        db.add(new_blocked)

    db.commit()

    return {"message": f"Admin request for {req.email} has been rejected and blocked."}


@router.get("/blocked", response_model=List[BlockedAdminResponse])
def get_blocked_admins(
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    blocked = db.query(BlockedAdmin).all()
    return blocked
