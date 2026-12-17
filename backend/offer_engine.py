from datetime import date
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Border, Side, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.utils import get_column_letter

DEFAULT_UNITS = ["Nos", "Set", "Sq.ft", "R.ft", "Kg", "Meter", "Pair", "Lot"]


def _pick(record, *keys, default=""):
    for key in keys:
        value = record.get(key)
        if value not in (None, ""):
            return value
    return default


def _setup_page(ws):
    ws.sheet_view.showGridLines = False
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.page_setup.orientation = "landscape"
    ws.print_area = "A1:G72"
    widths = [10, 34, 13, 13, 18, 18, 22]
    for col, width in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(col)].width = width
    thin = Side(style="thin", color="D9E2F3")
    for row in ws.iter_rows(min_row=8, max_row=64, min_col=1, max_col=7):
        for cell in row:
            cell.border = Border(bottom=thin)
            cell.alignment = Alignment(vertical="center", wrap_text=True)


def _build_offer_layout(ws, offer_number, entry_mode=False):
    _setup_page(ws)
    ws.merge_cells("A1:G1")
    ws["A1"] = "LABCARE FURNITURE PRIVATE COMPANY"
    ws["A1"].font = Font(name="Calibri", size=17, bold=True, color="FFFFFF")
    ws["A1"].fill = PatternFill("solid", fgColor="17365D")
    ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 32
    ws.merge_cells("A2:G2")
    ws["A2"] = "OFFER / QUOTATION"
    ws["A2"].font = Font(size=13, bold=True, color="17365D")
    ws["A2"].alignment = Alignment(horizontal="center")
    ws["A4"] = "Offer Number"
    ws["B4"] = offer_number or "OFR-0001"
    ws["E4"] = "Offer Date"
    ws["F4"] = date.today()
    ws["F4"].number_format = "dd-mmm-yyyy"
    ws["A5"] = "Customer Name"
    ws.merge_cells("B5:D5")
    ws["E5"] = "Contact / Email"
    ws.merge_cells("F5:G5")
    ws["A6"] = "Customer Address"
    ws.merge_cells("B6:G6")
    headers = ["Sr. No.", "Item Description", "Quantity", "Unit", "Unit Rate (₹)", "Amount (₹)", "Remarks"]
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=8, column=col, value=header)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="305496")
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    ws.row_dimensions[8].height = 30
    ws["E60"] = "Subtotal"
    ws["E61"] = "Discount (₹)"
    ws["E62"] = "GST (%)"
    ws["E63"] = "GST Amount"
    ws["E64"] = "Grand Total"
    for cell_ref in ("E60", "E64"):
        ws[cell_ref].font = Font(bold=True)
    ws.merge_cells("A67:G67")
    ws["A67"] = "Terms & Conditions"
    ws["A67"].font = Font(bold=True, color="17365D")
    ws.merge_cells("A68:G70")
    ws["A68"] = "Please review the offer details. Prices and taxes are as mentioned above."
    ws["A68"].alignment = Alignment(vertical="top", wrap_text=True)
    ws.merge_cells("A72:C72")
    ws["A72"] = "For LabCare Furniture Private Company"
    ws["A72"].font = Font(bold=True)
    ws["F72"] = "Authorized Signatory"
    ws["F72"].font = Font(bold=True)


