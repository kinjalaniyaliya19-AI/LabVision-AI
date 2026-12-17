
import os
import json
import sqlite3
import uuid
from ai_features import create_ai_router
from datetime import datetime
from pathlib import Path
from typing import Any

import ollama
from pydantic import BaseModel, Field
from ai_engine import analyze_pdf

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from offer_engine import create_offer_workbook, create_custom_offer_workbook
from auth import AuthenticationMiddleware, build_auth_router, initialize_auth_tables


# --------------------------------------------------
# PATHS AND CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR = BASE_DIR / "uploads"
OFFER_DIR = DATA_DIR / "generated_offers"
DB_PATH = DATA_DIR / "labcare.db"

DATA_DIR.mkdir(exist_ok=True)
UPLOAD_DIR.mkdir(exist_ok=True)
OFFER_DIR.mkdir(exist_ok=True)

MAX_UPLOAD_SIZE = 25 * 1024 * 1024
OLLAMA_MODEL = "qwen2.5:1.5b"
MAX_CHAT_HISTORY = 20

ALLOWED_EXTENSIONS = {
    ".pdf", ".dwg", ".dxf",
    ".xlsx", ".xls", ".csv",
    ".jpg", ".jpeg", ".png"
}


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class ChatMessageRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=10000)


class ChatRenameRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=100)


# --------------------------------------------------
# FASTAPI APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="LabVision AI",
    description="AI-Powered Laboratory Furniture Design Analysis & ERP Automation System",
    version="2.2.0"
)
app.include_router(create_ai_router(DB_PATH))
app.add_middleware(AuthenticationMiddleware, db_path=str(DB_PATH))
app.include_router(build_auth_router(str(DB_PATH)))

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    # Permit private office LAN addresses so phones/other PCs can use the shared server.
    allow_origin_regex=r"^https?://(?:localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2[0-9]|3[01])\.\d{1,3}\.\d{1,3})(?::\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# --------------------------------------------------
# DATABASE CONNECTION
# --------------------------------------------------

