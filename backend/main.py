from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
import agent  

# Initialize the API
app = FastAPI(title="QueryPulse API")

# Allow the React frontend to talk to this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class UserPrompt(BaseModel):
    prompt: str

@app.post("/api/ask")
async def ask_database(request: UserPrompt):
    try:
        sql_query = agent.generate_sql_query(request.prompt)
        
        if not sql_query:
            raise HTTPException(status_code=500, detail="Failed to generate SQL")
        
        db_results = agent.execute_sql(sql_query)
        
        return {
            "status": "success",
            "query_executed": sql_query,
            "data": db_results
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# --- BYPASS WINDOWS COMMAND LINE ---
# This tells Python to start the web server automatically
if __name__ == "__main__":
    import uvicorn
    print("🚀 Starting FastAPI server on port 8000...")
    uvicorn.run(app, host="127.0.0.1", port=8000)