
import uuid

import httpx

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
)

from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.routes.auth_routes import get_current_user
from app.database import supabase_admin
from app.config import SUPABASE_URL, SUPABASE_KEY


router = APIRouter(
    prefix="/api/images",
    tags=["Product Images"]
)

security = HTTPBearer(auto_error=False)

BUCKET_NAME = "crop-images"
MAX_FILE_SIZE = 5 * 1024 * 1024

ALLOWED_TYPES = {
    "image/jpeg": ("jpg", b"\xff\xd8\xff"),
    "image/png": ("png", b"\x89PNG\r\n\x1a\n"),
    "image/webp": ("webp", None),
}


@router.post("/upload")
async def upload_crop_image(
    file: UploadFile = File(...),
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication token is missing."
        )

    user_id = str(current_user.id)

    profile = (
        supabase_admin.table("profiles")
        .select("role")
        .eq("id", user_id)
        .execute()
    )

    if not profile.data or profile.data[0]["role"] != "farmer":
        raise HTTPException(
            status_code=403,
            detail="Only farmers can upload crop images."
        )

    content_type = file.content_type

    if content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only JPEG, PNG and WebP images are allowed."
        )

    image_bytes = await file.read(MAX_FILE_SIZE + 1)

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail="The uploaded image is empty."
        )

    if len(image_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Image size must not exceed 5 MB."
        )

    extension, signature = ALLOWED_TYPES[content_type]

    if content_type == "image/webp":
        valid_image = (
            len(image_bytes) >= 12
            and image_bytes[:4] == b"RIFF"
            and image_bytes[8:12] == b"WEBP"
        )
    else:
        valid_image = image_bytes.startswith(signature)

    if not valid_image:
        raise HTTPException(
            status_code=400,
            detail="File content does not match its image type."
        )

    file_name = f"{uuid.uuid4().hex}.{extension}"
    file_path = f"{user_id}/{file_name}"

    upload_url = (
        f"{SUPABASE_URL}/storage/v1/object/"
        f"{BUCKET_NAME}/{file_path}"
    )

    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {credentials.credentials}",
        "Content-Type": content_type,
        "x-upsert": "false",
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                upload_url,
                headers=headers,
                content=image_bytes,
            )

        if response.is_error:
            print(
                "STORAGE UPLOAD ERROR:",
                response.status_code,
                response.text[:500],
                flush=True,
            )

            raise HTTPException(
                status_code=502,
                detail="Supabase Storage rejected the image upload."
            )

        public_url = (
            f"{SUPABASE_URL}/storage/v1/object/public/"
            f"{BUCKET_NAME}/{file_path}"
        )

        return {
            "success": True,
            "message": "Crop image uploaded successfully!",
            "image": {
                "file_name": file_name,
                "file_path": file_path,
                "image_url": public_url,
                "content_type": content_type,
                "size_bytes": len(image_bytes),
            }
        }

    except HTTPException:
        raise

    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Could not connect to Supabase Storage."
        )

    finally:
        await file.close()
