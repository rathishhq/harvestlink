
from fastapi import APIRouter, HTTPException, Query
from typing import Any, Literal
from app.database import supabase, supabase_admin

router = APIRouter(
    prefix="/api/marketplace",
    tags=["Public Marketplace"]
)


def _enrich_listings_with_farmer_contact(
    listings: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Attach public farmer contact fields (full_name, phone, village, district, address).

    Uses supabase_admin because anon role lacks SELECT permission on profiles
    and on farmers.user_id / farmers.address. Only public contact fields are
    exposed to consumers.
    """
    if not listings:
        return listings

    farmer_ids = list(
        {row["farmer_id"] for row in listings if row.get("farmer_id")}
    )

    farmers_by_id: dict[str, dict[str, Any]] = {}
    profiles_by_id: dict[str, dict[str, Any]] = {}

    if farmer_ids:
        farmers_res = (
            supabase_admin.table("farmers")
            .select("id, user_id, village, district, address")
            .in_("id", farmer_ids)
            .execute()
        )
        farmers_by_id = {
            row["id"]: row
            for row in (farmers_res.data or [])
            if row.get("id")
        }

        user_ids = list(
            {
                row["user_id"]
                for row in farmers_by_id.values()
                if row.get("user_id")
            }
        )
        if user_ids:
            profiles_res = (
                supabase_admin.table("profiles")
                .select("id, full_name, phone")
                .in_("id", user_ids)
                .execute()
            )
            profiles_by_id = {
                row["id"]: row
                for row in (profiles_res.data or [])
                if row.get("id")
            }

    enriched: list[dict[str, Any]] = []
    for item in listings:
        row = dict(item)
        existing_farmer = row.get("farmers")
        farmer_base = dict(existing_farmer) if isinstance(existing_farmer, dict) else {}

        farmer_id = row.get("farmer_id")
        farmer_record = farmers_by_id.get(farmer_id, {}) if farmer_id else {}
        user_id = farmer_record.get("user_id")
        profile_record = profiles_by_id.get(user_id, {}) if user_id else {}

        village = farmer_record.get("village") or farmer_base.get("village")
        district = farmer_record.get("district") or farmer_base.get("district")
        address = farmer_record.get("address")

        if farmer_base or farmer_record or profile_record:
            row["farmers"] = {
                "full_name": profile_record.get("full_name"),
                "phone": profile_record.get("phone"),
                "village": village,
                "district": district,
                "address": address,
            }
        enriched.append(row)

    return enriched


def _matches_marketplace_search(listing: dict[str, Any], query_text: str) -> bool:
    """Match search query against crop_name, listing_name, farmer village, or district."""
    q = query_text.lower()
    crop = listing.get("crops") if isinstance(listing.get("crops"), dict) else {}
    farmer = listing.get("farmers") if isinstance(listing.get("farmers"), dict) else {}

    candidates = [
        crop.get("crop_name"),
        listing.get("listing_name"),
        farmer.get("village"),
        farmer.get("district"),
    ]
    return any(isinstance(val, str) and q in val.lower() for val in candidates)


@router.get("/")
def get_marketplace_listings(
    search: str | None = Query(
        default=None,
        min_length=1,
        max_length=100,
        description="Search products by crop name, listing name, farmer village, or district"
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
                farmer_id,
                listing_name,
                price,
                quantity,
                unit,
                location,
                harvest_date,
                is_organic,
                description,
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

        start = (page - 1) * page_size
        end = start + page_size - 1

        if search:
            # PostgREST .or_() cannot span root + multiple embedded tables
            # (crops.crop_name, listings.listing_name, farmers.village, farmers.district),
            # so we filter the category/price/sort-filtered set in Python and paginate accurately.
            result = query.execute()
            raw_rows = result.data or []
            filtered_rows = [
                row for row in raw_rows if _matches_marketplace_search(row, search)
            ]
            total = len(filtered_rows)
            paged_rows = filtered_rows[start : end + 1]
            listings = _enrich_listings_with_farmer_contact(paged_rows)
        else:
            result = query.range(start, end).execute()
            total = result.count if result.count is not None else 0
            listings = _enrich_listings_with_farmer_contact(result.data or [])

        return {
            "success": True,
            "count": len(listings),
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": (total + page_size - 1) // page_size,
            "listings": listings
        }

    except HTTPException:
        raise

    except Exception as e:
        print("MARKETPLACE ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load marketplace listings."
        )


@router.get("/{listing_id}")
def get_marketplace_listing(listing_id: str):
    """Fetch one approved, available listing for the public product detail page."""
    try:
        result = (
            supabase.table("listings")
            .select(
                """
                id,
                farmer_id,
                listing_name,
                price,
                quantity,
                unit,
                location,
                harvest_date,
                is_organic,
                description,
                image_url,
                availability,
                approval_status,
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
                """
            )
            .eq("id", listing_id)
            .eq("approval_status", "approved")
            .eq("availability", "available")
            .limit(1)
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Listing not found or is not currently available."
            )

        enriched = _enrich_listings_with_farmer_contact([result.data[0]])

        return {
            "success": True,
            "listing": enriched[0]
        }

    except HTTPException:
        raise
    except Exception as e:
        print("MARKETPLACE DETAIL ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to load this marketplace listing."
        )
