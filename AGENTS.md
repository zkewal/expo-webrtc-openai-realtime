# Repository Guidelines

## Project Structure & Module Organization
- Entry: `index.ts`, main app: `App.tsx`.
- Native projects: `android/`, `ios/` (via `expo prebuild`).
- Utilities: `utils/` (e.g., `tools.ts`).
- Backend proxy: `server/` (SDP → OpenAI Realtime calls).
- Config: `app.json`, `tsconfig.json`, `.env.local` (Expo), `.vscode/`.
- Assets: `assets/`.

## Build, Test, and Development Commands
- `npm start`: Launch Expo dev server (Metro).
- `npm run ios` / `npm run android`: Build and run on simulator/device.
- `npm run web`: Run in a web browser.
- `npm run server`: Start local Node proxy at `http://localhost:3000`.
- `npx expo prebuild`: Sync native `android/` and `ios/` projects.

## Coding Style & Naming Conventions
- Language: TypeScript (`strict: true`). Prefer functional React components.
- Indentation: 2 spaces; trailing commas where natural.
- Naming: `PascalCase` for components, `camelCase` for variables/functions, `kebab-case` for files except React components using `.tsx`.
- Modules: place shared logic in `utils/`; keep platform code within app files.

## Testing Guidelines
- Manual checks (iOS/Android/Web):
  - Mic permission and remote audio output (InCallManager on iOS).
  - WebRTC signaling via `POST /rtc` returns SDP answer.
  - DataChannel events: `response.done`, transcript deltas, tool calls.
- If adding tests, propose Jest + Expo preset.

## Commit & Pull Request Guidelines
- Commits: follow Conventional Commits (`feat:`, `fix:`, `chore:`). Keep scope and message concise.
- PRs: include summary, rationale, screenshots/logs, reproduction steps, and platform(s) tested. Link related issues.
- For native or config changes, note if `npx expo prebuild` is required.

## Security & Configuration Tips
- Never commit secrets. Set `OPENAI_API_KEY` for the `server/` process.
- Client config: `EXPO_PUBLIC_BACKEND_URL` in `.env.local`.
- The client never sees the API key; server proxies SDP to OpenAI.
