from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from jose import jwt, JWTError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from backend.app.config import settings
from backend.app.database import DBInterface, supabase_client

security_scheme = HTTPBearer()

def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """Creates a local JWT access token for mock mode."""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)
    return encoded_jwt

def verify_access_token(token: str) -> Dict[str, Any]:
    """Decodes and validates the access token, returning the user payload."""
    if settings.USE_LOCAL_MOCK:
        try:
            payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
            user_id: str = payload.get("sub")
            email: str = payload.get("email")
            if user_id is None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid token content."
                )
            return {"id": user_id, "email": email, "role": payload.get("role", "user")}
        except JWTError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token has expired or is invalid."
            )
    else:
        # Supabase mode token verification
        try:
            # We call supabase.auth.get_user using the token
            res = supabase_client.auth.get_user(token)
            if not res.user:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid Supabase Auth token."
                )
            
            # Fetch profile to check role
            role = "user"
            try:
                profile = DBInterface.get_user_profile(res.user.id)
                role = profile.get("role", "user")
            except Exception:
                pass
                
            return {
                "id": res.user.id,
                "email": res.user.email,
                "role": role
            }
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Supabase auth check failed: {str(e)}"
            )

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security_scheme)) -> Dict[str, Any]:
    """FastAPI dependency to extract and authenticate the current user from Bearer credentials."""
    token = credentials.credentials
    return verify_access_token(token)