def get_connection():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():

    tables = [
        "projects",
        "products",
        "customers",
        "quotations"
    ]

    with get_connection() as connection:

        for table in tables:
            connection.execute(f"""
                CREATE TABLE IF NOT EXISTS {table} (
                    id TEXT PRIMARY KEY,
                    data TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
            """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS uploaded_files (
                id TEXT PRIMARY KEY,
                original_name TEXT NOT NULL,
                stored_name TEXT NOT NULL,
                file_type TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                uploaded_at TEXT NOT NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS chat_sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS chat_messages (
                id TEXT PRIMARY KEY,
                chat_id TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (chat_id) REFERENCES chat_sessions(id)
                    ON DELETE CASCADE
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_chat_messages_chat_id
            ON chat_messages(chat_id, created_at)
        """)

        # Complete PDF analysis history.
        connection.execute("""
            CREATE TABLE IF NOT EXISTS design_analyses (
                id TEXT PRIMARY KEY,
                file_id TEXT NOT NULL,
                file_name TEXT NOT NULL,
                project_type TEXT,
                result_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (file_id) REFERENCES uploaded_files(id)
            )
        """)

        # Individual furniture items extracted from PDF.
        connection.execute("""
            CREATE TABLE IF NOT EXISTS design_analysis_items (
                id TEXT PRIMARY KEY,
                analysis_id TEXT NOT NULL,
                furniture_name TEXT,
                width TEXT,
                height TEXT,
                depth TEXT,
                quantity TEXT,
                unit TEXT,
                material TEXT,
                confidence TEXT,
                item_json TEXT NOT NULL,
                FOREIGN KEY (analysis_id)
                    REFERENCES design_analyses(id)
                    ON DELETE CASCADE
            )
        """)

        connection.execute("""
            CREATE INDEX IF NOT EXISTS idx_analysis_items_analysis_id
            ON design_analysis_items(analysis_id)
        """)

        connection.commit()


initialize_database()

# Additive authentication tables; existing ERP records are preserved.
initialize_auth_tables(str(DB_PATH))


# --------------------------------------------------
# GENERIC DATABASE OPERATIONS
# --------------------------------------------------

VALID_TABLES = {
    "projects",
    "products",
    "customers",
    "quotations"
}


def validate_table(table: str):
    if table not in VALID_TABLES:
        raise HTTPException(status_code=404, detail="Invalid resource")


def serialize_record(row):
    record = json.loads(row["data"])
    record["id"] = row["id"]
    record["created_at"] = row["created_at"]
    record["updated_at"] = row["updated_at"]
    return record


def get_all_records(table: str):
    validate_table(table)

    with get_connection() as connection:
        rows = connection.execute(
            f"SELECT * FROM {table} ORDER BY created_at DESC"
        ).fetchall()

    return [serialize_record(row) for row in rows]


def get_record(table: str, record_id: str):
    validate_table(table)

    with get_connection() as connection:
        row = connection.execute(
            f"SELECT * FROM {table} WHERE id = ?",
            (record_id,)
        ).fetchone()

    if not row:
        raise HTTPException(
            status_code=404,
            detail=f"{table[:-1].capitalize()} not found"
        )

    return serialize_record(row)


def create_record(table: str, data: dict):
    validate_table(table)

    if not isinstance(data, dict) or not data:
        raise HTTPException(
            status_code=400,
            detail="Please provide valid record data"
        )

    record_id = str(uuid.uuid4())
    now = datetime.now().isoformat(timespec="seconds")

    data = data.copy()
    data.pop("id", None)
    data.pop("created_at", None)
    data.pop("updated_at", None)

    with get_connection() as connection:
        connection.execute(
            f"""
            INSERT INTO {table} (id, data, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (record_id, json.dumps(data), now, now)
        )
        connection.commit()

    return get_record(table, record_id)


def update_record(table: str, record_id: str, data: dict):
    validate_table(table)

    existing = get_record(table, record_id)

    if not isinstance(data, dict) or not data:
        raise HTTPException(
            status_code=400,
            detail="Please provide valid update data"
        )

    updated_data = {
        key: value
        for key, value in existing.items()
        if key not in {"id", "created_at", "updated_at"}
    }

    for key, value in data.items():
        if key not in {"id", "created_at", "updated_at"}:
            updated_data[key] = value

    now = datetime.now().isoformat(timespec="seconds")

    with get_connection() as connection:
        connection.execute(
            f"""
            UPDATE {table}
            SET data = ?, updated_at = ?
            WHERE id = ?
            """,
            (json.dumps(updated_data), now, record_id)
        )
        connection.commit()

    return get_record(table, record_id)


def delete_record(table: str, record_id: str):
    validate_table(table)
    get_record(table, record_id)

    with get_connection() as connection:
        connection.execute(
            f"DELETE FROM {table} WHERE id = ?",
            (record_id,)
        )
        connection.commit()

    return {
        "success": True,
        "message": "Record deleted successfully",
        "id": record_id
    }


# --------------------------------------------------
# CHAT DATABASE HELPERS
# --------------------------------------------------

def get_chat_session(chat_id: str):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM chat_sessions WHERE id = ?",
            (chat_id,)
        ).fetchone()

    if not row:
        raise HTTPException(status_code=404, detail="Chat not found")

    return dict(row)


def get_chat_messages(chat_id: str):
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT id, chat_id, role, content, created_at
            FROM chat_messages
            WHERE chat_id = ?
            ORDER BY created_at ASC, rowid ASC
            """,
            (chat_id,)
        ).fetchall()

    return [dict(row) for row in rows]


def save_chat_message(chat_id: str, role: str, content: str):
    message_id = str(uuid.uuid4())
    now = datetime.now().isoformat(timespec="seconds")

    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO chat_messages
            (id, chat_id, role, content, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (message_id, chat_id, role, content, now)
        )

        connection.execute(
            "UPDATE chat_sessions SET updated_at = ? WHERE id = ?",
            (now, chat_id)
        )

        connection.commit()

    return {
        "id": message_id,
        "chat_id": chat_id,
        "role": role,
        "content": content,
        "created_at": now
    }


# --------------------------------------------------
# CHATBOT SYSTEM PROMPT
# --------------------------------------------------

CHATBOT_SYSTEM_PROMPT = """
You are LabVision AI Assistant, an intelligent and helpful assistant inside
a laboratory furniture design and ERP application for LabCare Furniture.

You can help with:
- Laboratory furniture and equipment concepts.
- Furniture dimensions, quantities, materials and specifications.
- Design drawing analysis concepts and workflows.
- Inventory, stock, shortage and excess calculations.
- Quotations, pricing calculations and ERP workflows.
- General knowledge, programming and everyday questions.

Communication rules:
- Reply in the same language as the user. You may use Hindi, English or Hinglish.
- Keep answers clear, useful and easy to understand.
- Explain calculations step by step when needed.
- Never invent company inventory, prices, customer details or drawing measurements.
- If actual company data is not provided in the conversation, clearly say that it is not available.
- Do not claim that you have accessed or changed ERP records unless the application has actually provided that ability.
- If a question is unrelated to laboratory furniture, still answer helpfully when possible.
"""


# --------------------------------------------------
# HOME AND HEALTH
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "application": "LabVision AI",
        "status": "running",
        "message": "LabVision AI backend is connected"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "database": "connected",
        "database_path": str(DB_PATH)
    }


# --------------------------------------------------
# DASHBOARD STATISTICS
# --------------------------------------------------

@app.get("/api/dashboard/stats")
def dashboard_stats():

    with get_connection() as connection:

        stats = {}

        for table in VALID_TABLES:
            result = connection.execute(
                f"SELECT COUNT(*) AS total FROM {table}"
            ).fetchone()

            stats[table] = result["total"]

        file_result = connection.execute(
            "SELECT COUNT(*) AS total FROM uploaded_files"
        ).fetchone()

        stats["uploaded_files"] = file_result["total"]

        chat_result = connection.execute(
            "SELECT COUNT(*) AS total FROM chat_sessions"
        ).fetchone()

        stats["chat_sessions"] = chat_result["total"]

        analysis_result = connection.execute(
            "SELECT COUNT(*) AS total FROM design_analyses"
        ).fetchone()

        stats["design_analyses"] = analysis_result["total"]

    return {
        "success": True,
        "stats": stats
    }


# --------------------------------------------------
# PROJECTS API
# --------------------------------------------------

@app.get("/api/projects")
def list_projects():
    return get_all_records("projects")


@app.get("/api/projects/{record_id}")
def read_project(record_id: str):
    return get_record("projects", record_id)


@app.post("/api/projects")
def add_project(data: dict[str, Any]):
    return create_record("projects", data)


@app.put("/api/projects/{record_id}")
def edit_project(record_id: str, data: dict[str, Any]):
    return update_record("projects", record_id, data)


@app.delete("/api/projects/{record_id}")
def remove_project(record_id: str):
    return delete_record("projects", record_id)


# --------------------------------------------------
# PRODUCTS API
# --------------------------------------------------

@app.get("/api/products")
def list_products():
    return get_all_records("products")


@app.get("/api/products/{record_id}")
def read_product(record_id: str):
    return get_record("products", record_id)


@app.post("/api/products")
def add_product(data: dict[str, Any]):
    return create_record("products", data)


@app.put("/api/products/{record_id}")
def edit_product(record_id: str, data: dict[str, Any]):
    return update_record("products", record_id, data)


@app.delete("/api/products/{record_id}")
def remove_product(record_id: str):
    return delete_record("products", record_id)


# --------------------------------------------------
# CUSTOMERS API
# --------------------------------------------------

@app.get("/api/customers")
def list_customers():
    return get_all_records("customers")


@app.get("/api/customers/{record_id}")
def read_customer(record_id: str):
    return get_record("customers", record_id)


@app.post("/api/customers")
def add_customer(data: dict[str, Any]):
    return create_record("customers", data)


@app.put("/api/customers/{record_id}")
def edit_customer(record_id: str, data: dict[str, Any]):
    return update_record("customers", record_id, data)


@app.delete("/api/customers/{record_id}")
def remove_customer(record_id: str):
    return delete_record("customers", record_id)


# --------------------------------------------------
# QUOTATIONS API
# --------------------------------------------------

@app.get("/api/quotations")
def list_quotations():
    return get_all_records("quotations")


@app.get("/api/quotations/{record_id}")
def read_quotation(record_id: str):
    return get_record("quotations", record_id)


@app.post("/api/quotations")
def add_quotation(data: dict[str, Any]):
    return create_record("quotations", data)


@app.put("/api/quotations/{record_id}")
def edit_quotation(record_id: str, data: dict[str, Any]):
    return update_record("quotations", record_id, data)


@app.delete("/api/quotations/{record_id}")
def remove_quotation(record_id: str):
    return delete_record("quotations", record_id)


# --------------------------------------------------
# EXCEL OFFER API
# --------------------------------------------------

@app.get("/api/offers/new-excel")
def download_new_offer_excel():

    products = get_all_records("products")

    units = [
        "Nos", "Set", "Sq.ft", "R.ft",
        "Kg", "Meter", "Pair", "Lot"
    ]

    offer_number = f"OFR-{datetime.now().strftime('%Y%m%d-%H%M%S')}"
    output_path = OFFER_DIR / f"{offer_number}.xlsx"

    try:
        create_offer_workbook(
            output_path,
            products=products,
            units=units,
            offer_number=offer_number
        )

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not generate Excel offer: {exc}"
        )

    return FileResponse(
        path=output_path,
        filename=f"LabCare_{offer_number}.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )


def calculate_offer_total(offer_data: dict[str, Any]) -> float:
    """Calculate the quotation total from component quantities and rates."""
    subtotal = 0.0

    for item in offer_data.get("items", []):
        furniture_quantity = float(item.get("quantity") or 0)
        for component in item.get("components", []):
            component_quantity = float(component.get("quantity") or 0)
            component_rate = float(component.get("rate") or 0)
            subtotal += furniture_quantity * component_quantity * component_rate

    discount = max(float(offer_data.get("discount") or 0), 0.0)
    taxable_amount = max(subtotal - discount, 0.0)
    gst_percent = max(float(offer_data.get("gst_percent") or 0), 0.0)
    total = taxable_amount + (taxable_amount * gst_percent / 100)
    return round(total, 2)


@app.post("/api/offers/generate")
def generate_custom_offer(data: dict[str, Any]):
    customer = data.get("customer") or {}
    items = data.get("items") or []
    customer_name = str(customer.get("name", "")).strip()

    if not customer_name:
        raise HTTPException(status_code=400, detail="Customer name is required.")
    if not items:
        raise HTTPException(status_code=400, detail="At least one furniture item is required.")

    offer_number = f"OFR-{datetime.now().strftime('%Y%m%d-%H%M%S-%f')}"
    output_path = OFFER_DIR / f"{offer_number}.xlsx"
    download_name = f"LabVision_{offer_number}.xlsx"

    try:
        create_custom_offer_workbook(
            output_path,
            offer_data=data,
            offer_number=offer_number,
        )

        # Save the generated offer in the same quotations table used by the UI.
        quotation_data = {
            "customer": customer_name,
            "contact": str(customer.get("contact", "")).strip(),
            "address": str(customer.get("address", "")).strip(),
            "date": datetime.now().strftime("%d %b %Y"),
            "amount": calculate_offer_total(data),
            "status": "Draft",
            "offer_number": offer_number,
            "offer_file": output_path.name,
            "items": items,
            "discount": float(data.get("discount") or 0),
            "gst_percent": float(data.get("gst_percent") or 0),
        }
        saved_quotation = create_record("quotations", quotation_data)

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not generate or save the Excel offer: {exc}")

    return FileResponse(
        path=output_path,
        filename=download_name,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "X-Quotation-ID": saved_quotation["id"],
            "X-Offer-Number": offer_number,
        },
    )


@app.get("/api/offers/{offer_number}/download")
def download_saved_offer(offer_number: str):
    # Only allow server-generated offer filenames; never accept arbitrary paths.
    if not offer_number.startswith("OFR-") or any(char not in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_" for char in offer_number):
        raise HTTPException(status_code=400, detail="Invalid offer number.")

    quotation = next(
        (record for record in get_all_records("quotations") if record.get("offer_number") == offer_number),
        None,
    )
    if not quotation:
        raise HTTPException(status_code=404, detail="Saved offer record not found.")

    file_name = Path(str(quotation.get("offer_file", ""))).name
    if not file_name or file_name != f"{offer_number}.xlsx":
        raise HTTPException(status_code=404, detail="Offer file information is invalid.")

    output_path = OFFER_DIR / file_name
    if not output_path.is_file():
        raise HTTPException(status_code=404, detail="The Excel file is no longer available on the server.")

    return FileResponse(
        path=output_path,
        filename=f"LabVision_{offer_number}.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


# --------------------------------------------------
# CHAT HISTORY AND CHATBOT APIs
# --------------------------------------------------

@app.get("/api/chats")
def list_chats():

    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT
                s.id,
                s.title,
                s.created_at,
                s.updated_at,
                COUNT(m.id) AS message_count
            FROM chat_sessions AS s
            LEFT JOIN chat_messages AS m ON m.chat_id = s.id
            GROUP BY s.id
            ORDER BY s.updated_at DESC
            """
        ).fetchall()

    return {
        "success": True,
        "chats": [dict(row) for row in rows]
    }


@app.post("/api/chats")
def create_chat():

    chat_id = str(uuid.uuid4())
    now = datetime.now().isoformat(timespec="seconds")

    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO chat_sessions (id, title, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (chat_id, "New Chat", now, now)
        )
        connection.commit()

    return {
        "success": True,
        "chat": get_chat_session(chat_id)
    }


@app.get("/api/chats/{chat_id}")
def read_chat(chat_id: str):

    chat = get_chat_session(chat_id)

    return {
        "success": True,
        "chat": chat,
        "messages": get_chat_messages(chat_id)
    }


@app.patch("/api/chats/{chat_id}")
def rename_chat(chat_id: str, data: ChatRenameRequest):

    get_chat_session(chat_id)
    title = data.title.strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Chat title cannot be empty"
        )

    now = datetime.now().isoformat(timespec="seconds")

    with get_connection() as connection:
        connection.execute(
            """
            UPDATE chat_sessions
            SET title = ?, updated_at = ?
            WHERE id = ?
            """,
            (title, now, chat_id)
        )
        connection.commit()

    return {
        "success": True,
        "chat": get_chat_session(chat_id)
    }


