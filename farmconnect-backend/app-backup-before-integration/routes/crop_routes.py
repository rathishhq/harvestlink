
from fastapi import APIRouter, HTTPException
from app.database import supabase

router = APIRouter(prefix="/api/crops", tags=["Crops"])


@router.get("")
def get_crops():
    try:
        response = (
            supabase.table("crops")
            .select("*")
            .order("crop_name")
            .execute()
        )

        return {
            "success": True,
            "count": len(response.data),
            "data": response.data
        }

    except Exception as e:
        print("SUPABASE ERROR:", repr(e), flush=True)

        raise HTTPException(
            status_code=500,
            detail="Unable to fetch crops from database"
        )
