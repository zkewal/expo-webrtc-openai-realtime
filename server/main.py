import os
from dotenv import load_dotenv
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import Response, PlainTextResponse
import httpx


# Load environment variables from a local .env file if present
load_dotenv()

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY")

app = FastAPI(title="Realtime WebRTC Proxy", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["POST", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["Location"],
)


@app.get("/")
async def root() -> dict:
    return {"status": "ok"}


@app.post("/rtc")
async def rtc(request: Request):
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=500, detail="OPENAI_API_KEY not configured")

    # Read raw SDP offer from client
    body = await request.body()
    if not body:
        raise HTTPException(status_code=400, detail="Empty SDP offer")

    target = "https://api.openai.com/v1/realtime/calls?model=gpt-realtime"
    headers = {
        "Authorization": f"Bearer {OPENAI_API_KEY}",
        "Content-Type": "application/sdp",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            r = await client.post(target, headers=headers, content=body)
    except httpx.HTTPError as e:
        return PlainTextResponse(str(e), status_code=502)

    # Pass through the SDP answer (or error text)
    content_type = r.headers.get("content-type", "application/sdp")
    if not r.is_success:
        return PlainTextResponse(r.text, status_code=500)

    location = r.headers.get("location")
    headers = {"Location": location} if location else None
    return Response(content=r.text, media_type=content_type, headers=headers)
