# CyberTwin Apex - Comprehensive Installation & Developer Guide

This guide provides an extensive walkthrough for setting up, understanding, and troubleshooting the CyberTwin Apex application.

---

## 1. Prerequisites

Ensure you have the following installed on your machine:

- **Node.js**: v20 or higher (required for build and runtime).
- **npm**: Included with Node.js.
- **Docker & Docker Compose**: Required for running the database infrastructure (Neo4j/SQL) and backend services.
- **Python 3.10+**: Required for the backend engine.
- **Git**: For version control.

---

## 2. Installation Steps

### 2.1. Clone the Repository

```bash
git clone <your-repository-url>
cd cybertwin-apex
```

### 2.2. Install Frontend Dependencies

Install all required Node.js packages:

```bash
npm install
```

### 2.3. Environment Configuration

Copy the example environment file to create your local configuration:

```bash
cp .env.example .env
```

**Required Environment Variables:**
- `GEMINI_API_KEY`: Your Google Gemini API key (essential for AI orchestration).
- `BACKEND_URL`: The URL of your backend server (e.g., `http://localhost:8000`).
- `REDIS_URL`: URL for Redis (e.g., `redis://localhost:6379/0`).

---

## 3. Database & Backend Setup

The application relies on a graph database (Neo4j), a relational database (SQL), and a Python-based backend engine.

### Using Docker (Recommended)
Start the infrastructure containers defined in `docker-compose.yml`:

```bash
docker-compose up -d
```

### Manual Backend Setup
If not using Docker for the backend, install Python dependencies and run the backend server:

```bash
cd backend
pip install -r requirements.txt
# Run the FastAPI server (e.g., using uvicorn)
uvicorn main:app --reload --port 8000
```

---

## 4. Project Structure & File Purposes

| File/Directory | Purpose |
| :--- | :--- |
| `/src/` | Frontend source code (Angular). |
| `/backend/` | Backend source code (FastAPI/Python). |
| `/backend/main.py` | Main entry point for the backend API. |
| `/backend/orchestrator.py` | Core simulation orchestration logic. |
| `/public/` | Static assets. |
| `angular.json` | Angular CLI configuration. |
| `package.json` | Frontend dependencies and scripts. |
| `docker-compose.yml` | Infrastructure definition. |
| `seed_data.sql` | SQL seed script. |
| `seed_graph.cypher` | Neo4j seed script. |

---

## 5. API Routing Documentation

The backend exposes the following API endpoints:

| Method | Endpoint | Description | Auth Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Health check for the engine. | No |
| `POST` | `/simulate/tick` | Manually trigger a simulation tick. | Yes (Admin JWT) |
| `WS` | `/ws/telemetry` | WebSocket for real-time telemetry updates. | No |

---

## 6. Full Call Execution (Scripts)

### Frontend Scripts (`package.json`)
- `npm install`: Installs dependencies.
- `npm start`: Starts the Angular development server (port 3000).
- `npm run build`: Compiles for production.
- `npm run lint`: Runs ESLint.

### Backend Execution
- `uvicorn main:app --port 8000`: Starts the FastAPI server.

---

## 7. Extensive Troubleshooting

### 7.1. Installation Issues
- **`npm install` fails**: Ensure Node.js v20+ and a stable internet connection.
- **`pip install` fails**: Ensure Python 3.10+ and `pip` are installed.

### 7.2. Database/Backend Issues
- **Containers not starting**: Run `docker ps` to check container status.
- **Connection errors**: Verify database credentials and ports in `.env` match `docker-compose.yml`.
- **Backend not responding**: Ensure the FastAPI server is running (`uvicorn main:app --port 8000`).

### 7.3. Application Runtime Issues
- **"Port 3000 already in use"**: Terminate the process using port 3000 (`lsof -i :3000`).
- **Preview window not loading**: Check browser console (F12) for errors. Ensure `BACKEND_URL` is correct.
- **WebSocket connection failed**: Verify the backend is running and the WebSocket URL (`ws://localhost:8000/ws/telemetry`) is accessible.
- **API Key errors**: Ensure `GEMINI_API_KEY` is correctly set in `.env`.

---
*For further assistance, please check the project's README.md or open an issue in the repository.*
