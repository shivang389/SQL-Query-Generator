import os
import jwt
import uvicorn
import ollama
import bcrypt
import datetime
from typing import Optional
from bson import ObjectId
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv()
app = FastAPI()
SECRET_KEY = os.getenv("SECRET_KEY", "fallback_secret_key_change_me")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- DATABASE SETUP ---
mongo_uri = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
client = MongoClient(mongo_uri)
db = client["sql_query_generator"]
users_col = db["users"]
conversations_col = db["conversations"]
messages_col = db["messages"]

# --- PYDANTIC MODELS ---
class LoginRequest(BaseModel):
    email: str
    password: str

class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str

class ChatRequest(BaseModel):
    chat_id: Optional[str] = None
    messages: list

# --- AUTH HELPER ---
def get_user_email(authorization: str):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Token")
    try:
        token = authorization.split(" ")[1]
        payload = jwt.decode(token, SECRET_KEY, algorithms=["HS256"])
        return payload["user"]
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or Expired Session")

# ==================== AUTH ROUTES ====================

@app.post("/register")
def register(request: RegisterRequest):
    clean_email = request.email.strip().lower()
    
    # 1. Check if email already exists
    if users_col.find_one({"email": clean_email}):
        raise HTTPException(status_code=400, detail="An account with this email already exists.")

    # 2. Hash the password
    salt = bcrypt.gensalt()
    hashed_password = bcrypt.hashpw(request.password.encode('utf-8'), salt).decode('utf-8')

    # 3. Save user to MongoDB
    user_doc = {
        "name": request.name.strip(),
        "email": clean_email,
        "password": hashed_password,
        "created_at": datetime.datetime.utcnow()
    }
    users_col.insert_one(user_doc)

    # 4. Issue JWT
    token = jwt.encode({"user": clean_email, "name": request.name.strip()}, SECRET_KEY, algorithm="HS256")
    
    return {
        "token": token,
        "name": request.name.strip(),
        "email": clean_email
    }

@app.post("/login")
def login(request: LoginRequest):
    clean_email = request.email.strip().lower()
    
    # 1. Find user
    user = users_col.find_one({"email": clean_email})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    # 2. Check password hash
    if not bcrypt.checkpw(request.password.encode('utf-8'), user["password"].encode('utf-8')):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    # 3. Issue JWT
    token = jwt.encode({"user": user["email"], "name": user.get("name", "User")}, SECRET_KEY, algorithm="HS256")
    
    return {
        "token": token,
        "name": user.get("name", "User"),
        "email": user["email"]
    }

# ==================== SIDEBAR CHAT ROUTES ====================

@app.get("/chats")
def get_user_chats(authorization: str = Header(None)):
    user_email = get_user_email(authorization)
    user_convos = list(conversations_col.find({"user": user_email}).sort("created_at", -1))
    
    formatted_chats = []
    for c in user_convos:
        formatted_chats.append({
            "id": str(c["_id"]),
            "title": c.get("title", "Untitled Query")
        })
    return formatted_chats

@app.get("/chats/{chat_id}")
def load_specific_chat(chat_id: str, authorization: str = Header(None)):
    get_user_email(authorization)
    history = list(messages_col.find({"chat_id": chat_id}).sort("timestamp", 1))
    clean_history = [{"role": m["role"], "content": m["content"]} for m in history]
    return {"messages": clean_history}

# ==================== AI GENERATION ROUTE ====================

@app.post("/generate")
def generate_sql(request: ChatRequest, authorization: str = Header(None)):
    user_email = get_user_email(authorization)
    current_chat_id = request.chat_id

    try:
        if not current_chat_id:
            raw_prompt = request.messages[-1]["content"] if request.messages else "New SQL Query"
            safe_title = (raw_prompt[:22] + '...') if len(raw_prompt) > 22 else raw_prompt

            new_convo = conversations_col.insert_one({
                "user": user_email,
                "title": safe_title,
                "created_at": datetime.datetime.utcnow()
            })
            current_chat_id = str(new_convo.inserted_id)

        system_instruction = (
            "You are a strict SQL code generator. Return ONLY executable SQL code. "
            "Never use conversational text, introductory remarks, or markdown code blocks."
        )
        ollama_payload = [{"role": "system", "content": system_instruction}] + request.messages

        response = ollama.chat(model="llama3.1", messages=ollama_payload)
        ai_output = response["message"]["content"]

        now = datetime.datetime.utcnow()
        last_user_msg = request.messages[-1]["content"]

        messages_col.insert_many([
            {"chat_id": current_chat_id, "role": "user", "content": last_user_msg, "timestamp": now},
            {"chat_id": current_chat_id, "role": "assistant", "content": ai_output, "timestamp": now}
        ])

        return {
            "sql": ai_output,
            "chat_id": current_chat_id
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Backend Error: {str(e)}")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)