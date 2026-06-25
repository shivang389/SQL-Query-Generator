import ollama
import psycopg2
import os
from dotenv import load_dotenv

# Load database credentials
load_dotenv()

def generate_sql_query(user_prompt):
    print(f"\n🧠 1. Thinking about: '{user_prompt}'")
    
    system_instructions = """
    You are an expert PostgreSQL database assistant. 
    Your ONLY job is to take the user's natural language request and convert it into a valid PostgreSQL query.
    
    The database has ONE table named 'Employee' with the following schema:
    - Emp_ID (SERIAL PRIMARY KEY)
    - Name (VARCHAR)
    - Department (VARCHAR)
    - Salary (NUMERIC)
    
    Rules:
    1. Only return the raw SQL code.
    2. Do NOT wrap the SQL in markdown formatting (like ```sql).
    3. Do NOT provide any explanations, just the query.
    """
    
    try:
        response = ollama.chat(
            model='llama3.1', 
            messages=[
                {'role': 'system', 'content': system_instructions},
                {'role': 'user', 'content': user_prompt}
            ]
        )
        
        generated_sql = response['message']['content'].strip()
        print(f"✅ 2. AI Generated Query: {generated_sql}")
        return generated_sql
        
    except Exception as e:
        print(f"❌ Error connecting to AI: {e}")
        return None

def execute_sql(query):
    print("⚡ 3. Executing query in PostgreSQL...")
    try:
        conn = psycopg2.connect(
            dbname=os.getenv("DB_NAME"),
            user=os.getenv("DB_USER"),
            password=os.getenv("DB_PASSWORD"),
            host=os.getenv("DB_HOST"),
            port=os.getenv("DB_PORT")
        )
        cursor = conn.cursor()
        
        # Run the AI-generated query
        cursor.execute(query)
        results = cursor.fetchall()
        
        print("\n🎯 4. Final Results from Database:")
        print("-" * 50)
        if not results:
            print("No matching records found.")
        else:
            for row in results:
                print(row)
        print("-" * 50)
        
        cursor.close()
        conn.close()
        
        # We return the results so the API can send them to the frontend
        return results

    except Exception as e:
        print(f"\n❌ Database Execution Failed: {e}")
        # We return the error so the API can show it if something breaks
        return str(e)

# Run the Full Loop! (Only runs if you execute agent.py directly in the terminal)
if __name__ == "__main__":
    test_question = "Show all employees in the IT department who make more than 50,000"
    
    # Step 1: Generate the query
    sql = generate_sql_query(test_question)
    
    # Step 2: If we got a query, run it!
    if sql:
        execute_sql(sql)