@app.delete("/api/chats/{chat_id}")
def delete_chat(chat_id: str):

    get_chat_session(chat_id)

    with get_connection() as connection:
        connection.execute(
            "DELETE FROM chat_sessions WHERE id = ?",
            (chat_id,)
        )
        connection.commit()

    return {
        "success": True,
        "message": "Chat deleted successfully",
        "chat_id": chat_id
    }


@app.post("/api/chats/{chat_id}/messages")
def send_chat_message(chat_id: str, data: ChatMessageRequest):

    chat = get_chat_session(chat_id)
    user_message = data.message.strip()

    if not user_message:
        raise HTTPException(
            status_code=400,
            detail="Message cannot be empty"
        )

    saved_user_message = save_chat_message(
        chat_id, "user", user_message
    )

    history = get_chat_messages(chat_id)[-MAX_CHAT_HISTORY:]

    ollama_messages = [
        {"role": "system", "content": CHATBOT_SYSTEM_PROMPT}
    ]

    for item in history:
        ollama_messages.append({
            "role": item["role"],
            "content": item["content"]
        })

    try:
        response = ollama.chat(
            model=OLLAMA_MODEL,
            messages=ollama_messages,
            options={"temperature": 0.4}
        )

        assistant_text = response.get(
            "message", {}
        ).get("content", "").strip()

        if not assistant_text:
            raise RuntimeError(
                "The AI model returned an empty response."
            )

    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail=(
                "Could not get a response from Ollama. Make sure Ollama is "
                f"running and model '{OLLAMA_MODEL}' is installed. Details: {error}"
            )
        )

    saved_assistant_message = save_chat_message(
        chat_id,
        "assistant",
        assistant_text
    )

    if chat.get("title") == "New Chat":

        first_line = user_message.splitlines()[0].strip()
        generated_title = first_line[:45]

        if len(first_line) > 45:
            generated_title += "..."

        now = datetime.now().isoformat(timespec="seconds")

        with get_connection() as connection:
            connection.execute(
                """
                UPDATE chat_sessions
                SET title = ?, updated_at = ?
                WHERE id = ?
                """,
                (generated_title or "New Chat", now, chat_id)
            )
            connection.commit()

    return {
        "success": True,
        "chat_id": chat_id,
        "user_message": saved_user_message,
        "assistant_message": saved_assistant_message,
        "chat": get_chat_session(chat_id)
    }


