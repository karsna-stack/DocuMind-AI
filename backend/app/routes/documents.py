import os
import io
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, BackgroundTasks
from fastapi.responses import StreamingResponse
from typing import List, Dict, Any
from backend.app.models import DocumentResponse, DocumentSummaryResponse
from backend.app.database import DBInterface
from backend.app.auth_utils import get_current_user
from backend.app.rag import process_document_pipeline

router = APIRouter(prefix="/documents", tags=["Documents"])

# Valid file types and maximum size (15MB)
ALLOWED_MIME_TYPES = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "image/jpeg",
    "image/png"
]
MAX_FILE_SIZE = 15 * 1024 * 1024  # 15MB

@router.post("/upload", response_model=DocumentResponse)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    # 1. Validate file extension and MIME type
    mime_type = file.content_type
    if mime_type not in ALLOWED_MIME_TYPES:
        # Check by extension if content-type is generic
        ext = os.path.splitext(file.filename)[1].lower()
        ext_map = {
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".txt": "text/plain",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png"
        }
        if ext in ext_map:
            mime_type = ext_map[ext]
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported file format. Supported: PDF, DOCX, TXT, JPG, PNG. Detected: {mime_type}"
            )
            
    # 2. Read content and check file size
    file_bytes = await file.read()
    file_size = len(file_bytes)
    if file_size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File size exceeds the maximum limit of 15MB."
        )
        
    try:
        # 3. Upload file to storage (local folder or Supabase)
        storage_path = DBInterface.upload_file(
            user_id=current_user["id"],
            file_name=file.filename,
            file_content=file_bytes
        )
        
        # 4. Create document record in database
        doc = DBInterface.create_document(
            user_id=current_user["id"],
            name=file.filename,
            file_size=file_size,
            storage_path=storage_path,
            mime_type=mime_type
        )
        
        # 5. Trigger async ingestion processing pipeline
        background_tasks.add_task(process_document_pipeline, doc["id"])
        
        return DocumentResponse(**doc)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to upload document: {str(e)}"
        )

@router.get("/list", response_model=List[DocumentResponse])
async def list_documents(current_user: dict = Depends(get_current_user)):
    try:
        docs = DBInterface.list_documents(current_user["id"])
        return [DocumentResponse(**doc) for doc in docs]
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )

@router.get("/{doc_id}", response_model=DocumentResponse)
async def get_document_details(doc_id: str, current_user: dict = Depends(get_current_user)):
    doc = DBInterface.get_document(doc_id)
    if not doc or doc["user_id"] != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found or access denied."
        )
    return DocumentResponse(**doc)

@router.get("/{doc_id}/summary", response_model=DocumentSummaryResponse)
async def get_document_summary(doc_id: str, current_user: dict = Depends(get_current_user)):
    doc = DBInterface.get_document(doc_id)
    if not doc or doc["user_id"] != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found or access denied."
        )
        
    if doc["status"] != "Completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Document is in state '{doc['status']}'. Summary is only available for Completed documents."
        )
        
    summary = DBInterface.get_summary(doc_id)
    if not summary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Summary not generated yet."
        )
        
    return DocumentSummaryResponse(**summary)

@router.get("/{doc_id}/extraction", response_model=Dict[str, Any])
async def get_document_extraction(doc_id: str, current_user: dict = Depends(get_current_user)):
    doc = DBInterface.get_document(doc_id)
    if not doc or doc["user_id"] != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found or access denied."
        )
        
    if doc["status"] != "Completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Document is in state '{doc['status']}'. Extraction is only available for Completed documents."
        )
        
    extraction = DBInterface.get_extraction(doc_id)
    if not extraction:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Extraction metadata not found."
        )
        
    return extraction

@router.delete("/{doc_id}")
async def delete_document(doc_id: str, current_user: dict = Depends(get_current_user)):
    success = DBInterface.delete_document(doc_id, current_user["id"])
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found, or you do not have permission to delete it."
        )
    return {"message": "Document successfully deleted."}

@router.get("/{doc_id}/download")
async def download_document(doc_id: str, current_user: dict = Depends(get_current_user)):
    doc = DBInterface.get_document(doc_id)
    if not doc or doc["user_id"] != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found or access denied."
        )
        
    try:
        file_bytes = DBInterface.download_file(doc["storage_path"])
        return StreamingResponse(
            io.BytesIO(file_bytes),
            media_type=doc["mime_type"],
            headers={"Content-Disposition": f"attachment; filename={doc['name']}"}
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to download file: {str(e)}"
        )
