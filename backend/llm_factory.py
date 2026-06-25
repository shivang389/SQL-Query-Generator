import os
from dotenv import load_dotenv
from pydantic import BaseModel

# Load environment variables
load_dotenv()

# Check our toggle from the .env file
USE_LOCAL_LLM = os.getenv("USE_LOCAL_LLM", "true").lower() == "true"

def get_structured_llm(output_schema: BaseModel, role_type: str = "engineer"):
    """
    Returns an LLM forced to output a strict JSON Pydantic schema.
    Switches between Local Ollama and Gemini Cloud automatically.
    """
    if USE_LOCAL_LLM:
        from langchain_ollama import ChatOllama
        
        # Track 1: Fast Secretary | Track 2: Heavy Engineer
        model_name = "qwen2.5:3b" if role_type == "secretary" else "qwen2.5-coder:8b"
        print(f"🔌 [LLM FACTORY]: Using Local Ollama ({model_name})")
        
        llm = ChatOllama(model=model_name, temperature=0.0)
    else:
        from langchain_google_genai import ChatGoogleGenAI
        
        # Track 1: Fast Secretary | Track 2: Heavy Engineer
        model_name = "gemini-2.5-flash" if role_type == "secretary" else "gemini-1.5-pro"
        print(f"☁️ [LLM FACTORY]: Using Google Gemini Cloud ({model_name})")
        
        # Automatically looks for the GEMINI_API_KEY env variable
        llm = ChatGoogleGenAI(model=model_name, temperature=0.0)

    # Force the model to output the exact Python structure we need
    return llm.with_structured_output(output_schema)