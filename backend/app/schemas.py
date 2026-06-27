from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import List, Optional, Dict, Any
from datetime import datetime

# --- Authentication & User Schemas ---

class UserBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    email: EmailStr
    role: str = Field(..., description="Must be either USER or ADMIN")

    @field_validator("role")
    @classmethod
    def validate_role(cls, v: str) -> str:
        upper_role = v.upper()
        if upper_role not in ["USER", "ADMIN"]:
            raise ValueError("Role must be either USER or ADMIN")
        return upper_role

class UserCreate(UserBase):
    password: str = Field(..., min_length=6, max_length=100)

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse

class TokenData(BaseModel):
    user_id: Optional[int] = None
    role: Optional[str] = None


# --- Admin Request Schemas ---

class AdminRequestResponse(BaseModel):
    id: int
    name: str
    email: str
    status: str
    requested_at: datetime

    class Config:
        from_attributes = True

class BlockedAdminResponse(BaseModel):
    id: int
    email: str
    blocked_at: datetime

    class Config:
        from_attributes = True


# --- Form & Fields Schemas ---

class FormFieldBase(BaseModel):
    name: str = Field(..., min_length=1, description="Field name cannot be empty")
    type: str = Field(..., description="Must be text, number, or email")
    required: bool = False

    @field_validator("type")
    @classmethod
    def validate_field_type(cls, v: str) -> str:
        lower_type = v.lower()
        if lower_type not in ["text", "number", "email"]:
            raise ValueError("Field type must be text, number, or email")
        return lower_type

class FormFieldCreate(FormFieldBase):
    pass

class FormFieldResponse(FormFieldBase):
    id: int
    form_id: int

    class Config:
        from_attributes = True

class FormBase(BaseModel):
    title: str = Field(..., min_length=1, description="Form title cannot be empty")
    description: Optional[str] = None

class FormCreate(FormBase):
    fields: List[FormFieldCreate] = Field(..., min_length=1, description="Form must contain at least one field")

class FormUpdate(FormBase):
    fields: List[FormFieldCreate] = Field(..., min_length=1, description="Form must contain at least one field")

class FormResponseDetails(FormBase):
    id: int
    created_by: int
    created_at: datetime
    fields: List[FormFieldResponse]

    class Config:
        from_attributes = True


# --- Form Submissions Schemas ---

class FormResponseSubmit(BaseModel):
    answers: Dict[str, Any]

class FormResponseView(BaseModel):
    id: int
    form_id: int
    user_id: int
    submitted_at: datetime
    answers: Dict[str, Any]
    user: UserResponse

    class Config:
        from_attributes = True
