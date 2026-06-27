import React, { useState, useEffect } from 'react';
import { 
  BrowserRouter as Router, 
  Routes, 
  Route, 
  Link, 
  useNavigate, 
  useParams,
  Navigate
} from 'react-router-dom';

const API_BASE = "http://localhost:8000/api";

function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("user");
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => {
    return localStorage.getItem("token") || null;
  });

  const handleLogin = (userData, userToken) => {
    setUser(userData);
    setToken(userToken);
    localStorage.setItem("user", JSON.stringify(userData));
    localStorage.setItem("token", userToken);
  };

  const handleLogout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
  };

  // Common fetch helper with authorization header
  const authFetch = async (endpoint, options = {}) => {
    const headers = {
      "Content-Type": "application/json",
      ...options.headers,
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers
    });
    return response;
  };

  return (
    <Router>
      <div className="app-root">
        {user && (
          <nav className="glass-panel" style={{
            margin: '20px',
            padding: '15px 30px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'rgba(20, 15, 38, 0.7)',
            position: 'sticky',
            top: '20px',
            zIndex: 100
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              <Link to={user.role === 'ADMIN' ? "/admin" : "/forms"} style={{
                fontSize: '1.4rem',
                fontWeight: '800',
                textDecoration: 'none',
                background: 'var(--gradient-accent)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent'
              }}>
                FormForge
              </Link>
              <span className={`badge ${user.role === 'ADMIN' ? 'badge-purple' : 'badge-teal'}`}>
                {user.role}
              </span>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>
                Welcome, <strong style={{ color: 'var(--text-primary)' }}>{user.name}</strong>
              </span>
              
              {user.role === 'ADMIN' && (
                <>
                  <Link to="/admin" className="btn btn-secondary" style={{ padding: '8px 16px', fontSize: '0.9rem', textDecoration: 'none' }}>
                    Dashboard
                  </Link>
                  <Link to="/forms" className="btn btn-secondary" style={{ padding: '8px 16px', fontSize: '0.9rem', textDecoration: 'none' }}>
                    User View
                  </Link>
                </>
              )}
              {user.role === 'USER' && (
                <Link to="/forms" className="btn btn-secondary" style={{ padding: '8px 16px', fontSize: '0.9rem', textDecoration: 'none' }}>
                  Forms
                </Link>
              )}
              
              <button onClick={handleLogout} className="btn btn-danger" style={{ padding: '8px 16px', fontSize: '0.9rem' }}>
                Logout
              </button>
            </div>
          </nav>
        )}

        <Routes>
          {/* Public Auth Routes */}
          <Route path="/login" element={
            user ? <Navigate to={user.role === 'ADMIN' ? "/admin" : "/forms"} replace /> : <LoginPage onLogin={handleLogin} />
          } />
          <Route path="/signup" element={
            user ? <Navigate to={user.role === 'ADMIN' ? "/admin" : "/forms"} replace /> : <SignupPage />
          } />

          {/* Protected Routes */}
          <Route path="/forms" element={
            <ProtectedRoute user={user}>
              <FormsListPage authFetch={authFetch} user={user} />
            </ProtectedRoute>
          } />
          <Route path="/forms/:id" element={
            <ProtectedRoute user={user}>
              <FillFormPage authFetch={authFetch} />
            </ProtectedRoute>
          } />

          {/* Admin Protected Routes */}
          <Route path="/admin" element={
            <AdminRoute user={user}>
              <AdminDashboardPage authFetch={authFetch} />
            </AdminRoute>
          } />
          <Route path="/admin/create" element={
            <AdminRoute user={user}>
              <CreateFormPage authFetch={authFetch} />
            </AdminRoute>
          } />
          <Route path="/admin/edit/:id" element={
            <AdminRoute user={user}>
              <EditFormPage authFetch={authFetch} />
            </AdminRoute>
          } />

          {/* Fallback */}
          <Route path="*" element={
            <Navigate to={user ? (user.role === 'ADMIN' ? "/admin" : "/forms") : "/login"} replace />
          } />
        </Routes>
      </div>
    </Router>
  );
}

// --- Protected Route Wrappers ---
function ProtectedRoute({ user, children }) {
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function AdminRoute({ user, children }) {
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'ADMIN') {
    return (
      <div className="page-container center-box">
        <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', maxWidth: '500px' }}>
          <h2 style={{ color: 'var(--color-red)', marginBottom: '15px' }}>Access Denied</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>You do not have administrative permissions to view this page.</p>
          <Link to="/forms" className="btn btn-primary">Go to User Forms</Link>
        </div>
      </div>
    );
  }
  return children;
}

// --- 1. Login Page Component ---
function LoginPage({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Authentication failed.");
      }

      onLogin(data.user, data.access_token);
      navigate(data.user.role === "ADMIN" ? "/admin" : "/forms");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container center-box">
      <div className="glass-panel" style={{ padding: '40px', width: '100%', maxWidth: '450px' }}>
        <h2 style={{ fontSize: '2rem', fontWeight: '800', textAlign: 'center', marginBottom: '10px' }}>
          Welcome Back
        </h2>
        <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '30px' }}>
          Sign in to access and manage your forms
        </p>

        {error && (
          <div style={{
            padding: '12px',
            background: 'rgba(255, 51, 102, 0.1)',
            border: '1px solid rgba(255, 51, 102, 0.3)',
            borderRadius: '8px',
            color: 'var(--color-red)',
            marginBottom: '20px',
            fontSize: '0.9rem',
            textAlign: 'center'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label">Email Address</label>
            <input 
              type="email" 
              className="input-field" 
              placeholder="e.g., mail@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required 
            />
          </div>

          <div className="input-group" style={{ marginBottom: '30px' }}>
            <label className="input-label">Password</label>
            <input 
              type="password" 
              className="input-field" 
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required 
            />
          </div>

          <button 
            type="submit" 
            className={`btn btn-primary ${loading ? 'btn-disabled' : ''}`} 
            style={{ width: '100%' }}
            disabled={loading}
          >
            {loading ? "Authenticating..." : "Sign In"}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: '25px', color: 'var(--text-secondary)' }}>
          Don't have an account?{" "}
          <Link to="/signup" style={{ color: 'var(--color-teal)', textDecoration: 'none', fontWeight: '500' }}>
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}

// --- 2. Signup Page Component ---
function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("USER");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, role })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Registration failed.");
      }

      if (role === "ADMIN") {
        setSuccess("Admin request submitted! Please wait for approval from existing admins.");
        // Clear fields
        setName("");
        setEmail("");
        setPassword("");
      } else {
        setSuccess("Account created successfully! Redirecting to login...");
        setTimeout(() => navigate("/login"), 2000);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container center-box">
      <div className="glass-panel" style={{ padding: '40px', width: '100%', maxWidth: '480px' }}>
        <h2 style={{ fontSize: '2rem', fontWeight: '800', textAlign: 'center', marginBottom: '10px' }}>
          Create Account
        </h2>
        <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '30px' }}>
          Join us to fill responses or manage custom forms
        </p>

        {error && (
          <div style={{
            padding: '12px',
            background: 'rgba(255, 51, 102, 0.1)',
            border: '1px solid rgba(255, 51, 102, 0.3)',
            borderRadius: '8px',
            color: 'var(--color-red)',
            marginBottom: '20px',
            fontSize: '0.9rem',
            textAlign: 'center'
          }}>
            {error}
          </div>
        )}

        {success && (
          <div style={{
            padding: '12px',
            background: 'rgba(0, 255, 135, 0.1)',
            border: '1px solid rgba(0, 255, 135, 0.3)',
            borderRadius: '8px',
            color: 'var(--color-green)',
            marginBottom: '20px',
            fontSize: '0.9rem',
            textAlign: 'center'
          }}>
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label">Full Name</label>
            <input 
              type="text" 
              className="input-field" 
              placeholder="e.g., Alice Vance"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required 
            />
          </div>

          <div className="input-group">
            <label className="input-label">Email Address</label>
            <input 
              type="email" 
              className="input-field" 
              placeholder="e.g., alice@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required 
            />
          </div>

          <div className="input-group">
            <label className="input-label">Password</label>
            <input 
              type="password" 
              className="input-field" 
              placeholder="Min. 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required 
            />
          </div>

          <div className="input-group" style={{ marginBottom: '30px' }}>
            <label className="input-label">Choose Role</label>
            <select 
              className="input-field" 
              value={role}
              onChange={(e) => setRole(e.target.value)}
              required
            >
              <option value="USER">User (Standard Access)</option>
              <option value="ADMIN">Admin (Subject to Approval)</option>
            </select>
          </div>

          <button 
            type="submit" 
            className={`btn btn-primary ${loading ? 'btn-disabled' : ''}`} 
            style={{ width: '100%' }}
            disabled={loading}
          >
            {loading ? "Registering..." : "Sign Up"}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: '25px', color: 'var(--text-secondary)' }}>
          Already have an account?{" "}
          <Link to="/login" style={{ color: 'var(--color-teal)', textDecoration: 'none', fontWeight: '500' }}>
            Log In
          </Link>
        </p>
      </div>
    </div>
  );
}

