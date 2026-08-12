"""
Reference local image-generation service (see LOCAL_AI_INTEGRATION.md).

Implements the contract backend/src/ai/providers/local/localImage.ts expects:

  POST /generate
    { "image": "<base64>", "mimeType": "image/png", "prompt": "<text>" }
    -> 200 { "image": "<base64>", "mimeType": "image/png" }
    -> 4xx/5xx { "error": "<message>" }

This is a reference implementation, not a hardened production service - see
the README in this directory for what it deliberately doesn't handle yet
(queueing, auth, concurrency limits, GPU memory pressure).
"""

import base64
import logging

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel

import config
import pipeline

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("local-image-service")

app = FastAPI(title="Paint AI Studio - Local Image Service")


class GenerateRequest(BaseModel):
    image: str
    mimeType: str
    prompt: str


class GenerateResponse(BaseModel):
    image: str
    mimeType: str


@app.get("/health")
def health():
    return {"status": "ok", "modelLoaded": pipeline.is_pipeline_loaded(), "modelId": config.MODEL_ID}


@app.post("/generate", response_model=GenerateResponse)
def generate(request: GenerateRequest):
    if not request.mimeType.startswith("image/"):
        return JSONResponse(status_code=400, content={"error": f"Unsupported mimeType: {request.mimeType}"})

    try:
        image_bytes = base64.b64decode(request.image)
    except Exception:
        return JSONResponse(status_code=400, content={"error": "Could not decode base64 image."})

    if len(image_bytes) == 0:
        return JSONResponse(status_code=400, content={"error": "Empty image payload."})

    try:
        result = pipeline.generate(image_bytes, request.prompt)
    except Exception as err:  # noqa: BLE001 - surfaced explicitly to the caller, never silently swallowed
        logger.exception("Generation failed")
        return JSONResponse(status_code=500, content={"error": f"Generation failed: {err}"})

    return GenerateResponse(image=base64.b64encode(result.image_bytes).decode("ascii"), mimeType=result.mime_type)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=config.PORT)
