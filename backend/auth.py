"""
Radoss Nexus authentication module.

- SQLite-backed users and server-side sessions.
- PBKDF2-HMAC-SHA256 password hashing.
- HttpOnly session cookie; only a SHA-256 token hash is stored in SQLite.
- Admin/staff route permissions enforced by backend middleware.
"""
import hashlib
import hmac
import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

SESSION_COOKIE = "radoss_nexus_session"
SESSION_DAYS = int(os.getenv("RADOS_NEXUS_SESSION_DAYS", "30"))
COOKIE_SECURE = os.getenv("RADOS_NEXUS_COOKIE_SECURE", "false").lower() == "true"
PBKDF2_ROUNDS = 310_000


def _now():
    return datetime.now(timezone.utc)


def _db(db_path):
    con = sqlite3.connect(db_path, timeout=15)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def _password_hash(password: str, salt: Optional[bytes] = None):
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PBKDF2_ROUNDS
    )
    return salt.hex(), digest.hex()


def _verify_password(password: str, salt_hex: str, hash_hex: str):
    try:
        _, candidate = _password_hash(password, bytes.fromhex(salt_hex))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(candidate, hash_hex)


def _token_hash(token: str):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def initialize_auth_tables(db_path: str):
    """Create auth tables without modifying existing ERP tables or records."""
    with _db(db_path) as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                full_name TEXT NOT NULL,
                password_salt TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('admin', 'staff')),
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            )
        """)
        con.execute("""
            CREATE TABLE IF NOT EXISTS auth_sessions (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                last_seen_at TEXT NOT NULL,
                revoked_at TEXT,
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        """)
        con.execute(
            "CREATE INDEX IF NOT EXISTS idx_auth_sessions_token "
            "ON auth_sessions(token_hash)"
        )
        con.execute(
            "CREATE INDEX IF NOT EXISTS idx_auth_sessions_user "
            "ON auth_sessions(user_id)"
        )
        con.commit()


def create_initial_admin(db_path: str, username: str, password: str, full_name: str):
    """One-time helper; call from a local setup script, never from a public route."""
    username = username.strip()
    full_name = full_name.strip() or username
    if len(username) < 3:
        raise ValueError("Admin username must contain at least 3 characters.")
    if len(password) < 12:
        raise ValueError("Admin password must contain at least 12 characters.")

    salt, digest = _password_hash(password)
    with _db(db_path) as con:
        existing = con.execute(
            "SELECT id FROM users WHERE username = ? COLLATE NOCASE", (username,)
        ).fetchone()
        if existing:
            raise ValueError("That username already exists.")
        con.execute("""
            INSERT INTO users
            (id, username, full_name, password_salt, password_hash, role, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, 'admin', 1, ?)
        """, (
            secrets.token_hex(16), username, full_name, salt, digest, _now().isoformat()
        ))
        con.commit()


def _public_user(row):
    return {
        "id": row["id"],
        "username": row["username"],
        "full_name": row["full_name"],
        "role": row["role"],
    }


def _user_for_token(db_path: str, token: str):
    token_digest = _token_hash(token)
    now = _now().isoformat()
    with _db(db_path) as con:
        row = con.execute("""
            SELECT u.id, u.username, u.full_name, u.role, u.is_active,
                   s.id AS session_id
            FROM auth_sessions AS s
            JOIN users AS u ON u.id = s.user_id
            WHERE s.token_hash = ?
              AND s.revoked_at IS NULL
              AND s.expires_at > ?
        """, (token_digest, now)).fetchone()

        if not row or not row["is_active"]:
            return None

        con.execute(
            "UPDATE auth_sessions SET last_seen_at = ? WHERE id = ?",
            (now, row["session_id"]),
        )
        con.commit()
        return _public_user(row)


class LoginBody(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=256)


class CreateStaffBody(BaseModel):
    username: str = Field(
        min_length=3, max_length=80, pattern=r"^[A-Za-z0-9_.-]+$"
    )
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=12, max_length=256)


def build_auth_router(db_path: str):
    router = APIRouter(prefix="/api/auth", tags=["Authentication"])

    @router.post("/login")
    def login(data: LoginBody, response: Response):
        with _db(db_path) as con:
            user = con.execute(
                "SELECT * FROM users WHERE username = ? COLLATE NOCASE",
                (data.username.strip(),),
            ).fetchone()

        if (
            not user
            or not user["is_active"]
            or not _verify_password(
                data.password, user["password_salt"], user["password_hash"]
            )
        ):
            # Same response for unknown user and wrong password.
            raise HTTPException(status_code=401, detail="Invalid username or password.")

        token = secrets.token_urlsafe(48)
        now = _now()
        expires = now + timedelta(days=SESSION_DAYS)

        with _db(db_path) as con:
            con.execute("""
                INSERT INTO auth_sessions
                (id, user_id, token_hash, expires_at, created_at, last_seen_at)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                secrets.token_hex(16), user["id"], _token_hash(token),
                expires.isoformat(), now.isoformat(), now.isoformat()
            ))
            con.commit()

        response.set_cookie(
            key=SESSION_COOKIE,
            value=token,
            httponly=True,
            secure=COOKIE_SECURE,
            samesite="lax",
            max_age=SESSION_DAYS * 24 * 60 * 60,
            path="/",
        )
        return {
            "success": True,
            "user": _public_user(user),
            "expires_at": expires.isoformat(),
        }

    @router.get("/me")
    def me(request: Request):
        user = getattr(request.state, "user", None)
        if not user:
            raise HTTPException(status_code=401, detail="Authentication required.")
        return {"success": True, "user": user}

    @router.post("/logout")
    def logout(request: Request, response: Response):
        token = request.cookies.get(SESSION_COOKIE)
        if token:
            with _db(db_path) as con:
                con.execute("""
                    UPDATE auth_sessions
                    SET revoked_at = ?
                    WHERE token_hash = ? AND revoked_at IS NULL
                """, (_now().isoformat(), _token_hash(token)))
                con.commit()

        response.delete_cookie(
            SESSION_COOKIE, path="/", httponly=True,
            secure=COOKIE_SECURE, samesite="lax"
        )
        return {"success": True, "message": "Logged out."}

    @router.post("/staff")
    def create_staff(data: CreateStaffBody, request: Request):
        user = getattr(request.state, "user", None)
        if not user or user["role"] != "admin":
            raise HTTPException(status_code=403, detail="Admin access required.")

        salt, digest = _password_hash(data.password)
        user_id = secrets.token_hex(16)
        try:
            with _db(db_path) as con:
                con.execute("""
                    INSERT INTO users
                    (id, username, full_name, password_salt, password_hash,
                     role, is_active, created_at)
                    VALUES (?, ?, ?, ?, ?, 'staff', 1, ?)
                """, (
                    user_id, data.username.strip(), data.full_name.strip(),
                    salt, digest, _now().isoformat()
                ))
                con.commit()
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="Username already exists.")

        return {
            "success": True,
            "user": {
                "id": user_id,
                "username": data.username.strip(),
                "full_name": data.full_name.strip(),
                "role": "staff",
            },
        }

    return router


