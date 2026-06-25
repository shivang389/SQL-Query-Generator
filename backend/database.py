import os
import psycopg2
from psycopg2 import pool
from dotenv import load_dotenv

# Load secrets from .env
load_dotenv()

# 1. Initialize a thread-safe connection pool
# We use a try-except block so your Python server doesn't crash if PostgreSQL isn't running yet.
try:
    connection_pool = psycopg2.pool.SimpleConnectionPool(
        1,  # Minimum connections
        10, # Maximum connections
        host=os.getenv("DB_HOST", "localhost"),
        port=os.getenv("DB_PORT", "5432"),
        database=os.getenv("DB_NAME", "optimizer_db"),
        user=os.getenv("DB_USER", "postgres"),
        password=os.getenv("DB_PASSWORD", "")
    )
    print("✨ [DATABASE]: PostgreSQL Connection Pool initialized successfully.")
except Exception as e:
    print(f"⚠️ [DATABASE WARNING]: Failed to connect to PostgreSQL: {e}")
    print("💡 Make sure your PostgreSQL server is running and credentials match .env")
    connection_pool = None

def get_connection():
    if connection_pool:
        return connection_pool.getconn()
    raise Exception("Database connection pool is not initialized.")

def release_connection(conn):
    if connection_pool and conn:
        connection_pool.putconn(conn)

# 2. System Initialization: Create Chat Records Tables
def init_system_tables():
    """Creates the structural tables for managing chat records securely."""
    if not connection_pool:
        return
        
    conn = get_connection()
    cursor = conn.cursor()
    try:
        # Table to track unique user chat threads
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS chat_sessions (
                session_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id VARCHAR(255) NOT NULL,
                title VARCHAR(100) DEFAULT 'New Query Session',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        """)
        
        # Table to store individual turns with metadata optimization costs
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS chat_messages (
                message_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                session_id UUID REFERENCES chat_sessions(session_id) ON DELETE CASCADE,
                sender_type VARCHAR(20) NOT NULL, -- 'user' or 'assistant'
                raw_text TEXT NOT NULL,
                final_sql TEXT,
                execution_cost NUMERIC,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        """)
        conn.commit()
        print("🧱 [DATABASE]: Core chat logs tables verified/created.")
    except Exception as e:
        conn.rollback()
        print(f"❌ [DATABASE ERROR]: Failed to create core system tables: {e}")
    finally:
        cursor.close()
        release_connection(conn)

# 3. Security Execution Sandbox Layer
def execute_user_query_safely(user_id: str, generated_sql: str):
    """
    Switches role context to the specific user's schema sandbox,
    runs an EXPLAIN PLAN to capture optimization cost metrics, 
    and immediately rolls back context.
    """
    conn = get_connection()
    cursor = conn.cursor()
    try:
        # Step A: Drop database privileges to match the specific user role identity
        cursor.execute(f'SET ROLE "user_{user_id}";')
        
        # Step B: Direct default table pointer to their dedicated private schema space
        cursor.execute(f'SET search_path TO "schema_user_{user_id}";')
        
        # Step C: Profile performance (EXPLAIN prevents destructive execution)
        cursor.execute(f"EXPLAIN (FORMAT JSON) {generated_sql}")
        explain_output = cursor.fetchone()
        
        plan_data = explain_output[0][0]["Plan"]
        total_cost = plan_data["Total Cost"]
        
        return {"success": True, "cost": total_cost, "plan": plan_data}
        
    except psycopg2.errors.InsufficientPrivilege:
        conn.rollback()
        return {"success": False, "error": "SECURITY SHIELD: Cross-user boundary access rejected."}
    except Exception as e:
        conn.rollback()
        return {"success": False, "error": str(e)}
    finally:
        # Step D: ALWAYS clear execution context before returning connection to pool
        cursor.execute("RESET ROLE;")
        cursor.execute("RESET search_path;")
        conn.commit()
        cursor.close()
        release_connection(conn)

# Execute system table provisioning on initial script load
if connection_pool:
    init_system_tables()