# --------------------------------------------------
# FILE UPLOAD API
# --------------------------------------------------

@app.post("/api/uploads")
async def upload_file(file: UploadFile = File(...)):

    original_name = Path(
        file.filename or "uploaded_file"
    ).name

    extension = Path(original_name).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="File format is not supported"
        )

    content = await file.read(MAX_UPLOAD_SIZE + 1)

    if len(content) > MAX_UPLOAD_SIZE:
        raise HTTPException(
            status_code=413,
            detail="File is too large. Maximum size is 25 MB."
        )

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty"
        )

    file_id = str(uuid.uuid4())
    stored_name = f"{file_id}{extension}"
    file_path = UPLOAD_DIR / stored_name

    try:
        file_path.write_bytes(content)

        now = datetime.now().isoformat(timespec="seconds")

        with get_connection() as connection:
            connection.execute(
                """
                INSERT INTO uploaded_files
                (id, original_name, stored_name, file_type, file_size, uploaded_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    file_id,
                    original_name,
                    stored_name,
                    extension,
                    len(content),
                    now
                )
            )
            connection.commit()

    except Exception:
        file_path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=500,
            detail="Could not save uploaded file"
        )

    finally:
        await file.close()

    return {
        "success": True,
        "message": "File uploaded successfully",
        "file": {
            "id": file_id,
            "name": original_name,
            "type": extension,
            "size": len(content),
            "uploaded_at": now
        },
        "processing_status": "pending"
    }


@app.get("/api/uploads")
def list_uploaded_files():

    with get_connection() as connection:
        rows = connection.execute(
            "SELECT * FROM uploaded_files ORDER BY uploaded_at DESC"
        ).fetchall()

    return [dict(row) for row in rows]


# --------------------------------------------------
# AI PDF ANALYSIS API
# --------------------------------------------------

@app.post("/api/analyze")
async def analyze_uploaded_pdf(file: UploadFile = File(...)):

    original_name = Path(
        file.filename or "uploaded_file.pdf"
    ).name

    if Path(original_name).suffix.lower() != ".pdf":
        raise HTTPException(
            status_code=400,
            detail="Only PDF files can be analyzed."
        )

    content = await file.read(MAX_UPLOAD_SIZE + 1)

    if len(content) > MAX_UPLOAD_SIZE:
        raise HTTPException(
            status_code=413,
            detail="File is too large. Maximum size is 25 MB."
        )

    if not content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded PDF is empty."
        )

    file_id = str(uuid.uuid4())
    analysis_id = str(uuid.uuid4())

    stored_name = f"{file_id}.pdf"
    file_path = UPLOAD_DIR / stored_name

    try:
        file_path.write_bytes(content)

        # Run the existing AI engine.
        result = analyze_pdf(str(file_path))

        if not isinstance(result, dict):
            raise ValueError(
                "AI returned an invalid analysis format."
            )

        # Support both wrapped and direct analysis structures.
        analysis = result.get("analysis", result)

        if not isinstance(analysis, dict):
            raise ValueError("AI analysis data is invalid.")

        furniture_items = analysis.get("furniture_items", [])

        if not isinstance(furniture_items, list):
            raise ValueError("Furniture items must be a list.")

        project_type = analysis.get(
            "project_type", "Furniture"
        )

        now = datetime.now().isoformat(timespec="seconds")

        # Save the file, analysis and all items together.
        # A failed transaction will not leave partial records.
        with get_connection() as connection:

            connection.execute(
                """
                INSERT INTO uploaded_files
                (id, original_name, stored_name, file_type,
                 file_size, uploaded_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    file_id,
                    original_name,
                    stored_name,
                    ".pdf",
                    len(content),
                    now
                )
            )

            connection.execute(
                """
                INSERT INTO design_analyses
                (id, file_id, file_name, project_type,
                 result_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    analysis_id,
                    file_id,
                    original_name,
                    str(project_type),
                    json.dumps(result, ensure_ascii=False),
                    now
                )
            )

            for item in furniture_items:

                if not isinstance(item, dict):
                    continue

                connection.execute(
                    """
                    INSERT INTO design_analysis_items
                    (
                        id, analysis_id, furniture_name,
                        width, height, depth, quantity,
                        unit, material, confidence, item_json
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        analysis_id,
                        str(item.get("furniture_name") or ""),
                        str(item.get("width") or ""),
                        str(item.get("height") or ""),
                        str(item.get("depth") or ""),
                        str(item.get("quantity") or ""),
                        str(item.get("unit") or ""),
                        str(item.get("material") or ""),
                        str(item.get("confidence") or ""),
                        json.dumps(item, ensure_ascii=False)
                    )
                )

            connection.commit()

        return {
            "success": True,
            "message": "PDF analyzed and saved successfully.",
            "analysis_id": analysis_id,
            "file": {
                "id": file_id,
                "name": original_name,
                "size": len(content),
                "uploaded_at": now
            },
            "result": result,
            "saved_items": sum(
                1 for item in furniture_items
                if isinstance(item, dict)
            )
        }

    except ValueError as error:

        file_path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=422,
            detail=str(error)
        )

    except Exception as error:

        file_path.unlink(missing_ok=True)

        raise HTTPException(
            status_code=500,
            detail=f"AI analysis or database saving failed: {str(error)}"
        )

    finally:
        await file.close()


