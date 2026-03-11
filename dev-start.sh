#!/bin/bash
# Development startup script

set -e

echo "🚀 Starting NeMo Guardrails UI Development Environment"
echo

# Check if backend venv exists
if [ ! -d "backend/venv" ]; then
    echo "📦 Creating backend virtual environment..."
    cd backend
    python3 -m venv venv
    source venv/bin/activate
    pip install -r requirements.txt
    deactivate
    cd ..
else
    echo "✓ Backend virtual environment exists"
fi

# Check if frontend node_modules exists
if [ ! -d "frontend/node_modules" ]; then
    echo "📦 Installing frontend dependencies..."
    cd frontend
    npm install
    cd ..
else
    echo "✓ Frontend dependencies installed"
fi

echo
echo "🎯 Starting services..."
echo

# Start backend in background
echo "Starting backend on http://localhost:8000"
cd backend
source venv/bin/activate
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!
deactivate
cd ..

# Wait for backend to start
sleep 2

# Start frontend in background
echo "Starting frontend on http://localhost:3000"
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

echo
echo "✅ Development environment started!"
echo "   Backend:  http://localhost:8000 (docs: http://localhost:8000/docs)"
echo "   Frontend: http://localhost:3000"
echo
echo "Press Ctrl+C to stop all services"

# Cleanup function
cleanup() {
    echo
    echo "🛑 Stopping services..."
    kill $BACKEND_PID 2>/dev/null || true
    kill $FRONTEND_PID 2>/dev/null || true
    exit 0
}

trap cleanup INT TERM

# Wait for Ctrl+C
wait
