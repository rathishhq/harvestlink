
from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field

from app.database import supabase, supabase_admin, get_user_supabase
from app.services.notification_service import create_notification

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

security = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication token is missing."
        )

    try:
        token = credentials.credentials

        response = supabase.auth.get_user(token)

        if not response.user:
            raise HTTPException(
                status_code=401,
                detail="Invalid authentication token."
            )

        return response.user

    except HTTPException:
        raise

    except Exception as e:
        print("AUTHENTICATION ERROR:", repr(e), flush=True)

        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token."
        )


class FarmerRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str = Field(min_length=8)
    phone: str | None = None
    village: str
    district: str
    address: str | None = None


class ConsumerRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str = Field(min_length=8)
    phone: str | None = None



@router.post("/register-consumer")
def register_consumer(data: ConsumerRegister):
    try:
        response = supabase.auth.sign_up({
            "email": str(data.email),
            "password": data.password,
            "options": {
                "data": {
                    "full_name": data.full_name,
                    "phone": data.phone,
                    "role": "consumer"
                }
            }
        })

        if not response.user:
            raise HTTPException(
                status_code=400,
                detail="Consumer registration could not be completed."
            )

        return {
            "success": True,
            "message": "Consumer registration successful! Please verify your email before signing in.",
            "user_id": str(response.user.id)
        }

    except HTTPException:
        raise

    except Exception as e:
        print("CONSUMER REGISTRATION ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to register consumer. Please check your details."
        )

@router.post("/register")
def register_farmer(data: FarmerRegister):
    try:
        response = supabase.auth.sign_up({
            "email": str(data.email),
            "password": data.password,
            "options": {
                "data": {
                    "full_name": data.full_name,
                    "phone": data.phone,
                    "role": "farmer",
                    "village": data.village,
                    "district": data.district,
                    "address": data.address
                }
            }
        })

        if not response.user:
            raise HTTPException(
                status_code=400,
                detail="Registration could not be completed."
            )

        return {
            "success": True,
            "message": "Registration successful! Please verify your email before signing in.",
            "user_id": str(response.user.id)
        }

    except HTTPException:
        raise

    except Exception as e:
        print("REGISTRATION ERROR:", repr(e), flush=True)

        raise HTTPException(
            status_code=400,
            detail="Unable to register. Please check your details and try again."
        )

class FarmerLogin(BaseModel):
    email: EmailStr
    password: str
class FarmerProfileSetup(BaseModel):
    full_name: str
    phone: str | None = None
    village: str
    district: str
    address: str | None = None

