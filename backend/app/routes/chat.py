from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from backend.app.models import ChatMessageResponse, ChatSessionResponse
from backend.app.database import DBInterface
from backend.app.auth_utils import get_current_user
from backend.app.rag import query_rag_system

router = APIRouter(prefix="/chat", tags=["Chat"])

class CreateSessionRequest(BaseModel):
    title: str = "New Conversation"

class SendMessageRequest(BaseModel):
    question: str
    document_ids: List[str]

@router.get("/sessions", response_model=List[ChatSessionResponse])
async def get_sessions(current_user: dict = Depends(get_current_user)):
    try:
        sessions = DBInterface.list_chat_sessions(current_user["id"])
        return [ChatSessionResponse(**sess) for sess in sessions]
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.post("/sessions", response_model=ChatSessionResponse)
async def create_session(
    payload: CreateSessionRequest,
    current_user: dict = Depends(get_current_user)
):
    try:
        sess = DBInterface.create_chat_session(
            user_id=current_user["id"],
            title=payload.title
        )
        return ChatSessionResponse(**sess)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.get("/sessions/{session_id}/messages", response_model=List[ChatMessageResponse])
async def get_messages(
    session_id: str,
    current_user: dict = Depends(get_current_user)
):
    # 1. Verify session ownership
    sess = DBInterface.get_chat_session(session_id)
    if not sess or sess["user_id"] != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation history not found or access denied."
        )
        
    try:
        messages = DBInterface.list_chat_messages(session_id)
        return [ChatMessageResponse(**msg) for msg in messages]
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.post("/sessions/{session_id}/query", response_model=ChatMessageResponse)
async def ask_rag_question(
    session_id: str,
    payload: SendMessageRequest,
    current_user: dict = Depends(get_current_user)
):
    # 1. Verify session ownership
    sess = DBInterface.get_chat_session(session_id)
    if not sess or sess["user_id"] != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found or access denied."
        )
        
    # 2. Verify all document ownerships
    for doc_id in payload.document_ids:
        doc = DBInterface.get_document(doc_id)
        if not doc or doc["user_id"] != current_user["id"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Access denied or invalid document: {doc_id}"
            )
            
    try:
        # 3. Add user message to database
        DBInterface.add_chat_message(
            session_id=session_id,
            role="user",
            content=payload.question
        )
        
        # 4. Run RAG workflow
        rag_res = query_rag_system(
            document_ids=payload.document_ids,
            question=payload.question
        )
        
        # 5. Add assistant message with citations to database
        msg = DBInterface.add_chat_message(
            session_id=session_id,
            role="assistant",
            content=rag_res["answer"],
            citations=rag_res["citations"],
            source_chunks=rag_res["source_chunks"]
        )
        
        # If the session has a default title, rename it based on the first question
        if sess["title"] == "New Conversation":
            # Set title to first 40 chars of question
            title = payload.question[:40] + ("..." if len(payload.question) > 40 else "")
            # Update session title in SQLite or Supabase
            if settings.USE_LOCAL_MOCK:
                from backend.app.database import get_sqlite_conn
                conn = get_sqlite_conn()
                cursor = conn.cursor()
                cursor.execute("UPDATE chat_sessions SET title = ? WHERE id = ?", (title, session_id))
                conn.commit()
                conn.close()
            else:
                from backend.app.database import supabase_client
                supabase_client.table("chat_sessions").update({"title": title}).eq("id", session_id).execute()
        
        return ChatMessageResponse(**msg)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error in RAG process: {str(e)}"
        )
