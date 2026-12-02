import base64
import re

import groq

from app.ai.groq_client import client
from app.core.config import settings


class VisionModelError(RuntimeError):
    """No Groq model that accepts images could be used."""


# Tried in this order when GROQ_VISION_MODEL is not set. Groq retires and adds
# models often, so the list Groq reports for your key decides what is used.
PREFERRED_MODELS = [
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "meta-llama/llama-4-maverick-17b-128e-instruct",
    "qwen/qwen3.8-27b",
    "qwen/qwen3.6-27b",
    "meta-models/muse-spark-open",
]

VISION_HINT = re.compile(
    r"vision|scout|maverick|llava|pixtral|muse|qwen.*(vl|27b|3\.[5-9])",
    re.IGNORECASE,
)

PROMPT = """
You are an AI assistant.

Look at this image carefully.

Extract EVERYTHING useful.

If there is text:
- OCR it exactly.

If it is a document:
- Preserve the meaning.

If it is a receipt:
- Extract items.

If it is a diagram:
- Explain it.

If it is a whiteboard:
- Convert it into readable notes.

Return ONLY plain text.
"""

_working_model = None


def _mime_type(image_bytes: bytes):
    if image_bytes.startswith(b"\x89PNG"):
        return "image/png"

    if image_bytes[:4] == b"RIFF" and image_bytes[8:12] == b"WEBP":
        return "image/webp"

    return "image/jpeg"


def _candidate_models():
    names = []

    if settings.GROQ_VISION_MODEL:
        names.append(settings.GROQ_VISION_MODEL)

    try:
        available = [model.id for model in client.models.list().data]
    except Exception as error:
        print(f"Could not list Groq models: {error}", flush=True)
        available = None

    if available is None:
        names.extend(PREFERRED_MODELS)
    else:
        names.extend(m for m in PREFERRED_MODELS if m in available)
        names.extend(m for m in available if VISION_HINT.search(m))

    return list(dict.fromkeys(names))


class VisionService:

    @staticmethod
    def extract_text(image_bytes: bytes):
        global _working_model

        image_base64 = base64.b64encode(
            image_bytes
        ).decode("utf-8")

        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": PROMPT},
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": (
                                f"data:{_mime_type(image_bytes)};"
                                f"base64,{image_base64}"
                            )
                        },
                    },
                ],
            }
        ]

        models = (
            [_working_model]
            if _working_model
            else _candidate_models()
        )

        last_error = None

        for model in models:
            try:
                response = client.chat.completions.create(
                    model=model,
                    temperature=0.2,
                    messages=messages,
                )

                _working_model = model

                return response.choices[0].message.content

            except (
                groq.NotFoundError,
                groq.BadRequestError,
                groq.PermissionDeniedError,
            ) as error:
                print(f"Vision model {model} failed: {error}", flush=True)
                last_error = error
                _working_model = None

        raise VisionModelError(
            "No Groq model that can read images is available for this API key. "
            "Set GROQ_VISION_MODEL to an image-capable model from your Groq "
            f"console. Last error: {last_error}"
        )
