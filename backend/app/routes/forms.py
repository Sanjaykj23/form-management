import re
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Dict, Any

from app.database import get_db
from app.models import User, Form, FormField, FormResponse
from app.schemas import (
    FormCreate, FormUpdate, FormResponseDetails, 
    FormResponseSubmit, FormResponseView
)
from app.auth import get_current_user, get_current_admin

router = APIRouter(prefix="/forms", tags=["Forms Management"])

# --- Forms CRUD ---

@router.post("", response_model=FormResponseDetails, status_code=status.HTTP_201_CREATED)
def create_form(
    form_data: FormCreate, 
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    # Create the Form
    new_form = Form(
        title=form_data.title,
        description=form_data.description,
        created_by=current_admin.id
    )
    db.add(new_form)
    db.flush()  # to get new_form.id

    # Create the fields
    for field_data in form_data.fields:
        new_field = FormField(
            form_id=new_form.id,
            name=field_data.name,
            type=field_data.type.lower(),
            required=field_data.required
        )
        db.add(new_field)

    db.commit()
    db.refresh(new_form)
    return new_form


@router.get("", response_model=List[FormResponseDetails])
def get_forms(
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    forms = db.query(Form).all()
    return forms


@router.get("/{form_id}", response_model=FormResponseDetails)
def get_form_details(
    form_id: int, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    form = db.query(Form).filter(Form.id == form_id).first()
    if not form:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Form not found."
        )
    return form


@router.put("/{form_id}", response_model=FormResponseDetails)
def update_form(
    form_id: int, 
    form_data: FormUpdate, 
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    form = db.query(Form).filter(Form.id == form_id).first()
    if not form:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Form not found."
        )

    # Update form properties
    form.title = form_data.title
    form.description = form_data.description

    # Simple approach for fields update: delete existing fields and recreate them
    # Note: in production, one would match by field ID to preserve responses, 
    # but since this is a simple portal, deleting & recreating is simple and robust.
    db.query(FormField).filter(FormField.form_id == form_id).delete()

    for field_data in form_data.fields:
        new_field = FormField(
            form_id=form_id,
            name=field_data.name,
            type=field_data.type.lower(),
            required=field_data.required
        )
        db.add(new_field)

    db.commit()
    db.refresh(form)
    return form


@router.delete("/{form_id}")
def delete_form(
    form_id: int, 
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    form = db.query(Form).filter(Form.id == form_id).first()
    if not form:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Form not found."
        )
    
    db.delete(form)
    db.commit()
    return {"message": "Form and all its fields and responses deleted successfully."}


# --- Response Submissions ---

@router.post("/{form_id}/submit", status_code=status.HTTP_201_CREATED)
def submit_response(
    form_id: int, 
    response_data: FormResponseSubmit, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    # 1. Fetch form to verify it exists
    form = db.query(Form).filter(Form.id == form_id).first()
    if not form:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Form not found."
        )

    # 2. Check if user already submitted a response for this form
    existing_response = db.query(FormResponse).filter(
        FormResponse.form_id == form_id, 
        FormResponse.user_id == current_user.id
    ).first()
    
    if existing_response:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, 
            detail="You have already submitted a response for this form."
        )

    # 3. Validate response fields
    answers = response_data.answers
    validated_answers = {}

    for field in form.fields:
        val = answers.get(field.name)
        
        # Check required fields
        if field.required and (val is None or str(val).strip() == ""):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, 
                detail=f"Field '{field.name}' is required."
            )

        if val is not None and str(val).strip() != "":
            # Validate types
            if field.type == "number":
                try:
                    # try casting to float/int
                    if "." in str(val):
                        validated_answers[field.name] = float(val)
                    else:
                        validated_answers[field.name] = int(val)
                except ValueError:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST, 
                        detail=f"Field '{field.name}' must be a number."
                    )
            elif field.type == "email":
                # basic regex validation
                email_str = str(val).strip()
                if not re.match(r"[^@]+@[^@]+\.[^@]+", email_str):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST, 
                        detail=f"Field '{field.name}' must be a valid email address."
                    )
                validated_answers[field.name] = email_str
            else:
                validated_answers[field.name] = str(val)
        else:
            # Not required and empty, default to None or empty string
            validated_answers[field.name] = ""

    # 4. Save response
    new_response = FormResponse(
        form_id=form_id,
        user_id=current_user.id,
        answers=validated_answers
    )
    db.add(new_response)
    db.commit()
    return {"message": "Form response submitted successfully.", "response_id": new_response.id}


# --- Response CRUD for Admins ---

@router.get("/{form_id}/responses", response_model=List[FormResponseView])
def get_form_responses(
    form_id: int, 
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    form = db.query(Form).filter(Form.id == form_id).first()
    if not form:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Form not found."
        )

    responses = db.query(FormResponse).filter(FormResponse.form_id == form_id).all()
    return responses


@router.put("/responses/{response_id}")
def update_form_response(
    response_id: int, 
    response_data: FormResponseSubmit, 
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    response = db.query(FormResponse).filter(FormResponse.id == response_id).first()
    if not response:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Response not found."
        )

    # Simple validation against fields in the form
    form = db.query(Form).filter(Form.id == response.form_id).first()
    answers = response_data.answers
    validated_answers = {}

    for field in form.fields:
        val = answers.get(field.name)
        if field.required and (val is None or str(val).strip() == ""):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, 
                detail=f"Field '{field.name}' is required."
            )
        if val is not None and str(val).strip() != "":
            if field.type == "number":
                try:
                    if "." in str(val):
                        validated_answers[field.name] = float(val)
                    else:
                        validated_answers[field.name] = int(val)
                except ValueError:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST, 
                        detail=f"Field '{field.name}' must be a number."
                    )
            elif field.type == "email":
                email_str = str(val).strip()
                if not re.match(r"[^@]+@[^@]+\.[^@]+", email_str):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST, 
                        detail=f"Field '{field.name}' must be a valid email address."
                    )
                validated_answers[field.name] = email_str
            else:
                validated_answers[field.name] = str(val)
        else:
            validated_answers[field.name] = ""

    response.answers = validated_answers
    db.commit()
    return {"message": "Form response updated successfully."}


@router.delete("/responses/{response_id}")
def delete_form_response(
    response_id: int, 
    db: Session = Depends(get_db), 
    current_admin: User = Depends(get_current_admin)
):
    response = db.query(FormResponse).filter(FormResponse.id == response_id).first()
    if not response:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, 
            detail="Response not found."
        )

    db.delete(response)
    db.commit()
    return {"message": "Form response deleted successfully."}
