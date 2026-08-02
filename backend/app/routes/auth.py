from fastapi import APIRouter, Depends, HTTPException, status
from backend.app.models import UserRegister, UserLogin, Token, UserProfile
from backend.app.database import DBInterface
from backend.app.auth_utils import create_access_token, get_current_user
from backend.app.config import settings

router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.post("/register", response_model=Token)
async def register(user_data: UserRegister):
    try:
        user = DBInterface.register_user(
            email=user_data.email,
            password=user_data.password,
            full_name=user_data.full_name
        )
        
        # If in Mock mode, generate local JWT token
        if settings.USE_LOCAL_MOCK:
            token = create_access_token(data={"sub": user["id"], "email": user["email"], "role": "user"})
            profile = UserProfile(
                id=user["id"],
                email=user["email"],
                full_name=user["full_name"],
                role="user",
                created_at=user.get("created_at", "")
            )
            return Token(access_token=token, token_type="bearer", user=profile)
        else:
            # In live Supabase mode, the signup triggers a confirmation email or registers automatically.
            # However, since Supabase sign_up doesn't log in automatically if confirmation is active,
            # we prompt the user to log in after registering. For seamless UX, let's sign them in:
            login_res = DBInterface.login_user(user_data.email, user_data.password)
            profile = UserProfile(
                id=login_res["id"],
                email=login_res["email"],
                full_name=login_res["full_name"],
                role=login_res["role"],
                created_at=""
            )
            return Token(access_token=login_res["access_token"], token_type="bearer", user=profile)
            
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

@router.post("/login", response_model=Token)
async def login(credentials: UserLogin):
    try:
        login_res = DBInterface.login_user(credentials.email, credentials.password)
        
        if settings.USE_LOCAL_MOCK:
            token = create_access_token(data={"sub": login_res["id"], "email": login_res["email"], "role": login_res["role"]})
            profile = UserProfile(
                id=login_res["id"],
                email=login_res["email"],
                full_name=login_res["full_name"],
                role=login_res["role"],
                created_at=login_res.get("created_at", "")
            )
            return Token(access_token=token, token_type="bearer", user=profile)
        else:
            profile = UserProfile(
                id=login_res["id"],
                email=login_res["email"],
                full_name=login_res["full_name"],
                role=login_res["role"],
                created_at=""
            )
            return Token(access_token=login_res["access_token"], token_type="bearer", user=profile)
            
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

@router.get("/profile", response_model=UserProfile)
async def get_profile(current_user: dict = Depends(get_current_user)):
    try:
        profile = DBInterface.get_user_profile(current_user["id"])
        return UserProfile(
            id=profile["id"],
            email=profile["email"],
            full_name=profile.get("full_name"),
            role=profile.get("role", "user"),
            created_at=profile.get("created_at", "")
        )
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
