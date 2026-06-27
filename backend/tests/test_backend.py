import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.database import Base, get_db
from app.models import User, AdminRequest, BlockedAdmin, Form, FormField, FormResponse

# Create an in-memory SQLite database for testing
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Create tables in the in-memory SQLite
Base.metadata.create_all(bind=engine)

# Dependency override
def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()

app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)

@pytest.fixture(autouse=True)
def clean_db():
    # Clear tables before each test
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    # Seed default admin for tests
    db = TestingSessionLocal()
    from app.auth import get_password_hash
    default_admin = User(
        name="Test Admin",
        email="admin@example.com",
        password_hash=get_password_hash("admin123"),
        role="ADMIN"
    )
    db.add(default_admin)
    db.commit()
    db.close()
    yield

# --- Test Authentication ---

def test_user_signup_success():
    response = client.post(
        "/api/auth/signup",
        json={"name": "Alice", "email": "alice@example.com", "password": "password123", "role": "USER"}
    )
    assert response.status_code == 201
    assert "user" in response.json()
    assert response.json()["user"]["role"] == "USER"

def test_admin_signup_pending():
    response = client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "password123", "role": "ADMIN"}
    )
    assert response.status_code == 201
    assert "status" in response.json()
    assert response.json()["status"] == "PENDING"
    assert "Waiting for approval" in response.json()["message"]

def test_duplicate_user_signup_fails():
    # Register Alice first
    client.post(
        "/api/auth/signup",
        json={"name": "Alice", "email": "alice@example.com", "password": "password123", "role": "USER"}
    )
    # Try duplicate
    response = client.post(
        "/api/auth/signup",
        json={"name": "Alice Duplicate", "email": "alice@example.com", "password": "newpassword123", "role": "USER"}
    )
    assert response.status_code == 400
    assert "Email already registered" in response.json()["detail"]

def test_duplicate_admin_signup_shows_waiting():
    # Bob requests admin
    client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "password123", "role": "ADMIN"}
    )
    # Bob requests admin again
    response = client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "password123", "role": "ADMIN"}
    )
    assert response.status_code == 400
    assert "Waiting for approval" in response.json()["detail"]

def test_login_success():
    # Signup a user
    client.post(
        "/api/auth/signup",
        json={"name": "Alice", "email": "alice@example.com", "password": "password123", "role": "USER"}
    )
    # Login
    response = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "password123"}
    )
    assert response.status_code == 200
    assert "access_token" in response.json()
    assert response.json()["user"]["email"] == "alice@example.com"

def test_login_invalid_credentials():
    response = client.post(
        "/api/auth/login",
        json={"email": "nonexistent@example.com", "password": "password123"}
    )
    assert response.status_code == 401

def test_login_pending_admin_fails():
    client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "password123", "role": "ADMIN"}
    )
    response = client.post(
        "/api/auth/login",
        json={"email": "bob@example.com", "password": "password123"}
    )
    assert response.status_code == 400
    assert "waiting for approval" in response.json()["detail"]


# --- Test Admin Approvals and Rejections ---

def get_admin_token():
    response = client.post(
        "/api/auth/login",
        json={"email": "admin@example.com", "password": "admin123"}
    )
    return response.json()["access_token"]

def test_approve_admin_request():
    # 1. Bob signs up as ADMIN
    client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "password123", "role": "ADMIN"}
    )
    
    token = get_admin_token()
    headers = {"Authorization": f"Bearer {token}"}
    
    # 2. Get pending requests
    reqs_resp = client.get("/api/admin/requests", headers=headers)
    assert len(reqs_resp.json()) == 1
    req_id = reqs_resp.json()[0]["id"]
    
    # 3. Approve request
    appr_resp = client.post(f"/api/admin/requests/{req_id}/approve", headers=headers)
    assert appr_resp.status_code == 200
    
    # 4. Try log in as Bob (should succeed now)
    login_resp = client.post(
        "/api/auth/login",
        json={"email": "bob@example.com", "password": "password123"}
    )
    assert login_resp.status_code == 200
    assert login_resp.json()["user"]["role"] == "ADMIN"