# --------------------------------------------------
# SAVED ANALYSIS HISTORY APIs
# --------------------------------------------------

@app.get("/api/analyses")
def get_analysis_history():

    with get_connection() as connection:

        rows = connection.execute(
            """
            SELECT *
            FROM design_analyses
            ORDER BY created_at DESC
            """
        ).fetchall()

        analyses = []

        for row in rows:

            analysis = dict(row)

            analysis["result"] = json.loads(
                analysis.pop("result_json")
            )

            items = connection.execute(
                """
                SELECT item_json
                FROM design_analysis_items
                WHERE analysis_id = ?
                ORDER BY rowid ASC
                """,
                (analysis["id"],)
            ).fetchall()

            analysis["furniture_items"] = [
                json.loads(item["item_json"])
                for item in items
            ]

            analyses.append(analysis)

    return {
        "success": True,
        "total": len(analyses),
        "analyses": analyses
    }


@app.get("/api/analyses/latest")
def get_latest_analysis():

    with get_connection() as connection:

        row = connection.execute(
            """
            SELECT *
            FROM design_analyses
            ORDER BY created_at DESC, rowid DESC
            LIMIT 1
            """
        ).fetchone()

        if not row:
            return {
                "success": True,
                "analysis": None
            }

        result = json.loads(row["result_json"])

    return {
        "success": True,
        "analysis": {
            "id": row["id"],
            "file_id": row["file_id"],
            "file_name": row["file_name"],
            "project_type": row["project_type"],
            "created_at": row["created_at"],
            "result": result
        }
    }


