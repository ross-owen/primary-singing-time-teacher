# Primary Sing — Church Primary Music Slideshow

A local web application for teaching Primary songs with auto-generated lyric slides, side-by-side artwork, and progressive random word hiding.

## Quick Start with Docker & PostgreSQL

### Windows (PowerShell)
Right-click `start.ps1` and choose **Run with PowerShell**, or run in a PowerShell terminal:
```powershell
.\start.ps1
```

### Linux / macOS (Bash)
```bash
chmod +x start.sh
./start.sh
```

### Manual Docker Compose
```bash
docker compose up --build -d
```

Once started, open your browser to `http://localhost:3000`.

PostgreSQL data is persisted in the `pgdata` Docker volume. Both songs/lyrics and uploaded or URL-imported pictures are stored directly in PostgreSQL (`songs` and `pictures` tables).

## Local Development (Without Docker)

```bash
npm install
npm run dev
```
