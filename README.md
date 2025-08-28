# OpenAI Realtime WebRTC Expo Demo

This app now uses the latest all‑in‑one WebRTC flow without Supabase. A tiny Node server proxies the SDP offer to OpenAI and returns the answer, so no keys are exposed to the client.

## Setup

1. Create a local `.env` for the server with your key:

```bash
export OPENAI_API_KEY=sk-...
```

2. Start the FastAPI proxy with uv (port 3000):

```bash
# Requires Python 3.12+ and uv (https://docs.astral.sh/uv/)
npm run server  # runs: uv run --directory server --no-project --with fastapi --with httpx --with 'uvicorn[standard]' -m uvicorn main:app --host 0.0.0.0 --port 3000
```

3. Set the app to use your server (optional if localhost is fine):

Create `.env.local` with:

```ini
EXPO_PUBLIC_BACKEND_URL=http://localhost:3000
```

## Run the app

- `npm start` to launch the Expo dev server
- `npm run ios` / `npm run android` to run on device/simulator
- `npm run web` for the web target

## Notes

- The app posts the SDP offer to `POST /rtc` on your server; the server calls `https://api.openai.com/v1/realtime/calls?model=gpt-realtime` and returns the SDP answer.
- See `docs/OPENAI_REALTIME_AIO_GUIDE.md` for server WebSocket control and optional video support.
