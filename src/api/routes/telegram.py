import os
import secrets
from datetime import datetime, timedelta
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from src.api.auth import get_db, get_current_user
from src.models import User
from src.models.telegram import TelegramLink
from src.api.schemas import TelegramLinkResponse, TelegramStatusResponse

load_dotenv()

router = APIRouter(prefix="/telegram", tags=["Telegram"])

TELEGRAM_BOT_USERNAME = os.getenv("TELEGRAM_BOT_USERNAME", "MovieRecommenderBot").lstrip("@")

@router.get("/link", response_model=TelegramLinkResponse)
def generate_telegram_link(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    # Clean up old tokens for this user
    db.query(TelegramLink).filter(TelegramLink.user_id == current_user.id).delete()
    
    token = secrets.token_urlsafe(16)
    expires_at = datetime.utcnow() + timedelta(minutes=30)
    
    link = TelegramLink(
        user_id=current_user.id,
        token=token,
        expires_at=expires_at
    )
    db.add(link)
    db.commit()
    
    return TelegramLinkResponse(
        url=f"https://t.me/{TELEGRAM_BOT_USERNAME}?start={token}",
        expires_in=1800
    )

@router.get("/status", response_model=TelegramStatusResponse)
def get_telegram_status(current_user: User = Depends(get_current_user)):
    return TelegramStatusResponse(
        connected=current_user.telegram_chat_id is not None,
        telegram_chat_id=current_user.telegram_chat_id
    )

@router.post("/disconnect")
def disconnect_telegram(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not current_user.telegram_chat_id:
        raise HTTPException(status_code=400, detail="Telegram account is not connected")
        
    current_user.telegram_chat_id = None
    db.commit()
    return {"status": "success", "message": "Telegram account disconnected"}