def test_reject_admin_request():
    # 1. Bob signs up as ADMIN
    client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "password123", "role": "ADMIN"}
    )
    
    token = get_admin_token()
    headers = {"Authorization": f"Bearer {token}"}
    
    # 2. Get pending requests
    reqs_resp = client.get("/api/admin/requests", headers=headers)
    req_id = reqs_resp.json()[0]["id"]
    
    # 3. Reject request
    rej_resp = client.post(f"/api/admin/requests/{req_id}/reject", headers=headers)
    assert rej_resp.status_code == 200
    
    # 4. Try log in as Bob (should fail)
    login_resp = client.post(
        "/api/auth/login",
        json={"email": "bob@example.com", "password": "password123"}
    )
    assert login_resp.status_code == 400
    assert "rejected" in login_resp.json()["detail"]
    
    # 5. Try signup again as Bob ADMIN (should fail with blocked status)
    signup_resp = client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "password123", "role": "ADMIN"}
    )
    assert signup_resp.status_code == 403
    assert "blocked from becoming an admin" in signup_resp.json()["detail"]

    # 6. Try signup as Bob USER (should succeed)
    signup_user_resp = client.post(
        "/api/auth/signup",
        json={"name": "Bob", "email": "bob@example.com", "password": "password123", "role": "USER"}
    )
    assert signup_user_resp.status_code == 201
    assert signup_user_resp.json()["user"]["role"] == "USER"


# --- Test Form Management & Response Submission ---

def get_user_token():
    client.post(
        "/api/auth/signup",
        json={"name": "Alice", "email": "alice@example.com", "password": "password123", "role": "USER"}
    )
    response = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "password123"}
    )
    return response.json()["access_token"]

def test_form_crud_operations():
    admin_token = get_admin_token()
    headers = {"Authorization": f"Bearer {admin_token}"}
    
    # Create Form
    form_data = {
        "title": "Feedback Form",
        "description": "Please provide feedback",
        "fields": [
            {"name": "full_name", "type": "text", "required": True},
            {"name": "age", "type": "number", "required": False},
            {"name": "email", "type": "email", "required": True}
        ]
    }
    create_resp = client.post("/api/forms", json=form_data, headers=headers)
    assert create_resp.status_code == 201
    assert create_resp.json()["title"] == "Feedback Form"
    assert len(create_resp.json()["fields"]) == 3
    form_id = create_resp.json()["id"]

    # Read Forms
    get_resp = client.get("/api/forms", headers=headers)
    assert len(get_resp.json()) == 1

    # Update Form
    form_update_data = {
        "title": "Updated Feedback Form",
        "description": "New description",
        "fields": [
            {"name": "full_name", "type": "text", "required": True},
            {"name": "contact_email", "type": "email", "required": True}
        ]
    }
    update_resp = client.put(f"/api/forms/{form_id}", json=form_update_data, headers=headers)
    assert update_resp.status_code == 200
    assert update_resp.json()["title"] == "Updated Feedback Form"
    assert len(update_resp.json()["fields"]) == 2

    # Delete Form
    del_resp = client.delete(f"/api/forms/{form_id}", headers=headers)
    assert del_resp.status_code == 200
    assert client.get(f"/api/forms/{form_id}", headers=headers).status_code == 404

def test_form_submission_validation():
    # 1. Create form
    admin_token = get_admin_token()
    headers_admin = {"Authorization": f"Bearer {admin_token}"}
    form_data = {
        "title": "Survey",
        "description": "Survey form",
        "fields": [
            {"name": "username", "type": "text", "required": True},
            {"name": "age", "type": "number", "required": True},
            {"name": "email", "type": "email", "required": False}
        ]
    }
    create_resp = client.post("/api/forms", json=form_data, headers=headers_admin)
    form_id = create_resp.json()["id"]

    # 2. Get User Token
    user_token = get_user_token()
    headers_user = {"Authorization": f"Bearer {user_token}"}

    # Submit missing required field 'username'
    resp = client.post(
        f"/api/forms/{form_id}/submit", 
        json={"answers": {"age": "20", "email": "alice@example.com"}}, 
        headers=headers_user
    )
    assert resp.status_code == 400
    assert "required" in resp.json()["detail"]

    # Submit invalid number for age
    resp = client.post(
        f"/api/forms/{form_id}/submit", 
        json={"answers": {"username": "Alice", "age": "not-a-number", "email": "alice@example.com"}}, 
        headers=headers_user
    )
    assert resp.status_code == 400
    assert "must be a number" in resp.json()["detail"]

    # Submit invalid email format
    resp = client.post(
        f"/api/forms/{form_id}/submit", 
        json={"answers": {"username": "Alice", "age": 25, "email": "not-an-email"}}, 
        headers=headers_user
    )
    assert resp.status_code == 400
    assert "must be a valid email" in resp.json()["detail"]

    # Success Submission
    resp = client.post(
        f"/api/forms/{form_id}/submit", 
        json={"answers": {"username": "Alice", "age": 25, "email": "alice@example.com"}}, 
        headers=headers_user
    )
    assert resp.status_code == 201
    assert "response_id" in resp.json()

    # Submit again (Should fail - single submission constraint)
    resp2 = client.post(
        f"/api/forms/{form_id}/submit", 
        json={"answers": {"username": "Alice", "age": 25, "email": "alice@example.com"}}, 
        headers=headers_user
    )
    assert resp2.status_code == 400
    assert "already submitted" in resp2.json()["detail"]