@app.get("/api/analyses/{analysis_id}")
def get_analysis_by_id(analysis_id: str):

    with get_connection() as connection:

        row = connection.execute(
            """
            SELECT *
            FROM design_analyses
            WHERE id = ?
            """,
            (analysis_id,)
        ).fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Analysis not found"
            )

        items = connection.execute(
            """
            SELECT item_json
            FROM design_analysis_items
            WHERE analysis_id = ?
            ORDER BY rowid ASC
            """,
            (analysis_id,)
        ).fetchall()

    return {
        "success": True,
        "analysis": {
            "id": row["id"],
            "file_id": row["file_id"],
            "file_name": row["file_name"],
            "project_type": row["project_type"],
            "created_at": row["created_at"],
            "result": json.loads(row["result_json"]),
            "furniture_items": [
                json.loads(item["item_json"])
                for item in items
            ]
        }
    }


# --------------------------------------------------
# RUN INFORMATION
# --------------------------------------------------

@app.get("/api/system/info")
def system_info():

    return {
        "application": "LabVision AI",
        "version": "2.2.0",
        "database": "SQLite",
        "database_file": str(DB_PATH),
        "upload_directory": str(UPLOAD_DIR),
        "supported_file_formats": sorted(ALLOWED_EXTENSIONS),
        "chat_model": OLLAMA_MODEL
    }