def create_offer_workbook(file_path, products=None, units=None, offer_number=""):
    """Legacy blank entry workbook; kept for compatibility with the original GET endpoint."""
    products = products or []
    units = units or DEFAULT_UNITS
    file_path = Path(file_path)
    file_path.parent.mkdir(parents=True, exist_ok=True)
    wb = Workbook()
    entry = wb.active
    entry.title = "Offer Entry"
    _build_offer_layout(entry, offer_number, entry_mode=True)
    entry.freeze_panes = "A9"
    entry["A3"] = "INTERNAL ENTRY SHEET - Fill customer and item details here"
    entry["A3"].font = Font(italic=True, color="666666", size=9)
    master = wb.create_sheet("Product Master")
    master.append(["Product Name", "Unit", "Unit Rate"])
    for product in products:
        master.append([_pick(product, "name", "product_name", "title"), _pick(product, "unit", "uom", default="Nos"), _pick(product, "price", "rate", "unit_rate", "unit_price", default=0)])
    master.column_dimensions["A"].width = 40
    master.column_dimensions["B"].width = 18
    master.column_dimensions["C"].width = 18
    unit_sheet = wb.create_sheet("Unit List")
    unit_sheet.append(["Available Units"])
    for unit in units:
        unit_sheet.append([unit])
    unit_sheet.column_dimensions["A"].width = 20
    product_end = max(2, len(products) + 1)
    unit_end = max(2, len(units) + 1)
    try:
        wb.defined_names.add(DefinedName("ProductNames", attr_text=f"'Product Master'!$A$2:$A${product_end}"))
        wb.defined_names.add(DefinedName("UnitNames", attr_text=f"'Unit List'!$A$2:$A${unit_end}"))
    except AttributeError:
        wb.defined_names["ProductNames"] = DefinedName("ProductNames", attr_text=f"'Product Master'!$A$2:$A${product_end}")
        wb.defined_names["UnitNames"] = DefinedName("UnitNames", attr_text=f"'Unit List'!$A$2:$A${unit_end}")
    product_dv = DataValidation(type="list", formula1="=ProductNames", allow_blank=True)
    entry.add_data_validation(product_dv)
    product_dv.add("B9:B58")
    unit_dv = DataValidation(type="list", formula1="=UnitNames", allow_blank=True)
    entry.add_data_validation(unit_dv)
    unit_dv.add("D9:D58")
    quantity_dv = DataValidation(type="decimal", operator="greaterThan", formula1="0", allow_blank=True)
    entry.add_data_validation(quantity_dv)
    quantity_dv.add("C9:C58")
    for row in range(9, 59):
        entry.cell(row=row, column=1, value=row - 8)
        entry.cell(row=row, column=6, value=f'=IF(OR(C{row}="",E{row}=""),"",C{row}*E{row})')
        entry.cell(row=row, column=5).number_format = '₹#,##0.00'
        entry.cell(row=row, column=6).number_format = '₹#,##0.00'
    client = wb.create_sheet("Client Offer")
    _build_offer_layout(client, offer_number)
    for ref in ["B4", "F4", "B5", "F5", "B6"]:
        client[ref] = f"='Offer Entry'!{ref}"
    for row in range(9, 59):
        for col in range(2, 8):
            source = f"{get_column_letter(col)}{row}"
            client.cell(row=row, column=col, value=f'=IF(\'Offer Entry\'!{source}="","",\'Offer Entry\'!{source})')
        client.cell(row=row, column=1, value=row - 8)
    for ref in ("F60", "F61", "F62", "F63", "F64"):
        client[ref] = f"='Offer Entry'!{ref}"
    client.freeze_panes = "A9"
    client.protection.sheet = True
    master.sheet_state = "veryHidden"
    unit_sheet.sheet_state = "veryHidden"
    wb.calculation.fullCalcOnLoad = True
    wb.calculation.forceFullCalc = True
    wb.calculation.calcMode = "auto"
    wb.active = 0
    wb.save(file_path)
    return str(file_path)


def _dimension_text(name, dimensions):
    d = dimensions or {}
    length, width, depth, height = (d.get("length"), d.get("width"), d.get("depth"), d.get("height"))
    parts = []
    if length not in (None, ""): parts.append(f"L {length}")
    if name.lower() == "fume hood":
        if depth not in (None, ""): parts.append(f"D {depth}")
    elif width not in (None, ""):
        parts.append(f"W {width}")
    if height not in (None, ""): parts.append(f"H {height}")
    return f"{name} Size: {' X '.join(parts)} mm" if parts else name