class FarmerProfileUpdate(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    village: str | None = None
    district: str | None = None
    address: str | None = None

@router.post("/login")
def login_farmer(data: FarmerLogin):
    try:
        response = supabase.auth.sign_in_with_password({
            "email": str(data.email),
            "password": data.password
        })

        if not response.session:
            raise HTTPException(
                status_code=401,
                detail="Login failed. Please check your credentials."
            )

        return {
            "success": True,
            "message": "Login successful!",
            "user_id": str(response.user.id),
            "access_token": response.session.access_token,
            "refresh_token": response.session.refresh_token,
            "token_type": "bearer"
        }

    except HTTPException:
        raise

    except Exception as e:
        print("LOGIN ERROR:", repr(e), flush=True)

        raise HTTPException(
            status_code=401,
            detail="Invalid email or password."
        )



@router.get("/profile")
def get_profile(
    current_user=Depends(get_current_user)
):
    """Return the signed-in user's profile and farmer details, when applicable."""
    user_id = str(current_user.id)

    try:
        profile_result = (
            supabase_admin.table("profiles")
            .select("id, full_name, phone, role, created_at")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )

        if not profile_result.data:
            raise HTTPException(
                status_code=404,
                detail="User profile not found."
            )

        farmer_result = (
            supabase_admin.table("farmers")
            .select("id, user_id, village, district, address")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        return {
            "success": True,
            "profile": profile_result.data[0],
            "farmer": farmer_result.data[0] if farmer_result.data else None
        }

    except HTTPException:
        raise
    except Exception as e:
        print("GET PROFILE ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve user profile."
        )

@router.get("/me")
def get_my_account(
    current_user = Depends(get_current_user)
):
    return {
        "success": True,
        "message": "Authenticated user retrieved successfully!",
        "user_id": str(current_user.id),
        "email": current_user.email
    }

@router.post("/setup-farmer-profile")
def setup_farmer_profile(
    data: FarmerProfileSetup,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    current_user=Depends(get_current_user)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        # Check whether the profile already exists
        profile = (
            user_db.table("profiles")
            .select("id, role")
            .eq("id", user_id)
            .execute()
        )

        if not profile.data:
            # Create the farmer's profile
            user_db.table("profiles").insert({
                "id": user_id,
                "full_name": data.full_name,
                "phone": data.phone,
                "role": "farmer"
            }).execute()

        elif profile.data[0]["role"] != "farmer":
            raise HTTPException(
                status_code=403,
                detail="This account is not registered as a farmer."
            )

        # Check whether the farmer record already exists
        farmer = (
            user_db.table("farmers")
            .select("id")
            .eq("user_id", user_id)
            .execute()
        )

        if not farmer.data:
            user_db.table("farmers").insert({
                "user_id": user_id,
                "village": data.village,
                "district": data.district,
                "address": data.address
            }).execute()

        create_notification(
            user_id=user_id,
            event_type="profile_completed",
            title="Farmer profile ready",
            message="Your FarmConnect farmer profile is complete. You can now publish crop listings.",
            related_id=user_id,
            dedupe_key=f"farmer_profile_setup:{user_id}",
        )

        return {
            "success": True,
            "message": "Farmer profile setup completed successfully!",
            "user_id": user_id
        }

    except HTTPException:
        raise
    except Exception as e:
        print("FARMER PROFILE ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to set up farmer profile."
        )
@router.get("/farmer-profile")
def get_farmer_profile(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        profile = (
            user_db.table("profiles")
            .select("*")
            .eq("id", user_id)
            .execute()
        )

        farmer = (
            user_db.table("farmers")
            .select("*")
            .eq("user_id", user_id)
            .execute()
        )

        if not profile.data or not farmer.data:
            raise HTTPException(
                status_code=404,
                detail="Farmer profile not found."
            )

        return {
            "success": True,
            "message": "Farmer profile retrieved successfully!",
            "profile": profile.data[0],
            "farmer": farmer.data[0]
        }

    except HTTPException:
        raise
    except Exception as e:
        print("GET FARMER PROFILE ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve farmer profile."
        )
@router.put("/farmer-profile")
def update_farmer_profile(
    data: FarmerProfileUpdate,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        updates = data.model_dump(exclude_unset=True)

        if not updates:
            raise HTTPException(
                status_code=400,
                detail="No update details provided."
            )

        # Separate profile and farmer details
        profile_updates = {}
        farmer_updates = {}

        for field in ["full_name", "phone"]:
            if field in updates:
                profile_updates[field] = updates[field]

        for field in ["village", "district", "address"]:
            if field in updates:
                farmer_updates[field] = updates[field]

        # Update profiles table
        if profile_updates:
            user_db.table("profiles").update(
                profile_updates
            ).eq("id", user_id).eq("role", "farmer").execute()

        # Update farmers table
        if farmer_updates:
            user_db.table("farmers").update(
                farmer_updates
            ).eq("user_id", user_id).execute()

        return {
            "success": True,
            "message": "Farmer profile updated successfully!"
        }

    except HTTPException:
        raise
    except Exception as e:
        print("UPDATE FARMER PROFILE ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to update farmer profile."
        )
    
class ConsumerProfileUpdate(BaseModel):
    full_name: str | None = None
    phone: str | None = None

@router.get("/consumer-profile")
def get_consumer_profile(
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        result = (
            user_db.table("profiles")
            .select("id, full_name, phone, role, created_at")
            .eq("id", user_id)
            .eq("role", "consumer")
            .single()
            .execute()
        )

        return {
            "success": True,
            "message": "Consumer profile retrieved successfully!",
            "profile": result.data
        }

    except Exception as e:
        print("GET CONSUMER PROFILE ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=404,
            detail="Consumer profile not found."
        )


@router.put("/consumer-profile")
def update_consumer_profile(
    data: ConsumerProfileUpdate,
    current_user=Depends(get_current_user),
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        user_db = get_user_supabase(credentials.credentials)
        user_id = str(current_user.id)

        updates = data.model_dump(exclude_unset=True)

        if not updates:
            raise HTTPException(
                status_code=400,
                detail="No update details provided."
            )

        result = (
            user_db.table("profiles")
            .update(updates)
            .eq("id", user_id)
            .eq("role", "consumer")
            .select("id, full_name, phone, role")
            .execute()
        )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Consumer profile not found."
            )

        return {
            "success": True,
            "message": "Consumer profile updated successfully!",
            "profile": result.data[0]
        }

    except HTTPException:
        raise

    except Exception as e:
        print("UPDATE CONSUMER PROFILE ERROR:", repr(e), flush=True)
        raise HTTPException(
            status_code=400,
            detail="Unable to update consumer profile."
        )
