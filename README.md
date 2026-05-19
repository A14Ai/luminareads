# Lumina Reads

This is a web application for tracking your reading progress and getting book recommendations.

## Getting Started

### Prerequisites

* Node.js (v16 or later)
* Python (v3.10 or later)

### Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd <repository-directory>
   ```

2. **Install frontend dependencies:**
   ```bash
   cd frontend
   npm install
   cd ..
   ```

3. **Install backend dependencies:**
   ```bash
   cd backend
   pip install -r requirements.txt
   cd ..
   ```

### Backend Configuration

Before starting the backend, you need to set up your environment variables. A template is provided in `backend/.env.example`.

1.  **Create a `.env` file:**

    ```bash
    cd backend
    cp .env.example .env
    ```

2.  **Edit the `.env` file:**

    Open `backend/.env` in a text editor and fill in the required values, such as your database connection string and a secret key for JWT tokens. The other variables are optional.

### Running the Application

1. **Start the backend server:**
   ```bash
   cd backend
   uvicorn server:app --reload
   ```

2. **Start the frontend development server:**
   ```bash
   cd frontend
   npm start
   ```

The application should now be running on `http://localhost:3000`.
