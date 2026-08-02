from fastapi import APIRouter, Depends, HTTPException, status
from backend.app.models import CompareRequest, ComparisonResponse
from backend.app.database import DBInterface
from backend.app.auth_utils import get_current_user
from backend.app.gemini_helper import compare_documents_ai

router = APIRouter(prefix="/compare", tags=["Document Comparison"])

@router.post("", response_model=ComparisonResponse)
async def compare_documents(
    payload: CompareRequest,
    current_user: dict = Depends(get_current_user)
):
    doc_a_id = payload.doc_a_id
    doc_b_id = payload.doc_b_id
    
    # 1. Validate documents ownership
    doc_a = DBInterface.get_document(doc_a_id)
    doc_b = DBInterface.get_document(doc_b_id)
    
    if not doc_a or doc_a["user_id"] != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document A ({doc_a_id}) not found or access denied."
        )
        
    if not doc_b or doc_b["user_id"] != current_user["id"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document B ({doc_b_id}) not found or access denied."
        )
        
    # 2. Check if both are processed
    if doc_a["status"] != "Completed" or doc_b["status"] != "Completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both documents must be processed successfully before comparison."
        )
        
    try:
        # 3. Check if comparison already exists
        existing = DBInterface.get_comparison(current_user["id"], doc_a_id, doc_b_id)
        if existing:
            return ComparisonResponse(**existing)
            
        # 4. Fetch full text chunks for both documents to feed into LLM
        # For mock, we can get chunks and combine
        # In SQLite or Supabase, let's select all chunks sorted by index
        def get_full_text(doc_id):
            if hasattr(DBInterface, "get_sqlite_conn") and not doc_a.get("use_supabase"):
                from backend.app.database import get_sqlite_conn
                conn = get_sqlite_conn()
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT content FROM document_chunks WHERE document_id = ? ORDER BY chunk_index ASC",
                    (doc_id,)
                )
                chunks = [row["content"] for row in cursor.fetchall()]
                conn.close()
                return "\n\n".join(chunks)
            else:
                from backend.app.database import supabase_client
                res = supabase_client.table("document_chunks")\
                    .select("content")\
                    .eq("document_id", doc_id)\
                    .order("chunk_index", desc=False)\
                    .execute()
                return "\n\n".join(chunk["content"] for chunk in res.data)
                
        text_a = get_full_text(doc_a_id)
        text_b = get_full_text(doc_b_id)
        
        # 5. Call Gemini Comparison
        comparison_results = compare_documents_ai(
            doc_a_name=doc_a["name"],
            doc_a_text=text_a,
            doc_b_name=doc_b["name"],
            doc_b_text=text_b
        )
        
        # 6. Save results to database
        comp = DBInterface.save_comparison(
            user_id=current_user["id"],
            doc_a_id=doc_a_id,
            doc_b_id=doc_b_id,
            comparison_results=comparison_results
        )
        
        return ComparisonResponse(**comp)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to perform document comparison: {str(e)}"
        )
