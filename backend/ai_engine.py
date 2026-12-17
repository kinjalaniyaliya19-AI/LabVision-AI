
import json
from pathlib import Path

import pymupdf
import ollama


# LabVision AI Configuration
MODEL_NAME = "qwen2.5:1.5b"


def extract_pdf_text(file_path):
    """Extract readable text from a PDF drawing."""

    pdf_path = Path(file_path)

    if not pdf_path.exists():
        raise FileNotFoundError("PDF file not found.")

    if pdf_path.suffix.lower() != ".pdf":
        raise ValueError("Currently, only PDF files are supported.")

    extracted_text = ""

    with pymupdf.open(pdf_path) as pdf:
        for page_number, page in enumerate(pdf, start=1):
            page_text = page.get_text("text")

            if page_text.strip():
                extracted_text += (
                    f"\n--- Page {page_number} ---\n"
                    f"{page_text}\n"
                )

    if not extracted_text.strip():
        raise ValueError(
            "No readable text found. "
            "This PDF may be scanned or image-based."
        )

    return extracted_text


def analyze_design(text):
    """Analyze laboratory furniture information using Ollama AI."""

    prompt = f"""
You are LabVision AI, an expert laboratory furniture
design analysis assistant.

Analyze the provided laboratory drawing text carefully.

Extract each furniture item separately.

For every item, identify:
1. Furniture name or type
2. Width
3. Height
4. Depth
5. Quantity
6. Measurement unit
7. Material
8. Other specifications

IMPORTANT RULES:

- Never invent dimensions, quantities or materials.
- If a value is not explicitly available, use null.
- Keep dimensions in their original units.
- Do not assume that a number is a dimension without context.
- Do not confuse furniture dimensions with room dimensions.
- Do not combine different furniture items.
- If quantity is unclear, use null.
- Confidence must be exactly high, medium or low.
- Use high only when the extracted information is clearly supported.
- Use medium when some information is unclear.
- Use low when very little information is available.
- Add missing required fields to missing_fields.
- Required fields are width, height, depth and quantity.
- Return only valid JSON. No explanations outside JSON.

Use this exact structure:

{{
    "project_type": "Laboratory Furniture",
    "furniture_items": [
        {{
            "furniture_name": null,
            "width": null,
            "height": null,
            "depth": null,
            "quantity": null,
            "unit": null,
            "material": null,
            "specifications": [],
            "confidence": "low",
            "missing_fields": [
                "width",
                "height",
                "depth",
                "quantity"
            ]
        }}
    ],
    "additional_notes": []
}}

If no furniture items can be identified, return an empty
furniture_items array.

DRAWING INFORMATION:

{text[:8000]}
"""

    response = ollama.chat(
        model=MODEL_NAME,
        messages=[
            {
                "role": "user",
                "content": prompt
            }
        ],
        format="json",
        options={
            "temperature": 0.1
        }
    )

    ai_result = response["message"]["content"]

    try:
        result = json.loads(ai_result)
    except json.JSONDecodeError as error:
        raise ValueError(
            "AI returned invalid JSON. Please try the analysis again."
        ) from error

    if not isinstance(result, dict):
        raise ValueError("AI returned an invalid analysis format.")

    furniture_items = result.get("furniture_items", [])

    if not isinstance(furniture_items, list):
        raise ValueError("Invalid furniture_items data returned by AI.")

    required_fields = ["width", "height", "depth", "quantity"]

    # Convert numeric text values into actual numbers
    for item in furniture_items:

        if not isinstance(item, dict):
            continue

        for field in ["width", "height", "depth", "quantity"]:

            value = item.get(field)

            if isinstance(value, str):
                try:
                    number = float(value.strip().replace(",", ""))

                    item[field] = (
                        int(number) if number.is_integer() else number
                    )

                except ValueError:
                    pass

        # Ensure all expected fields exist
        for field in [
            "furniture_name",
            "width",
            "height",
            "depth",
            "quantity",
            "unit",
            "material"
        ]:
            item.setdefault(field, None)

        if not isinstance(item.get("specifications"), list):
            item["specifications"] = []

        confidence = str(item.get("confidence", "low")).lower()

        if confidence not in ["high", "medium", "low"]:
            confidence = "low"

        item["confidence"] = confidence

        # Identify missing information
        item["missing_fields"] = [
            field
            for field in required_fields
            if item.get(field) is None or item.get(field) == ""
        ]

    if not isinstance(result.get("additional_notes"), list):
        result["additional_notes"] = []

    result["project_type"] = result.get(
        "project_type",
        "Laboratory Furniture"
    )

    return result


def analyze_pdf(file_path):
    """Complete PDF analysis workflow."""

    extracted_text = extract_pdf_text(file_path)

    analysis_result = analyze_design(extracted_text)

    return {
        "status": "success",
        "project": "LabVision AI",
        "extracted_text": extracted_text,
        "analysis": analysis_result
    }
