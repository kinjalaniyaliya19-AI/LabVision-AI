import json
import sqlite3
from datetime import date, datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException


def _connect(db_path: str):
    connection = sqlite3.connect(db_path)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def _decode_records(connection, table: str):
    rows = connection.execute(
        f"SELECT id, data, created_at, updated_at FROM {table}"
    ).fetchall()
    records = []
    for row in rows:
        try:
            item = json.loads(row["data"] or "{}")
        except (TypeError, json.JSONDecodeError):
            item = {}
        if not isinstance(item, dict):
            item = {}
        item.setdefault("id", row["id"])
        item.setdefault("created_at", row["created_at"])
        item.setdefault("updated_at", row["updated_at"])
        records.append(item)
    return records


def _number(value, default=None):
    try:
        if value is None or value == "":
            return default
        return float(str(value).replace(",", "").replace("₹", "").strip())
    except (TypeError, ValueError):
        return default


def _parse_date(value):
    if not value:
        return None
    value = str(value).strip()
    for fmt in ("%d %b %Y", "%d %B %Y", "%Y-%m-%d", "%d-%m-%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            pass
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).date()
    except ValueError:
        return None


def create_ai_router(db_path: str | Path):
    router = APIRouter(prefix="/api/ai", tags=["AI Business Intelligence"])
    db_path = str(db_path)

    def load_business_data():
        with _connect(db_path) as connection:
            projects = _decode_records(connection, "projects")
            products = _decode_records(connection, "products")
            customers = _decode_records(connection, "customers")
            quotations = _decode_records(connection, "quotations")
            analyses = connection.execute(
                """SELECT da.id, da.result_json, da.created_at, uf.original_name
                   FROM design_analyses da
                   LEFT JOIN uploaded_files uf ON uf.id = da.file_id
                   ORDER BY da.created_at DESC"""
            ).fetchall()
            design_items = connection.execute(
                """SELECT dai.*, da.created_at AS analysis_date
                   FROM design_analysis_items dai
                   JOIN design_analyses da ON da.id = dai.analysis_id
                   ORDER BY da.created_at DESC"""
            ).fetchall()
        return projects, products, customers, quotations, analyses, design_items

    @router.get("/insights")
    def business_insights():
        try:
            projects, products, customers, quotations, analyses, design_items = load_business_data()
            active = [p for p in projects if str(p.get("status", "")).lower() in {"in progress", "ongoing", "started"}]
            completed = [p for p in projects if str(p.get("status", "")).lower() in {"completed", "complete", "closed"}]
            pending = [p for p in projects if str(p.get("status", "")).lower() in {"pending", "draft"}]
            project_value = sum(_number(p.get("amount") or p.get("value"), 0) or 0 for p in projects)
            quote_value = sum(_number(q.get("amount") or q.get("total") or q.get("grand_total"), 0) or 0 for q in quotations)
            low_stock = [p for p in products if _number(p.get("stock"), 0) is not None and (_number(p.get("stock"), 0) or 0) <= _number(p.get("reorder_level") or p.get("min_stock"), 5)]
            approved_quotes = [q for q in quotations if str(q.get("status", "")).lower() in {"approved", "accepted"}]
            return {
                "success": True,
                "generated_at": datetime.now().isoformat(timespec="seconds"),
                "summary": {
                    "total_projects": len(projects), "active_projects": len(active),
                    "completed_projects": len(completed), "pending_projects": len(pending),
                    "total_products": len(products), "low_stock_items": len(low_stock),
                    "customers": len(customers), "quotations": len(quotations),
                    "approved_quotations": len(approved_quotes),
                    "project_value": round(project_value, 2),
                    "quotation_value": round(quote_value, 2),
                    "saved_design_analyses": len(analyses),
                    "detected_furniture_items": len(design_items)
                },
                "highlights": [
                    f"{len(active)} project(s) are currently marked In Progress.",
                    f"{len(low_stock)} product(s) are at or below their reorder level.",
                    f"{len(approved_quotes)} quotation(s) are marked Approved."
                ],
                "data_note": "Summary is calculated from records currently saved in SQLite. Missing fields are not estimated."
            }
        except sqlite3.Error as error:
            raise HTTPException(status_code=500, detail=f"Could not calculate business insights: {error}")

    @router.get("/inventory-prediction")
    def inventory_prediction():
        try:
            _, products, _, _, _, _ = load_business_data()
            results = []
            for product in products:
                stock = _number(product.get("stock"))
                if stock is None:
                    continue
                reorder = _number(product.get("reorder_level") or product.get("min_stock"), 5)
                monthly_usage = _number(product.get("monthly_usage") or product.get("monthly_consumption"))
                daily_usage = _number(product.get("daily_usage"))
                if daily_usage is None and monthly_usage is not None:
                    daily_usage = monthly_usage / 30
                days_left = (stock / daily_usage) if daily_usage and daily_usage > 0 else None
                shortage = max(0, reorder - stock)
                if stock <= reorder:
                    status = "Reorder now"
                    risk = "High"
                elif days_left is not None and days_left <= 14:
                    status = "May run low within 14 days"
                    risk = "Medium"
                else:
                    status = "Stock available"
                    risk = "Low" if days_left is not None else "Unknown"
                results.append({
                    "id": product.get("id"), "name": product.get("name", "Unnamed product"),
                    "stock": stock, "reorder_level": reorder,
                    "shortage_to_reorder": shortage,
                    "estimated_days_remaining": round(days_left, 1) if days_left is not None else None,
                    "risk": risk, "recommendation": status,
                    "prediction_basis": "Recorded usage" if daily_usage and daily_usage > 0 else "Current stock and reorder level only"
                })
            results.sort(key=lambda x: ({"High": 0, "Medium": 1, "Unknown": 2, "Low": 3}.get(x["risk"], 4), x["name"]))
            return {
                "success": True, "items": results,
                "tracked_items": len(results),
                "usage_data_available": any(x["estimated_days_remaining"] is not None for x in results),
                "note": "Run-out dates are estimated only when monthly_usage, monthly_consumption, or daily_usage is saved on a product. Otherwise this endpoint reports reorder-level alerts, not a usage-based forecast."
            }
        except sqlite3.Error as error:
            raise HTTPException(status_code=500, detail=f"Could not calculate inventory prediction: {error}")

    @router.get("/project-risks")
    def project_risks():
        try:
            projects, _, _, _, _, _ = load_business_data()
            today = date.today()
            results = []
            for project in projects:
                status = str(project.get("status", "Unknown"))
                due = _parse_date(project.get("due_date") or project.get("deadline") or project.get("expected_completion"))
                start = _parse_date(project.get("date") or project.get("start_date"))
                days_overdue = (today - due).days if due and due < today and status.lower() not in {"completed", "complete", "closed"} else 0
                risk_factors = []
                if days_overdue > 0:
                    risk_factors.append(f"Due date passed by {days_overdue} day(s)")
                if status.lower() in {"pending", "on hold", "blocked"}:
                    risk_factors.append(f"Project status is {status}")
                if due is None:
                    risk_factors.append("No due date recorded")
                if not risk_factors:
                    risk_factors.append("No delay indicator found in the available fields")
                risk = "High" if days_overdue > 0 else ("Medium" if status.lower() in {"pending", "on hold", "blocked"} else ("Unknown" if due is None else "Low"))
                results.append({
                    "id": project.get("id"), "name": project.get("name", "Unnamed project"),
                    "client": project.get("client", ""), "status": status,
                    "due_date": due.isoformat() if due else None,
                    "days_overdue": days_overdue, "risk": risk,
                    "risk_factors": risk_factors,
                    "recommendation": "Review schedule and update project status" if risk in {"High", "Medium"} else "Continue monitoring",
                    "assessment_basis": "Recorded due date and status only"
                })
            results.sort(key=lambda x: ({"High": 0, "Medium": 1, "Unknown": 2, "Low": 3}.get(x["risk"], 4), -x["days_overdue"]))
            return {"success": True, "projects": results, "note": "Risk is based on saved due dates and status. Projects without a due date are marked Unknown rather than assigned an invented delay probability."}
        except sqlite3.Error as error:
            raise HTTPException(status_code=500, detail=f"Could not assess project risks: {error}")

    @router.get("/design-intelligence")
    def design_intelligence():
        try:
            _, _, _, _, analyses, items = load_business_data()
            grouped = {}
            for item in items:
                analysis_id = item["analysis_id"]
                entry = grouped.setdefault(analysis_id, {
                    "analysis_id": analysis_id, "analysis_date": item["analysis_date"],
                    "items": [], "item_count": 0, "quantity_total": 0
                })
                try:
                    raw = json.loads(item["item_json"] or "{}")
                except (TypeError, json.JSONDecodeError):
                    raw = {}
                entry["items"].append({
                    "furniture_name": item["furniture_name"],
                    "width": item["width"], "height": item["height"], "depth": item["depth"],
                    "quantity": item["quantity"], "unit": item["unit"],
                    "material": item["material"], "confidence": item["confidence"],
                    "specifications": raw.get("specifications", []) if isinstance(raw, dict) else []
                })
                entry["item_count"] += 1
                entry["quantity_total"] += _number(item["quantity"], 0) or 0
            return {
                "success": True,
                "analysis_count": len(analyses),
                "detected_item_count": len(items),
                "analyses": list(grouped.values()),
                "note": "Displays furniture items extracted and saved by the existing PDF analysis workflow. This endpoint does not claim image/CAD recognition."
            }
        except sqlite3.Error as error:
            raise HTTPException(status_code=500, detail=f"Could not load design intelligence: {error}")

    @router.get("/quotation-intelligence")
    def quotation_intelligence():
        try:
            _, products, _, quotations, _, _ = load_business_data()
            product_prices = {
                str(p.get("name", "")).strip().casefold(): _number(p.get("price"))
                for p in products if p.get("name")
            }
            rows = []
            total = 0.0
            known_price_count = 0
            for quote in quotations:
                amount = _number(quote.get("amount") or quote.get("total") or quote.get("grand_total"))
                if amount is not None:
                    total += amount
                line_items = quote.get("items") or quote.get("products") or []
                estimated_cost = 0.0
                comparable = 0
                if isinstance(line_items, list):
                    for line in line_items:
                        if not isinstance(line, dict):
                            continue
                        name = str(line.get("name") or line.get("product") or "").strip().casefold()
                        quantity = _number(line.get("quantity"), 1) or 1
                        unit_price = _number(line.get("unit_price") or line.get("price") or line.get("rate"))
                        if unit_price is None:
                            unit_price = product_prices.get(name)
                        if unit_price is not None:
                            estimated_cost += unit_price * quantity
                            comparable += 1
                margin = ((amount - estimated_cost) / amount * 100) if amount and comparable and amount > 0 else None
                if margin is not None:
                    known_price_count += 1
                rows.append({
                    "id": quote.get("id"), "customer": quote.get("customer", ""),
                    "status": quote.get("status", "Unknown"), "amount": amount,
                    "line_items": len(line_items) if isinstance(line_items, list) else 0,
                    "catalogue_cost_estimate": round(estimated_cost, 2) if comparable else None,
                    "indicative_margin_percent": round(margin, 2) if margin is not None else None,
                    "comparison_note": "Indicative only; based on saved line-item rates or matching product catalogue prices." if comparable else "Cannot estimate margin: quotation has no comparable saved line items and rates."
                })
            return {
                "success": True, "quotation_count": len(quotations),
                "recorded_quotation_value": round(total, 2),
                "quotes_with_cost_comparison": known_price_count,
                "quotations": rows,
                "note": "Profit/margin is not inferred from quotation total alone. It is shown only when line-item costs can be matched to recorded rates; material, labour, overhead and tax may still be missing."
            }
        except sqlite3.Error as error:
            raise HTTPException(status_code=500, detail=f"Could not calculate quotation intelligence: {error}")

    return router
