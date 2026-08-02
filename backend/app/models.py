from pydantic import BaseModel, EmailStr
from typing import List, Dict, Any, Optional
from datetime import datetime

# --- AUTHENTICATION SCHEMAS ---

class UserRegister(BaseModel):
    email: EmailStr
    password: str
    full_name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserProfile(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    role: str
    created_at: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserProfile

# --- DOCUMENT SCHEMAS ---

class DocumentResponse(BaseModel):
    id: str
    user_id: str
    name: str
    file_size: int
    mime_type: str
    status: str
    category: Optional[str] = None
    confidence_score: Optional[float] = 0.0
    error_message: Optional[str] = None
    created_at: str
    updated_at: str

class DocumentSummaryResponse(BaseModel):
    summary: str
    key_points: List[str]
    important_dates: List[Dict[str, str]]
    entities: List[Dict[str, str]]
    action_items: List[str]

# --- CHAT SCHEMAS ---

class QueryRequest(BaseModel):
    question: str
    document_ids: List[str]

class Citation(BaseModel):
    document_id: str
    document_name: str
    page_number: int
    content_snippet: str

class ChatMessageResponse(BaseModel):
    id: str
    session_id: str
    role: str
    content: str
    citations: List[Dict[str, Any]]
    source_chunks: List[Dict[str, Any]]
    created_at: str

class ChatSessionResponse(BaseModel):
    id: str
    user_id: str
    title: str
    created_at: str
    updated_at: str

# --- COMPARISON SCHEMAS ---

class CompareRequest(BaseModel):
    doc_a_id: str
    doc_b_id: str

class ComparisonResponse(BaseModel):
    id: str
    user_id: str
    doc_a_id: str
    doc_b_id: str
    comparison_results: Dict[str, Any]
    created_at: str

# --- ANALYTICS SCHEMAS ---

class CategoryStat(BaseModel):
    category: str
    count: int

class StatusStat(BaseModel):
    status: str
    count: int

class TrendPoint(BaseModel):
    date: str
    count: int

class TopicStat(BaseModel):
    topic: str
    count: int

class AnalyticsResponse(BaseModel):
    total_documents: int
    total_users: int
    documents_by_category: List[CategoryStat]
    documents_by_status: List[StatusStat]
    upload_trends: List[TrendPoint]
    ai_questions_count: int
    frequent_topics: List[TopicStat]