def create_custom_offer_workbook(file_path, offer_data, offer_number=""):
    """Create an editable entry sheet and a client-facing offer from the Offer Builder payload."""
    file_path = Path(file_path)
    file_path.parent.mkdir(parents=True, exist_ok=True)
    wb = Workbook()
    entry = wb.active
    entry.title = "Offer Entry"
    client = wb.create_sheet("Client Offer")
    for ws in (entry, client):
        ws.sheet_view.showGridLines = False
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.page_setup.orientation = "landscape"
        ws.freeze_panes = "A9"
        widths = {"A": 9, "B": 66, "C": 13, "D": 13, "E": 19, "F": 20, "G": 24}
        for col, width in widths.items(): ws.column_dimensions[col].width = width
        ws.merge_cells("A1:G1")
        ws["A1"] = "Radoss Labcare Private Limited"
        ws["A1"].font = Font(name="Calibri", size=17, bold=True, color="FFFFFF")
        ws["A1"].fill = PatternFill("solid", fgColor="17365D")
        ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
        ws.row_dimensions[1].height = 32
        ws.merge_cells("A2:G2")
        ws["A2"] = "OFFER OF LABORATORY FURNITURE"
        ws["A2"].font = Font(size=13, bold=True, color="17365D")
        ws["A2"].alignment = Alignment(horizontal="center")
        ws["A4"] = "Offer Ref:"
        ws["B4"] = offer_number
        ws["E4"] = "Date:"
        ws["F4"] = date.today()
        ws["F4"].number_format = "dd-mmm-yyyy"
        customer = offer_data.get("customer") or {}
        ws["A5"] = "M/S:"
        ws.merge_cells("B5:D5")
        ws["B5"] = customer.get("name", "")
        ws["E5"] = "Contact:"
        ws.merge_cells("F5:G5")
        ws["F5"] = customer.get("contact", "")
        ws["A6"] = "Address:"
        ws.merge_cells("B6:G6")
        ws["B6"] = customer.get("address", "")
        headers = ["Sr. No.", "Description", "Unit", "Qty.", "Rate (₹)", "Unit Rate (₹)", "Total Rate (₹)"]
        for col, header in enumerate(headers, 1):
            cell = ws.cell(8, col, header)
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="305496")
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.row_dimensions[8].height = 28

    thin = Side(style="thin", color="D9E2F3")
    current_row = 9
    parent_rows = []
    sr = 1
    for item in offer_data.get("items", []):
        components = item.get("components", [])
        parent_row = current_row
        dimension_text = _dimension_text(str(item.get("name", "Furniture")), item.get("dimensions"))
        for ws in (entry, client):
            ws.cell(parent_row, 1, sr)
            ws.cell(parent_row, 2, dimension_text)
            ws.cell(parent_row, 3, item.get("unit", "Nos"))
            ws.cell(parent_row, 4, float(item.get("quantity", 1)))
            ws.cell(parent_row, 5, "Component total")
            ws.cell(parent_row, 6, f"=SUM(F{parent_row+1}:F{parent_row+len(components)})")
            ws.cell(parent_row, 7, f"=D{parent_row}*F{parent_row}")
            for c in range(1, 8):
                ws.cell(parent_row, c).font = Font(bold=True, color="17365D")
                ws.cell(parent_row, c).fill = PatternFill("solid", fgColor="EAF0F8")
        parent_rows.append(parent_row)
        current_row += 1
        for component in components:
            for ws in (entry, client):
                ws.cell(current_row, 2, f"    {component.get('description', '')}")
                ws.cell(current_row, 3, component.get("unit", "Nos"))
                ws.cell(current_row, 4, float(component.get("quantity", 0)))
                ws.cell(current_row, 5, float(component.get("rate", 0)))
                ws.cell(current_row, 6, f"=D{current_row}*E{current_row}")
                # Detail amount is shown for transparency; subtotal sums only the furniture parent rows.
                ws.cell(current_row, 7, f"=F{current_row}")
            current_row += 1
        sr += 1

    subtotal_row = current_row + 1
    discount_row = subtotal_row + 1
    gst_row = subtotal_row + 2
    gst_amount_row = subtotal_row + 3
    total_row = subtotal_row + 4
    for ws in (entry, client):
        ws.cell(subtotal_row, 6, "Subtotal")
        parent_sum = ",".join(f"G{row}" for row in parent_rows) or "0"
        ws.cell(subtotal_row, 7, f"=SUM({parent_sum})" if parent_rows else "=0")
        ws.cell(discount_row, 6, "Discount (₹)")
        ws.cell(discount_row, 7, float(offer_data.get("discount", 0) or 0))
        ws.cell(gst_row, 6, "GST (%)")
        ws.cell(gst_row, 7, float(offer_data.get("gst_percent", 18) or 0))
        ws.cell(gst_amount_row, 6, "GST Amount")
        ws.cell(gst_amount_row, 7, f"=MAX(0,(G{subtotal_row}-G{discount_row})*G{gst_row}/100)")
        ws.cell(total_row, 6, "Grand Total")
        ws.cell(total_row, 7, f"=MAX(0,G{subtotal_row}-G{discount_row})+G{gst_amount_row}")
        for row in range(9, total_row + 1):
            for col in range(1, 8):
                cell = ws.cell(row, col)
                cell.border = Border(bottom=thin)
                cell.alignment = Alignment(vertical="center", wrap_text=True)
            ws.cell(row, 5).number_format = '₹#,##0.00'
            ws.cell(row, 6).number_format = '₹#,##0.00'
            ws.cell(row, 7).number_format = '₹#,##0.00'
            ws.row_dimensions[row].height = 23
        for row in (subtotal_row, total_row):
            for col in range(6, 8): ws.cell(row, col).font = Font(bold=True)
        ws.merge_cells(start_row=total_row + 3, start_column=1, end_row=total_row + 3, end_column=7)
        ws.cell(total_row + 3, 1, "Terms & Conditions: Please review the offer details. Prices, discount and GST are as mentioned above.")
        ws.cell(total_row + 3, 1).alignment = Alignment(wrap_text=True, vertical="top")
        ws.merge_cells(start_row=total_row + 6, start_column=1, end_row=total_row + 6, end_column=3)
        ws.cell(total_row + 6, 1, "For Radoss Labcare Private Limited").font = Font(bold=True)
        ws.cell(total_row + 6, 6, "Authorized Signatory").font = Font(bold=True)
        ws.print_area = f"A1:G{total_row+6}"
    # The entry sheet remains editable; the client sheet is protected against accidental edits.
    client.protection.sheet = True
    client.protection.selectLockedCells = True
    client.protection.selectUnlockedCells = True
    wb.calculation.fullCalcOnLoad = True
    wb.calculation.forceFullCalc = True
    wb.calculation.calcMode = "auto"
    wb.active = 1
    wb.save(file_path)
    return str(file_path)
