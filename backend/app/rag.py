import re
import traceback
from typing import List, Dict, Any, Tuple
from backend.app.database import DBInterface
from backend.app.ocr import extract_document_pages
from backend.app.gemini_helper import (
    classify_document,
    extract_information,
    generate_summary,
    generate_embedding,
    generate_rag_answer
)

def chunk_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> List[str]:
    """Splits text into overlapping chunks of a given character size."""
    if len(text) <= chunk_size:
        return [text]
        
    chunks = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        # Try to find a sentence boundary nearby to make chunks cleaner
        if end < len(text):
            # Look back up to 100 characters for a period, exclamation, or question mark
            boundary = -1
            for i in range(end, max(end - 100, start), -1):
                if text[i] in [".", "!", "?", "\n"]:
                    boundary = i
                    break
            if boundary != -1:
                end = boundary + 1
                
        chunks.append(text[start:end].strip())
        start = end - overlap
        # Prevent infinite loop
        if start >= len(text) or end == len(text):
            break
            
    return [c for c in chunks if len(c) > 10]

def process_document_pipeline(doc_id: str) -> None:
    """Runs the complete ingestion pipeline for a document asynchronously."""
    try:
        # 1. Fetch document record
        doc = DBInterface.get_document(doc_id)
        if not doc:
            print(f"[Pipeline] Document {doc_id} not found in database.")
            return
            
        print(f"[Pipeline] Starting processing for document: {doc['name']}")
        DBInterface.update_document_status(doc_id, "Processing")
        
        # 2. Extract pages (text extraction + OCR if scanned)
        # Note: doc['storage_path'] contains the absolute local path or Supabase path.
        # We need to download the file if running against live Supabase storage
        local_path = doc["storage_path"]
        is_temp = False
        
        # If in Supabase mode, we download to a temp file
        from backend.app.config import settings
        if not settings.USE_LOCAL_MOCK:
            file_bytes = DBInterface.download_file(doc["storage_path"])
            # Save temporarily
            temp_dir = os.path.join(settings.LOCAL_STORAGE_DIR, "temp")
            os.makedirs(temp_dir, exist_ok=True)
            local_path = os.path.join(temp_dir, f"temp_{doc_id}_{doc['name']}")
            with open(local_path, "wb") as f:
                f.write(file_bytes)
            is_temp = True

        pages = extract_document_pages(local_path)
        
        # Clean up temp file if needed
        if is_temp and os.path.exists(local_path):
            try:
                os.remove(local_path)
            except Exception:
                pass

        # 3. Classify document (use first page or combined text)
        full_text = "\n\n".join(page["content"] for page in pages)
        
        print(f"[Pipeline] Classifying document...")
        classification = classify_document(full_text)
        category = classification["category"]
        confidence = classification["confidence_score"]
        print(f"[Pipeline] Classified as '{category}' (confidence: {confidence})")
        
        # 4. Extract Structured Info based on classification
        print(f"[Pipeline] Extracting structured information...")
        extracted_data = extract_information(full_text, category)
        DBInterface.save_extraction(doc_id, extracted_data)
        
        # 5. Generate summary
        print(f"[Pipeline] Generating executive summary...")
        summary_data = generate_summary(full_text)
        DBInterface.save_summary(
            doc_id=doc_id,
            summary=summary_data["summary"],
            key_points=summary_data["key_points"],
            important_dates=summary_data["important_dates"],
            entities=summary_data["entities"],
            action_items=summary_data["action_items"]
        )
        
        # 6. Chunk text and generate embeddings
        print(f"[Pipeline] Chunking and embedding text...")
        chunk_records = []
        chunk_idx = 0
        
        for page in pages:
            page_num = page["page_number"]
            page_content = page["content"]
            page_chunks = chunk_text(page_content)
            
            for content_chunk in page_chunks:
                embedding = generate_embedding(content_chunk)
                chunk_records.append({
                    "content": content_chunk,
                    "page_number": page_num,
                    "chunk_index": chunk_idx,
                    "embedding": embedding
                })
                chunk_idx += 1
                
        DBInterface.add_document_chunks(doc_id, chunk_records)
        
        # 7. Update status to Completed
        DBInterface.update_document_status(
            doc_id=doc_id,
            status="Completed",
            category=category,
            confidence_score=confidence
        )
        print(f"[Pipeline] Ingestion successfully completed for document: {doc['name']}")
        
    except Exception as e:
        error_msg = f"Ingestion pipeline error: {str(e)}\n{traceback.format_exc()}"
        print(f"[Pipeline] ERROR processing document {doc_id}: {error_msg}")
        DBInterface.update_document_status(doc_id, "Failed", error_message=str(e))

def query_rag_system(document_ids: List[str], question: str) -> Dict[str, Any]:
    """Retrieves context chunks, queries LLM, and builds answer citations."""
    if not document_ids:
        return {
            "answer": "Please select at least one document to ask a question.",
            "citations": [],
            "source_chunks": []
        }
        
    # 1. Generate query embedding
    query_vector = generate_embedding(question)
    
    # 2. Search for similar chunks across selected documents
    matching_chunks = DBInterface.search_similar_chunks(
        doc_ids=document_ids,
        query_embedding=query_vector,
        limit=5
    )
    
    if not matching_chunks:
        return {
            "answer": "I could not find this information in the uploaded documents.",
            "citations": [],
            "source_chunks": []
        }
        
    # 3. Build context blocks and source list
    context_parts = []
    source_chunks = []
    citations = []
    
    for idx, chunk in enumerate(matching_chunks):
        doc_name = chunk.get("document_name", "Document")
        doc_id = chunk["document_id"]
        page_num = chunk["page_number"]
        content = chunk["content"]
        similarity = chunk.get("similarity", 0.0)
        
        # Add to RAG context
        context_parts.append(
            f"--- START CHUNK {idx+1} from Document: '{doc_name}' Page: {page_num} (Similarity: {similarity:.4f}) ---\n"
            f"{content}\n"
            f"--- END CHUNK {idx+1} ---"
        )
        
        # Add to source_chunks for UI display
        source_chunks.append({
            "id": chunk["id"],
            "document_id": doc_id,
            "document_name": doc_name,
            "page_number": page_num,
            "content": content,
            "similarity": similarity
        })
        
        # Add citation details
        citations.append({
            "document_id": doc_id,
            "document_name": doc_name,
            "page_number": page_num,
            "content_snippet": content[:120] + "..." if len(content) > 120 else content
        })
        
    context = "\n\n".join(context_parts)
    
    # 4. Generate response using LLM
    answer = generate_rag_answer(context, question)
    
    return {
        "answer": answer,
        "citations": citations,
        "source_chunks": source_chunks
    }
import os  # added import os at end or in module definition, making sure it works.