class AuthenticationMiddleware(BaseHTTPMiddleware):
    """
    Protect every /api route by default.
    Staff can use operational/design features but cannot access financial data
    or modify master records. Admin-only routes are checked server-side.
    """

    PUBLIC_PATHS = {
        "/", "/health", "/docs", "/openapi.json", "/redoc",
        "/api/auth/login",
    }

    ADMIN_ONLY_EXACT = {
        "/api/ai/insights",
        "/api/ai/quotation-intelligence",
    }

    ADMIN_ONLY_PREFIXES = (
        "/api/quotations",
        "/api/offers",
        # Until per-user chat ownership is added, keep chat history private to admins.
        "/api/chats",
    )

    STAFF_READ_ONLY_PREFIXES = (
        "/api/projects",
        "/api/products",
        "/api/customers",
    )

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        method = request.method.upper()

        if method == "OPTIONS" or path in self.PUBLIC_PATHS:
            return await call_next(request)

        if not path.startswith("/api/"):
            return await call_next(request)

        token = request.cookies.get(SESSION_COOKIE)
        user = _user_for_token(self.db_path, token) if token else None
        if not user:
            return JSONResponse(
                status_code=401,
                content={"detail": "Please log in to continue."},
            )

        request.state.user = user
        role = user["role"]

        admin_only = (
            path in self.ADMIN_ONLY_EXACT
            or any(path.startswith(prefix) for prefix in self.ADMIN_ONLY_PREFIXES)
            or path == "/api/auth/staff"
        )
        if admin_only and role != "admin":
            return JSONResponse(
                status_code=403,
                content={"detail": "Admin permission required."},
            )

        if role == "staff" and method not in {"GET", "HEAD"}:
            if any(path.startswith(prefix) for prefix in self.STAFF_READ_ONLY_PREFIXES):
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Staff accounts cannot modify master records."},
                )

        return await call_next(request)

    def __init__(self, app, db_path: str):
        super().__init__(app)
        self.db_path = db_path
