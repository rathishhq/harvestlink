
from fastapi import APIRouter, HTTPException, Query
from typing import Literal
from app.database import supabase

router = APIRouter(
    prefix="/api/marketplace",
    tags=["Public Marketplace"]
)


@router.get("/")
def get_marketplace_listings(
    search: str | None = Query(
        default=None,
        min_length=1,
        max_length=100,
        description="Search products by crop name"
    ),
    category: str | None = Query(
        default=None,
        min_length=1,
        max_length=50,
        description="Filter by crop category"
    ),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    sort_by: Literal["newest", "price_low", "price_high"] = "newest",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=50)
):
    try:
        # Clean search inputs
        search = search.strip() if search else None
        category = category.strip() if category else None

        # Validate price range
        if (
            min_price is not None
            and max_price is not None
            and min_price > max_price
        ):
            raise HTTPException(
                status_code=422,
                detail="Minimum price cannot exceed maximum price."
            )

        # Fetch only approved and available listings
        query = (
            supabase.table("listings")
            .select(
                """
                id,
                price,
                quantity,
                unit,
                image_url,
                availability,
                created_at,
                crops!inner (
                    crop_name,
                    category,
                    description
                ),
                farmers (
                    village,
                    district
                )
                """,
                count="exact"
            )
            .eq("approval_status", "approved")
            .eq("availability", "available")
        )

        # Search by crop name
        if search:
            query = query.ilike(
                "crops.crop_name",
                f"%{search}%"
            )

        # Filter by crop category
        if category:
            query = query.ilike(
                "crops.category",
                category
            )

        # Filter by price
        if min_price is not None:
            query = query.gte("price", min_price)

        if max_price is not None:
            query = query.lte("price", max_price)

        # Sort marketplace results
        if sort_by == "price_low":
            query = query.order("price", desc=False)

        elif sort_by == "price_high":
            query = query.order("price", desc=True)

        else:
            query = query.order("created_at", desc=True)

        # Pagination
        start = (page - 1) * page_size
        end = start + page_size - 1

        result = query.range(start, end).execute()

        total = result.count if result.count is not None else 0

        return {
            "success": True,
            "count": len(result.data),
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": (total + page_size - 1) // page_size,
            "listings": result.data
        }

    except HTTPException:
        raise

    except Exception as e:
        print("MARKETPLACE ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load marketplace listings."
        )
