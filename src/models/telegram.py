from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, func
from src.models.base import Base

class TelegramLink(Base):
    __tablename__ = "telegram_links"
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    token = Column(String, unique=True, nullable=False, index=True)
    created_at = Column(DateTime, default=func.now())
    expires_at = Column(DateTime, nullable=False)