// --- 3. User Forms List Page Component ---
function FormsListPage({ authFetch, user }) {
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchForms = async () => {
      try {
        const response = await authFetch("/forms");
        if (!response.ok) throw new Error("Could not fetch available forms.");
        const data = await response.json();
        setForms(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchForms();
  }, []);

  return (
    <div className="page-container">
      <header style={{ marginBottom: '40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', fontWeight: '800', background: 'var(--gradient-accent)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Explore Forms
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '5px' }}>
            View and submit responses for the questionnaires listed below.
          </p>
        </div>
      </header>

      {error && (
        <div className="glass-panel" style={{ padding: '20px', color: 'var(--color-red)', background: 'rgba(255, 51, 102, 0.15)', border: '1px solid rgba(255, 51, 102, 0.3)' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px', color: 'var(--text-secondary)' }}>
          Loading available forms...
        </div>
      ) : forms.length === 0 ? (
        <div className="glass-panel" style={{ padding: '50px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          No forms have been created yet. Check back later!
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
          gap: '25px'
        }}>
          {forms.map(form => (
            <div key={form.id} className="glass-panel" style={{
              padding: '25px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              transition: 'transform 0.3s ease, border-color 0.3s ease',
              cursor: 'pointer'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = 'translateY(-5px)';
              e.currentTarget.style.borderColor = 'rgba(0, 242, 254, 0.3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.borderColor = 'var(--border-glass)';
            }}
            >
              <div>
                <h3 style={{ fontSize: '1.3rem', fontWeight: '700', marginBottom: '10px' }}>
                  {form.title}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: '20px', lineHeight: '1.4' }}>
                  {form.description || "No description provided."}
                </p>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '20px' }}>
                  <span className="badge badge-teal">
                    {form.fields.length} {form.fields.length === 1 ? 'Field' : 'Fields'}
                  </span>
                </div>
              </div>

              <Link to={`/forms/${form.id}`} className="btn btn-primary" style={{ textDecoration: 'none', width: '100%', textAlign: 'center' }}>
                Open & Fill Form
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- 4. Fill Dynamic Form Page Component ---
function FillFormPage({ authFetch }) {
  const { id } = useParams();
  const [form, setForm] = useState(null);
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const fetchForm = async () => {
      try {
        const response = await authFetch(`/forms/${id}`);
        if (!response.ok) throw new Error("Could not find the form requested.");
        const data = await response.json();
        setForm(data);
        
        // Initialize fields
        const initialAnswers = {};
        data.fields.forEach(field => {
          initialAnswers[field.name] = "";
        });
        setAnswers(initialAnswers);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchForm();
  }, [id]);

  const handleChange = (fieldName, val) => {
    setAnswers(prev => ({
      ...prev,
      [fieldName]: val
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);

    try {
      const response = await authFetch(`/forms/${id}/submit`, {
        method: "POST",
        body: JSON.stringify({ answers })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Submission failed.");
      }

      setSuccess("Your response has been submitted successfully!");
      setTimeout(() => navigate("/forms"), 2000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="page-container center-box">
        <div style={{ color: 'var(--text-secondary)' }}>Loading form specifications...</div>
      </div>
    );
  }

  if (error && !form) {
    return (
      <div className="page-container">
        <div className="glass-panel" style={{ padding: '30px', textAlign: 'center' }}>
          <h2 style={{ color: 'var(--color-red)', marginBottom: '15px' }}>Error Loading Form</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>{error}</p>
          <Link to="/forms" className="btn btn-primary">Return to List</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container" style={{ maxWidth: '700px' }}>
      <div style={{ marginBottom: '35px' }}>
        <Link to="/forms" style={{ color: 'var(--color-teal)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.95rem', marginBottom: '15px' }}>
          ← Back to available forms
        </Link>
        <h1 style={{ fontSize: '2.5rem', fontWeight: '800', background: 'var(--gradient-accent)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          {form.title}
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '5px' }}>
          {form.description || "Please answer the questions below."}
        </p>
      </div>

      <div className="glass-panel" style={{ padding: '40px' }}>
        {error && (
          <div style={{
            padding: '12px',
            background: 'rgba(255, 51, 102, 0.1)',
            border: '1px solid rgba(255, 51, 102, 0.3)',
            borderRadius: '8px',
            color: 'var(--color-red)',
            marginBottom: '20px',
            fontSize: '0.9rem',
            textAlign: 'center'
          }}>
            {error}
          </div>
        )}

        {success && (
          <div style={{
            padding: '12px',
            background: 'rgba(0, 255, 135, 0.1)',
            border: '1px solid rgba(0, 255, 135, 0.3)',
            borderRadius: '8px',
            color: 'var(--color-green)',
            marginBottom: '20px',
            fontSize: '0.9rem',
            textAlign: 'center'
          }}>
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {form.fields.map(field => (
            <div key={field.id} className="input-group">
              <label className="input-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{field.name}</span>
                {field.required && <span style={{ color: 'var(--color-red)' }}>* Required</span>}
              </label>
              <input 
                type={field.type === 'number' ? 'number' : field.type === 'email' ? 'email' : 'text'}
                className="input-field"
                placeholder={`Enter your ${field.name.toLowerCase()}`}
                value={answers[field.name] || ""}
                onChange={(e) => handleChange(field.name, e.target.value)}
                required={field.required}
              />
            </div>
          ))}

          <button 
            type="submit" 
            className={`btn btn-primary ${submitting ? 'btn-disabled' : ''}`}
            style={{ width: '100%', marginTop: '20px' }}
            disabled={submitting}
          >
            {submitting ? "Submitting response..." : "Submit Response"}
          </button>
        </form>
      </div>
    </div>
  );
}

// --- 5. Admin Dashboard Page Component ---
function AdminDashboardPage({ authFetch }) {
  const [activeTab, setActiveTab] = useState("forms"); // forms, approvals, blocked, responses
  const [forms, setForms] = useState([]);
  const [requests, setRequests] = useState([]);
  const [blocked, setBlocked] = useState([]);
  const [responses, setResponses] = useState({}); // formId -> responses list
  const [selectedFormId, setSelectedFormId] = useState(null); // for responses viewing
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  
  // Modals for editing submitted response by Admin
  const [editingResponse, setEditingResponse] = useState(null); // stores Response Object to edit
  const [editingAnswers, setEditingAnswers] = useState({}); // editable inputs

  const navigate = useNavigate();

  const loadDashboardData = async () => {
    setLoading(true);
    setActionError("");
    setActionSuccess("");
    try {
      // 1. Load Forms
      const formsResp = await authFetch("/forms");
      if (formsResp.ok) {
        const formsData = await formsResp.json();
        setForms(formsData);
      }

      // 2. Load Pending Admin Requests
      const reqsResp = await authFetch("/admin/requests");
      if (reqsResp.ok) {
        const reqsData = await reqsResp.json();
        setRequests(reqsData);
      }

      // 3. Load Blocked Admins
      const blockedResp = await authFetch("/admin/blocked");
      if (blockedResp.ok) {
        const blockedData = await blockedResp.json();
        setBlocked(blockedData);
      }
    } catch (err) {
      setActionError("Error loading dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const handleApproveAdmin = async (reqId) => {
    setActionError("");
    setActionSuccess("");
    try {
      const resp = await authFetch(`/admin/requests/${reqId}/approve`, { method: "POST" });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || "Approval failed.");
      
      setActionSuccess("Admin request approved successfully!");
      loadDashboardData();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleRejectAdmin = async (reqId) => {
    setActionError("");
    setActionSuccess("");
    try {
      const resp = await authFetch(`/admin/requests/${reqId}/reject`, { method: "POST" });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || "Rejection failed.");
      
      setActionSuccess("Admin request rejected. User is blocked from applying as admin.");
      loadDashboardData();
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleDeleteForm = async (formId) => {
    if (!window.confirm("Are you sure you want to delete this form? This will remove all associated responses.")) return;
    
    setActionError("");
    setActionSuccess("");
    try {
      const resp = await authFetch(`/forms/${formId}`, { method: "DELETE" });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || "Delete failed.");

      setActionSuccess("Form deleted successfully.");
      loadDashboardData();
      if (selectedFormId === formId) {
        setSelectedFormId(null);
      }
    } catch (err) {
      setActionError(err.message);
    }
  };

  const viewResponses = async (formId) => {
    setSelectedFormId(formId);
    setActionError("");
    try {
      const resp = await authFetch(`/forms/${formId}/responses`);
      if (!resp.ok) throw new Error("Could not load responses for form.");
      const data = await resp.json();
      setResponses(prev => ({
        ...prev,
        [formId]: data
      }));
      setActiveTab("responses");
    } catch (err) {
      setActionError(err.message);
    }
  };

  // --- Response Editing CRUD ---
  const startEditResponse = (resp) => {
    setEditingResponse(resp);
    setEditingAnswers({ ...resp.answers });
  };

  const handleEditResponseSubmit = async (e) => {
    e.preventDefault();
    setActionError("");
    setActionSuccess("");
    try {
      const resp = await authFetch(`/forms/responses/${editingResponse.id}`, {
        method: "PUT",
        body: JSON.stringify({ answers: editingAnswers })
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || "Failed to update response.");

      setActionSuccess("Response updated successfully!");
      setEditingResponse(null);
      // Reload responses
      viewResponses(selectedFormId);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleDeleteResponse = async (respId) => {
    if (!window.confirm("Are you sure you want to delete this user response?")) return;
    setActionError("");
    setActionSuccess("");
    try {
      const resp = await authFetch(`/forms/responses/${respId}`, { method: "DELETE" });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.detail || "Delete failed.");

      setActionSuccess("Response deleted successfully.");
      viewResponses(selectedFormId);
    } catch (err) {
      setActionError(err.message);
    }
  };

  return (
    <div className="page-container">
      <header style={{ marginBottom: '40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', fontWeight: '800', background: 'var(--gradient-accent)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Admin Management Portal
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '5px' }}>
            Approve admins, edit/delete forms, and manage user submissions.
          </p>
        </div>
        <Link to="/admin/create" className="btn btn-primary">
          + Create New Form
        </Link>
      </header>

      {actionError && (
        <div style={{ padding: '12px', background: 'rgba(255, 51, 102, 0.1)', border: '1px solid rgba(255, 51, 102, 0.3)', borderRadius: '8px', color: 'var(--color-red)', marginBottom: '20px', textAlign: 'center' }}>
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div style={{ padding: '12px', background: 'rgba(0, 255, 135, 0.1)', border: '1px solid rgba(0, 255, 135, 0.3)', borderRadius: '8px', color: 'var(--color-green)', marginBottom: '20px', textAlign: 'center' }}>
          {actionSuccess}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '15px', borderBottom: '1px solid var(--border-glass)', paddingBottom: '15px', marginBottom: '30px' }}>
        <button 
          onClick={() => setActiveTab("forms")} 
          className={`btn ${activeTab === 'forms' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '8px 20px', fontSize: '0.9rem' }}
        >
          Form List ({forms.length})
        </button>
        <button 
          onClick={() => setActiveTab("approvals")} 
          className={`btn ${activeTab === 'approvals' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '8px 20px', fontSize: '0.9rem' }}
        >
          Admin Requests ({requests.length})
        </button>
        <button 
          onClick={() => setActiveTab("blocked")} 
          className={`btn ${activeTab === 'blocked' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '8px 20px', fontSize: '0.9rem' }}
        >
          Blocked Emails ({blocked.length})
        </button>
        {selectedFormId && (
          <button 
            onClick={() => setActiveTab("responses")} 
            className={`btn ${activeTab === 'responses' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '8px 20px', fontSize: '0.9rem' }}
          >
            Response Viewer (Form #{selectedFormId})
          </button>
        )}
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px', color: 'var(--text-secondary)' }}>
          Loading dashboard specifications...
        </div>
      ) : (
        <>
          {/* TAB 1: forms list */}
          {activeTab === "forms" && (
            <div className="glass-panel" style={{ padding: '30px' }}>
              <h3 style={{ marginBottom: '20px', fontSize: '1.4rem' }}>All Created Forms</h3>
              {forms.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }}>No forms available. Create one to get started!</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-glass)' }}>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Form ID</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Title</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Description</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Fields</th>
                        <th style={{ padding: '12px', textAlign: 'center', color: 'var(--text-secondary)' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {forms.map(form => (
                        <tr key={form.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding: '15px 12px' }}>#{form.id}</td>
                          <td style={{ padding: '15px 12px', fontWeight: '600' }}>{form.title}</td>
                          <td style={{ padding: '15px 12px', color: 'var(--text-secondary)', maxWidth: '250px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {form.description || "-"}
                          </td>
                          <td style={{ padding: '15px 12px' }}>
                            <span className="badge badge-teal">{form.fields.length} fields</span>
                          </td>
                          <td style={{ padding: '15px 12px', display: 'flex', justifyContent: 'center', gap: '10px' }}>
                            <button onClick={() => viewResponses(form.id)} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                              Responses
                            </button>
                            <Link to={`/admin/edit/${form.id}`} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem', textDecoration: 'none' }}>
                              Edit
                            </Link>
                            <button onClick={() => handleDeleteForm(form.id)} className="btn btn-danger" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: approvals requests */}
          {activeTab === "approvals" && (
            <div className="glass-panel" style={{ padding: '30px' }}>
              <h3 style={{ marginBottom: '20px', fontSize: '1.4rem' }}>Pending Admin Registrations</h3>
              {requests.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }}>No pending admin approval requests.</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-glass)' }}>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Name</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Email</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Requested Date</th>
                        <th style={{ padding: '12px', textAlign: 'center', color: 'var(--text-secondary)' }}>Decisions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {requests.map(req => (
                        <tr key={req.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding: '15px 12px', fontWeight: '600' }}>{req.name}</td>
                          <td style={{ padding: '15px 12px' }}>{req.email}</td>
                          <td style={{ padding: '15px 12px', color: 'var(--text-muted)' }}>
                            {new Date(req.requested_at).toLocaleDateString()}
                          </td>
                          <td style={{ padding: '15px 12px', display: 'flex', justifyContent: 'center', gap: '10px' }}>
                            <button onClick={() => handleApproveAdmin(req.id)} className="btn btn-primary" style={{ padding: '6px 14px', fontSize: '0.8rem', background: 'var(--color-green)', boxShadow: 'none' }}>
                              Allow
                            </button>
                            <button onClick={() => handleRejectAdmin(req.id)} className="btn btn-danger" style={{ padding: '6px 14px', fontSize: '0.8rem' }}>
                              Reject
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: blocked emails */}
          {activeTab === "blocked" && (
            <div className="glass-panel" style={{ padding: '30px' }}>
              <h3 style={{ marginBottom: '20px', fontSize: '1.4rem' }}>Blocked Admin Accounts</h3>
              <p style={{ color: 'var(--text-secondary)', marginBottom: '20px', fontSize: '0.95rem' }}>
                These emails are barred from becoming Admins (due to rejected requests) but can register/login as standard Users.
              </p>
              {blocked.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }}>No emails blocked yet.</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-glass)' }}>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>ID</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Blocked Email</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Blocked On</th>
                      </tr>
                    </thead>
                    <tbody>
                      {blocked.map(b => (
                        <tr key={b.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding: '15px 12px' }}>#{b.id}</td>
                          <td style={{ padding: '15px 12px', fontWeight: '500', color: 'var(--color-red)' }}>{b.email}</td>
                          <td style={{ padding: '15px 12px', color: 'var(--text-muted)' }}>
                            {new Date(b.blocked_at).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: responses viewer */}
          {activeTab === "responses" && selectedFormId && (
            <div className="glass-panel" style={{ padding: '30px' }}>
              <h3 style={{ marginBottom: '20px', fontSize: '1.4rem' }}>
                Submitted Responses for Form #{selectedFormId}
              </h3>
              
              {!responses[selectedFormId] || responses[selectedFormId].length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }}>No responses submitted for this form yet.</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-glass)' }}>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Submitted By</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Email</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Form Responses / Answers</th>
                        <th style={{ padding: '12px', color: 'var(--text-secondary)' }}>Submitted On</th>
                        <th style={{ padding: '12px', textAlign: 'center', color: 'var(--text-secondary)' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {responses[selectedFormId].map(resp => (
                        <tr key={resp.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding: '15px 12px', fontWeight: '600' }}>{resp.user.name}</td>
                          <td style={{ padding: '15px 12px' }}>{resp.user.email}</td>
                          <td style={{ padding: '15px 12px' }}>
                            <div style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '4px',
                              background: 'rgba(0,0,0,0.2)',
                              padding: '10px',
                              borderRadius: '8px',
                              fontSize: '0.9rem'
                            }}>
                              {Object.entries(resp.answers).map(([field, val]) => (
                                <div key={field}>
                                  <strong style={{ color: 'var(--text-secondary)' }}>{field}:</strong>{" "}
                                  <span style={{ color: 'var(--text-primary)' }}>{val !== "" ? String(val) : <em>empty</em>}</span>
                                </div>
                              ))}
                            </div>
                          </td>
                          <td style={{ padding: '15px 12px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            {new Date(resp.submitted_at).toLocaleString()}
                          </td>
                          <td style={{ padding: '15px 12px', display: 'flex', justifyContent: 'center', gap: '10px' }}>
                            <button onClick={() => startEditResponse(resp)} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                              Edit (CRUD)
                            </button>
                            <button onClick={() => handleDeleteResponse(resp.id)} className="btn btn-danger" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Editing Response Modal Overlay */}
              {editingResponse && (
                <div style={{
                  position: 'fixed',
                  top: 0, left: 0, right: 0, bottom: 0,
                  background: 'rgba(0,0,0,0.7)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 200
                }}>
                  <div className="glass-panel" style={{ padding: '30px', width: '90%', maxWidth: '500px' }}>
                    <h3 style={{ marginBottom: '10px' }}>Edit Response (Admin CRUD)</h3>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '20px', fontSize: '0.9rem' }}>
                      Modifying answers for: {editingResponse.user.name} ({editingResponse.user.email})
                    </p>
                    <form onSubmit={handleEditResponseSubmit}>
                      {Object.keys(editingResponse.answers).map(fieldName => (
                        <div className="input-group" key={fieldName}>
                          <label className="input-label">{fieldName}</label>
                          <input 
                            type="text"
                            className="input-field"
                            value={editingAnswers[fieldName] || ""}
                            onChange={(e) => setEditingAnswers(prev => ({ ...prev, [fieldName]: e.target.value }))}
                          />
                        </div>
                      ))}
                      <div style={{ display: 'flex', gap: '10px', marginTop: '20px', justifyContent: 'flex-end' }}>
                        <button type="button" onClick={() => setEditingResponse(null)} className="btn btn-secondary">
                          Cancel
                        </button>
                        <button type="submit" className="btn btn-primary">
                          Save Changes
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// --- 6. Create Form Page Component ---
function CreateFormPage({ authFetch }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState([{ name: "", type: "text", required: false }]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleAddField = () => {
    setFields(prev => [...prev, { name: "", type: "text", required: false }]);
  };

  const handleRemoveField = (index) => {
    if (fields.length <= 1) {
      setError("A form must contain at least one field.");
      return;
    }
    setFields(prev => prev.filter((_, i) => i !== index));
  };

  const handleFieldChange = (index, property, val) => {
    setError("");
    setFields(prev => {
      const updated = [...prev];
      updated[index][property] = val;
      return updated;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    // Validate field names are not empty
    const invalidFields = fields.some(f => f.name.trim() === "");
    if (invalidFields) {
      setError("All fields must have a field name.");
      return;
    }

    setLoading(true);
    try {
      const response = await authFetch("/forms", {
        method: "POST",
        body: JSON.stringify({ title, description, fields })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not save the form.");
      }

      setSuccess("Form created successfully!");
      setTimeout(() => navigate("/admin"), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container" style={{ maxWidth: '800px' }}>
      <div style={{ marginBottom: '35px' }}>
        <Link to="/admin" style={{ color: 'var(--color-teal)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.95rem', marginBottom: '15px' }}>
          ← Back to admin dashboard
        </Link>
        <h1 style={{ fontSize: '2.5rem', fontWeight: '800', background: 'var(--gradient-accent)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          Create Custom Form
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '5px' }}>
          Design new dynamic questionnaire fields for users.
        </p>
      </div>

      <div className="glass-panel" style={{ padding: '40px' }}>
        {error && (
          <div style={{ padding: '12px', background: 'rgba(255, 51, 102, 0.1)', border: '1px solid rgba(255, 51, 102, 0.3)', borderRadius: '8px', color: 'var(--color-red)', marginBottom: '20px', textAlign: 'center' }}>
            {error}
          </div>
        )}

        {success && (
          <div style={{ padding: '12px', background: 'rgba(0, 255, 135, 0.1)', border: '1px solid rgba(0, 255, 135, 0.3)', borderRadius: '8px', color: 'var(--color-green)', marginBottom: '20px', textAlign: 'center' }}>
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label">Form Title <span style={{ color: 'var(--color-red)' }}>*</span></label>
            <input 
              type="text" 
              className="input-field" 
              placeholder="e.g., Customer Satisfaction Survey"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required 
            />
          </div>

          <div className="input-group" style={{ marginBottom: '30px' }}>
            <label className="input-label">Form Description</label>
            <textarea 
              className="input-field" 
              style={{ minHeight: '80px', resize: 'vertical' }}
              placeholder="Provide context or instructions for respondents..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: '20px', borderBottom: '1px solid var(--border-glass)', paddingBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.2rem' }}>Dynamic Fields Specifications</h3>
            <button type="button" onClick={handleAddField} className="btn btn-secondary" style={{ padding: '6px 14px', fontSize: '0.85rem' }}>
              + Add Field
            </button>
          </div>

          {fields.map((field, idx) => (
            <div key={idx} style={{
              display: 'grid',
              gridTemplateColumns: '1.5fr 1fr auto auto',
              alignItems: 'end',
              gap: '15px',
              marginBottom: '20px',
              padding: '15px',
              background: 'rgba(255,255,255,0.02)',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.03)'
            }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Field Name</label>
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="e.g. Contact No"
                  value={field.name}
                  onChange={(e) => handleFieldChange(idx, "name", e.target.value)}
                  required
                />
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Field Type</label>
                <select 
                  className="input-field"
                  value={field.type}
                  onChange={(e) => handleFieldChange(idx, "type", e.target.value)}
                  required
                >
                  <option value="text">Text Input</option>
                  <option value="number">Number Input</option>
                  <option value="email">Email Input</option>
                </select>
              </div>

              <div className="input-group" style={{ marginBottom: 0, flexDirection: 'row', alignItems: 'center', gap: '8px', paddingBottom: '12px' }}>
                <input 
                  type="checkbox" 
                  id={`req-${idx}`}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  checked={field.required}
                  onChange={(e) => handleFieldChange(idx, "required", e.target.checked)}
                />
                <label htmlFor={`req-${idx}`} style={{ cursor: 'pointer', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  Required
                </label>
              </div>

              <button 
                type="button" 
                onClick={() => handleRemoveField(idx)} 
                className="btn btn-danger" 
                style={{ padding: '12px', borderRadius: '10px', width: '45px', height: '45px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                ✕
              </button>
            </div>
          ))}

          <button 
            type="submit" 
            className={`btn btn-primary ${loading ? 'btn-disabled' : ''}`}
            style={{ width: '100%', marginTop: '30px' }}
            disabled={loading}
          >
            {loading ? "Creating Form..." : "Create and Save Form"}
          </button>
        </form>
      </div>
    </div>
  );
}

// --- 7. Edit Form Page Component ---
function EditFormPage({ authFetch }) {
  const { id } = useParams();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fields, setFields] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchFormDetails = async () => {
      try {
        const response = await authFetch(`/forms/${id}`);
        if (!response.ok) throw new Error("Could not fetch form specifications.");
        const data = await response.json();
        
        setTitle(data.title);
        setDescription(data.description || "");
        setFields(data.fields.map(f => ({
          name: f.name,
          type: f.type,
          required: f.required
        })));
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchFormDetails();
  }, [id]);

  const handleAddField = () => {
    setFields(prev => [...prev, { name: "", type: "text", required: false }]);
  };

  const handleRemoveField = (index) => {
    if (fields.length <= 1) {
      setError("A form must contain at least one field.");
      return;
    }
    setFields(prev => prev.filter((_, i) => i !== index));
  };

  const handleFieldChange = (index, property, val) => {
    setError("");
    setFields(prev => {
      const updated = [...prev];
      updated[index][property] = val;
      return updated;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    // Validate fields
    const invalidFields = fields.some(f => f.name.trim() === "");
    if (invalidFields) {
      setError("All fields must have a field name.");
      return;
    }

    setSaving(true);
    try {
      const response = await authFetch(`/forms/${id}`, {
        method: "PUT",
        body: JSON.stringify({ title, description, fields })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not update form details.");
      }

      setSuccess("Form specifications updated successfully!");
      setTimeout(() => navigate("/admin"), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-container center-box">
        <div style={{ color: 'var(--text-secondary)' }}>Loading form definitions for editing...</div>
      </div>
    );
  }

  return (
    <div className="page-container" style={{ maxWidth: '800px' }}>
      <div style={{ marginBottom: '35px' }}>
        <Link to="/admin" style={{ color: 'var(--color-teal)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.95rem', marginBottom: '15px' }}>
          ← Back to admin dashboard
        </Link>
        <h1 style={{ fontSize: '2.5rem', fontWeight: '800', background: 'var(--gradient-accent)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          Edit Form specifications
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '5px' }}>
          Update fields or settings for: <strong style={{ color: 'var(--text-primary)' }}>{title}</strong>.
        </p>
      </div>

      <div className="glass-panel" style={{ padding: '40px' }}>
        {error && (
          <div style={{ padding: '12px', background: 'rgba(255, 51, 102, 0.1)', border: '1px solid rgba(255, 51, 102, 0.3)', borderRadius: '8px', color: 'var(--color-red)', marginBottom: '20px', textAlign: 'center' }}>
            {error}
          </div>
        )}

        {success && (
          <div style={{ padding: '12px', background: 'rgba(0, 255, 135, 0.1)', border: '1px solid rgba(0, 255, 135, 0.3)', borderRadius: '8px', color: 'var(--color-green)', marginBottom: '20px', textAlign: 'center' }}>
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label className="input-label">Form Title <span style={{ color: 'var(--color-red)' }}>*</span></label>
            <input 
              type="text" 
              className="input-field" 
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required 
            />
          </div>

          <div className="input-group" style={{ marginBottom: '30px' }}>
            <label className="input-label">Form Description</label>
            <textarea 
              className="input-field" 
              style={{ minHeight: '80px', resize: 'vertical' }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: '20px', borderBottom: '1px solid var(--border-glass)', paddingBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.2rem' }}>Dynamic Fields Specifications</h3>
            <button type="button" onClick={handleAddField} className="btn btn-secondary" style={{ padding: '6px 14px', fontSize: '0.85rem' }}>
              + Add Field
            </button>
          </div>

          {fields.map((field, idx) => (
            <div key={idx} style={{
              display: 'grid',
              gridTemplateColumns: '1.5fr 1fr auto auto',
              alignItems: 'end',
              gap: '15px',
              marginBottom: '20px',
              padding: '15px',
              background: 'rgba(255,255,255,0.02)',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.03)'
            }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Field Name</label>
                <input 
                  type="text" 
                  className="input-field" 
                  value={field.name}
                  onChange={(e) => handleFieldChange(idx, "name", e.target.value)}
                  required
                />
              </div>

              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Field Type</label>
                <select 
                  className="input-field"
                  value={field.type}
                  onChange={(e) => handleFieldChange(idx, "type", e.target.value)}
                  required
                >
                  <option value="text">Text Input</option>
                  <option value="number">Number Input</option>
                  <option value="email">Email Input</option>
                </select>
              </div>

              <div className="input-group" style={{ marginBottom: 0, flexDirection: 'row', alignItems: 'center', gap: '8px', paddingBottom: '12px' }}>
                <input 
                  type="checkbox" 
                  id={`req-${idx}`}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  checked={field.required}
                  onChange={(e) => handleFieldChange(idx, "required", e.target.checked)}
                />
                <label htmlFor={`req-${idx}`} style={{ cursor: 'pointer', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  Required
                </label>
              </div>

              <button 
                type="button" 
                onClick={() => handleRemoveField(idx)} 
                className="btn btn-danger" 
                style={{ padding: '12px', borderRadius: '10px', width: '45px', height: '45px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              >
                ✕
              </button>
            </div>
          ))}

          <button 
            type="submit" 
            className={`btn btn-primary ${saving ? 'btn-disabled' : ''}`}
            style={{ width: '100%', marginTop: '30px' }}
            disabled={saving}
          >
            {saving ? "Saving Changes..." : "Save changes"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default App;
