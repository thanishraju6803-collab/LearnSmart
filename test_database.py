
from database import supabase

try:
    result = (
        supabase
        .table("subjects")
        .select("id, name")
        .limit(5)
        .execute()
    )

    print("Database connection successful!")
    print("Subjects found:", result.data)

except Exception as error:
    print("Database connection failed.")
    print("Error:", error)
