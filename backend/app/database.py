import os
import json
import uuid
import sqlite3
import numpy as np
from datetime import datetime
from typing import List, Dict, Any, Optional
from backend.app.config import settings

# Passlib for hashing passwords in Mock mode
from passlib.context import CryptContext
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Supabase Imports
supabase_client = None
if not settings.USE_LOCAL_MOCK:
    try:
        from supabase import create_client, Client
        supabase_client: Client = create_client(settings.SUPABASE_URL, settings.SUPABASE_ANON_KEY)
    except Exception as e:
        print(f"[DocuMind] Failed to initialize Supabase client: {e}. Switching to Mock Mode.")
        settings.USE_LOCAL_MOCK = True

# SQLite Mock DB Initialization
DB_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "documind.db")

def get_sqlite_conn():
    conn = sqlite3.connect(DB_FILE)
    conn.row_factory = sqlite3.Row
    return conn

def init_mock_db():
    if not settings.USE_LOCAL_MOCK:
        return
    
    conn = get_sqlite_conn()
    cursor = conn.cursor()
    
    # Create Users
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        full_name TEXT,
        role TEXT NOT NULL DEFAULT 'user',
        created_at TEXT NOT NULL
    )
    """)
    
    # Create Profiles
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        full_name TEXT,
        role TEXT NOT NULL DEFAULT 'user',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)
    
    # Create Documents
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        storage_path TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Uploaded',
        category TEXT,
        confidence_score REAL DEFAULT 0.0,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)
    
    # Create Document Chunks
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS document_chunks (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL,
        content TEXT NOT NULL,
        page_number INTEGER NOT NULL DEFAULT 1,
        chunk_index INTEGER NOT NULL,
        embedding TEXT, -- stored as JSON string of float array
        created_at TEXT NOT NULL,
        FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    )
    """)
    
    # Create Document Extractions
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS document_extractions (
        id TEXT PRIMARY KEY,
        document_id TEXT UNIQUE NOT NULL,
        extracted_data TEXT NOT NULL, -- JSON string
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    )
    """)
    
    # Create Document Summaries
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS document_summaries (
        id TEXT PRIMARY KEY,
        document_id TEXT UNIQUE NOT NULL,
        summary TEXT NOT NULL,
        key_points TEXT NOT NULL, -- JSON string
        important_dates TEXT NOT NULL, -- JSON string
        entities TEXT NOT NULL, -- JSON string
        action_items TEXT NOT NULL, -- JSON string
        created_at TEXT NOT NULL,
        FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    )
    """)
    
    # Create Chat Sessions
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS chat_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)
    
    # Create Chat Messages
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        citations TEXT NOT NULL, -- JSON string
        source_chunks TEXT NOT NULL, -- JSON string
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
    )
    """)
    
    # Create Document Comparisons
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS document_comparisons (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        doc_a_id TEXT NOT NULL,
        doc_b_id TEXT NOT NULL,
        comparison_results TEXT NOT NULL, -- JSON string
        created_at TEXT NOT NULL,
        FOREIGN KEY (doc_a_id) REFERENCES documents(id) ON DELETE CASCADE,
        FOREIGN KEY (doc_b_id) REFERENCES documents(id) ON DELETE CASCADE
    )
    """)
    
    conn.commit()
    conn.close()

# Initialize the mock database table structures
init_mock_db()

# --- HELPER FUNCTIONS ---

def get_db_timestamp():
    return datetime.utcnow().isoformat()

# --- DATABASE / STORAGE INTERFACE ---

class DBInterface:
    
    # --- AUTHENTICATION ---
    @staticmethod
    def register_user(email: str, password: str, full_name: str) -> Dict[str, Any]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            user_id = str(uuid.uuid4())
            pw_hash = pwd_context.hash(password)
            timestamp = get_db_timestamp()
            try:
                cursor.execute(
                    "INSERT INTO users (id, email, password_hash, full_name, created_at) VALUES (?, ?, ?, ?, ?)",
                    (user_id, email.lower(), pw_hash, full_name, timestamp)
                )
                cursor.execute(
                    "INSERT INTO profiles (id, email, full_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                    (user_id, email.lower(), full_name, timestamp, timestamp)
                )
                conn.commit()
                conn.close()
                return {"id": user_id, "email": email, "full_name": full_name}
            except sqlite3.IntegrityError:
                conn.close()
                raise ValueError("User with this email already exists.")
        else:
            # Supabase signup
            res = supabase_client.auth.sign_up({
                "email": email,
                "password": password,
                "options": {
                    "data": {
                        "full_name": full_name
                    }
                }
            })
            if not res.user:
                raise ValueError("Auth signup failed.")
            return {"id": res.user.id, "email": res.user.email, "full_name": full_name}

    @staticmethod
    def login_user(email: str, password: str) -> Dict[str, Any]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM users WHERE email = ?", (email.lower(),))
            user = cursor.fetchone()
            conn.close()
            if not user or not pwd_context.verify(password, user["password_hash"]):
                raise ValueError("Invalid email or password.")
            return {
                "id": user["id"],
                "email": user["email"],
                "full_name": user["full_name"],
                "role": user["role"]
            }
        else:
            # Supabase sign-in
            res = supabase_client.auth.sign_in_with_password({
                "email": email,
                "password": password
            })
            if not res.user or not res.session:
                raise ValueError("Invalid credentials.")
            
            # Fetch profile
            profile = supabase_client.table("profiles").select("*").eq("id", res.user.id).execute()
            full_name = res.user.user_metadata.get("full_name", "")
            role = "user"
            if profile.data:
                full_name = profile.data[0].get("full_name", full_name)
                role = profile.data[0].get("role", role)
                
            return {
                "id": res.user.id,
                "email": res.user.email,
                "full_name": full_name,
                "role": role,
                "access_token": res.session.access_token
            }

    @staticmethod
    def get_user_profile(user_id: str) -> Dict[str, Any]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM profiles WHERE id = ?", (user_id,))
            profile = cursor.fetchone()
            conn.close()
            if not profile:
                raise ValueError("Profile not found")
            return dict(profile)
        else:
            res = supabase_client.table("profiles").select("*").eq("id", user_id).execute()
            if not res.data:
                raise ValueError("Profile not found")
            return res.data[0]

    # --- FILE STORAGE ---
    @staticmethod
    def upload_file(user_id: str, file_name: str, file_content: bytes) -> str:
        unique_name = f"{uuid.uuid4()}_{file_name}"
        if settings.USE_LOCAL_MOCK:
            user_dir = os.path.join(settings.LOCAL_STORAGE_DIR, user_id)
            os.makedirs(user_dir, exist_ok=True)
            file_path = os.path.join(user_dir, unique_name)
            with open(file_path, "wb") as f:
                f.write(file_content)
            return file_path
        else:
            # Supabase storage upload
            storage_path = f"{user_id}/{unique_name}"
            # Ensure "documents" bucket exists or assume created via dashboard.
            # Try to upload file
            try:
                res = supabase_client.storage.from_("documents").upload(
                    path=storage_path,
                    file=file_content,
                    file_options={"cache-control": "3600", "upsert": "false"}
                )
                return storage_path
            except Exception as e:
                # Fallback path if bucket doesn't exist yet, we can try creating bucket or print
                print(f"[Supabase Storage] Error: {e}. Attempting to upload anyway.")
                raise e

    @staticmethod
    def download_file(storage_path: str) -> bytes:
        if settings.USE_LOCAL_MOCK:
            if os.path.exists(storage_path):
                with open(storage_path, "rb") as f:
                    return f.read()
            raise FileNotFoundError("Local file not found.")
        else:
            # Supabase download
            return supabase_client.storage.from_("documents").download(storage_path)

    # --- DOCUMENTS ---
    @staticmethod
    def create_document(user_id: str, name: str, file_size: int, storage_path: str, mime_type: str) -> Dict[str, Any]:
        doc_id = str(uuid.uuid4())
        timestamp = get_db_timestamp()
        
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute(
                """INSERT INTO documents 
                (id, user_id, name, file_size, storage_path, mime_type, status, created_at, updated_at) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (doc_id, user_id, name, file_size, storage_path, mime_type, "Uploaded", timestamp, timestamp)
            )
            conn.commit()
            cursor.execute("SELECT * FROM documents WHERE id = ?", (doc_id,))
            doc = cursor.fetchone()
            conn.close()
            return dict(doc)
        else:
            res = supabase_client.table("documents").insert({
                "id": doc_id,
                "user_id": user_id,
                "name": name,
                "file_size": file_size,
                "storage_path": storage_path,
                "mime_type": mime_type,
                "status": "Uploaded"
            }).execute()
            return res.data[0]

    @staticmethod
    def get_document(doc_id: str) -> Optional[Dict[str, Any]]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM documents WHERE id = ?", (doc_id,))
            doc = cursor.fetchone()
            conn.close()
            return dict(doc) if doc else None
        else:
            res = supabase_client.table("documents").select("*").eq("id", doc_id).execute()
            return res.data[0] if res.data else None

    @staticmethod
    def list_documents(user_id: str) -> List[Dict[str, Any]]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM documents WHERE user_id = ? ORDER BY created_at DESC", (user_id,))
            docs = [dict(row) for row in cursor.fetchall()]
            conn.close()
            return docs
        else:
            res = supabase_client.table("documents").select("*").eq("user_id", user_id).order("created_at", desc=True).execute()
            return res.data

    @staticmethod
    def update_document_status(doc_id: str, status: str, category: str = None, confidence_score: float = 0.0, error_message: str = None) -> None:
        timestamp = get_db_timestamp()
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            if error_message:
                cursor.execute(
                    "UPDATE documents SET status = ?, error_message = ?, updated_at = ? WHERE id = ?",
                    (status, error_message, timestamp, doc_id)
                )
            else:
                cursor.execute(
                    "UPDATE documents SET status = ?, category = ?, confidence_score = ?, updated_at = ? WHERE id = ?",
                    (status, category, confidence_score, timestamp, doc_id)
                )
            conn.commit()
            conn.close()
        else:
            update_data = {
                "status": status,
                "updated_at": timestamp
            }
            if category:
                update_data["category"] = category
                update_data["confidence_score"] = confidence_score
            if error_message:
                update_data["error_message"] = error_message
                
            supabase_client.table("documents").update(update_data).eq("id", doc_id).execute()

    @staticmethod
    def delete_document(doc_id: str, user_id: str) -> bool:
        doc = DBInterface.get_document(doc_id)
        if not doc or doc["user_id"] != user_id:
            return False
            
        # Delete from storage first
        try:
            if settings.USE_LOCAL_MOCK:
                if os.path.exists(doc["storage_path"]):
                    os.remove(doc["storage_path"])
            else:
                supabase_client.storage.from_("documents").remove([doc["storage_path"]])
        except Exception as e:
            print(f"[Storage Delete Error]: {e}")
            
        # Delete database entries (cascade deletes take care of chunks/summaries/extractions)
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
            conn.commit()
            conn.close()
        else:
            supabase_client.table("documents").delete().eq("id", doc_id).execute()
            
        return True

    # --- DOCUMENT CHUNKS & EMBEDDINGS ---
    @staticmethod
    def add_document_chunks(doc_id: str, chunks: List[Dict[str, Any]]) -> None:
        """
        chunks is a list of dict: {"content": str, "page_number": int, "chunk_index": int, "embedding": list[float]}
        """
        timestamp = get_db_timestamp()
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            for chunk in chunks:
                chunk_id = str(uuid.uuid4())
                embedding_json = json.dumps(chunk["embedding"])
                cursor.execute(
                    """INSERT INTO document_chunks 
                    (id, document_id, content, page_number, chunk_index, embedding, created_at) 
                    VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (chunk_id, doc_id, chunk["content"], chunk["page_number"], chunk["chunk_index"], embedding_json, timestamp)
                )
            conn.commit()
            conn.close()
        else:
            chunk_records = []
            for chunk in chunks:
                chunk_records.append({
                    "document_id": doc_id,
                    "content": chunk["content"],
                    "page_number": chunk["page_number"],
                    "chunk_index": chunk["chunk_index"],
                    "embedding": chunk["embedding"]
                })
            # Batch insert chunks
            supabase_client.table("document_chunks").insert(chunk_records).execute()

    @staticmethod
    def search_similar_chunks(doc_ids: List[str], query_embedding: List[float], limit: int = 5) -> List[Dict[str, Any]]:
        if not doc_ids:
            return []
            
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            # Construct placeholders
            placeholders = ",".join("?" for _ in doc_ids)
            query = f"""
            SELECT dc.*, d.name as document_name 
            FROM document_chunks dc
            JOIN documents d ON dc.document_id = d.id
            WHERE dc.document_id IN ({placeholders})
            """
            cursor.execute(query, doc_ids)
            rows = cursor.fetchall()
            conn.close()
            
            results = []
            q_emb = np.array(query_embedding)
            
            for row in rows:
                row_dict = dict(row)
                if not row_dict["embedding"]:
                    continue
                db_emb = np.array(json.loads(row_dict["embedding"]))
                
                # Compute cosine similarity
                dot_product = np.dot(q_emb, db_emb)
                norm_q = np.linalg.norm(q_emb)
                norm_db = np.linalg.norm(db_emb)
                
                similarity = float(dot_product / (norm_q * norm_db)) if norm_q > 0 and norm_db > 0 else 0.0
                row_dict["similarity"] = similarity
                # remove full embedding string to keep payload small
                del row_dict["embedding"]
                results.append(row_dict)
                
            # Sort by similarity descending
            results.sort(key=lambda x: x["similarity"], reverse=True)
            return results[:limit]
        else:
            # We call standard RPC function in pgvector. Since pgvector requires an RPC or direct SQL,
            # we can define a standard match_document_chunks RPC function in Supabase.
            # RPC SQL definition is included in schema.sql or we can run similarity query.
            # Let's assume we invoke an RPC 'match_document_chunks':
            try:
                res = supabase_client.rpc("match_document_chunks", {
                    "filter_document_ids": doc_ids,
                    "query_embedding": query_embedding,
                    "match_threshold": 0.0, # return any match and sort
                    "match_count": limit
                }).execute()
                # Join document names if needed, or if RPC returns it
                return res.data
            except Exception as e:
                # Fallback: if the RPC is not configured yet in Supabase, retrieve chunks and compute in Python
                print(f"[Supabase RAG RPC Error]: {e}. Falling back to client-side cosine similarity search.")
                # Get chunks for documents
                chunks = []
                for doc_id in doc_ids:
                    res = supabase_client.table("document_chunks").select("*, documents(name)").eq("document_id", doc_id).execute()
                    chunks.extend(res.data)
                
                results = []
                q_emb = np.array(query_embedding)
                for chunk in chunks:
                    if not chunk.get("embedding"):
                        continue
                    db_emb = np.array(chunk["embedding"])
                    dot_product = np.dot(q_emb, db_emb)
                    norm_q = np.linalg.norm(q_emb)
                    norm_db = np.linalg.norm(db_emb)
                    similarity = float(dot_product / (norm_q * norm_db)) if norm_q > 0 and norm_db > 0 else 0.0
                    
                    results.append({
                        "id": chunk["id"],
                        "document_id": chunk["document_id"],
                        "content": chunk["content"],
                        "page_number": chunk["page_number"],
                        "chunk_index": chunk["chunk_index"],
                        "document_name": chunk["documents"]["name"] if chunk.get("documents") else "Unknown",
                        "similarity": similarity
                    })
                results.sort(key=lambda x: x["similarity"], reverse=True)
                return results[:limit]

    # --- DOCUMENT EXTRACTION ---
    @staticmethod
    def save_extraction(doc_id: str, extracted_data: Dict[str, Any]) -> None:
        timestamp = get_db_timestamp()
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            extracted_json = json.dumps(extracted_data)
            ext_id = str(uuid.uuid4())
            cursor.execute(
                """INSERT OR REPLACE INTO document_extractions 
                (id, document_id, extracted_data, created_at, updated_at) 
                VALUES (?, ?, ?, ?, ?)""",
                (ext_id, doc_id, extracted_json, timestamp, timestamp)
            )
            conn.commit()
            conn.close()
        else:
            # Insert or Update (upsert)
            supabase_client.table("document_extractions").upsert({
                "document_id": doc_id,
                "extracted_data": extracted_data,
                "updated_at": timestamp
            }, on_conflict="document_id").execute()

    @staticmethod
    def get_extraction(doc_id: str) -> Optional[Dict[str, Any]]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM document_extractions WHERE document_id = ?", (doc_id,))
            row = cursor.fetchone()
            conn.close()
            if row:
                return json.loads(row["extracted_data"])
            return None
        else:
            res = supabase_client.table("document_extractions").select("*").eq("document_id", doc_id).execute()
            return res.data[0]["extracted_data"] if res.data else None

    # --- DOCUMENT SUMMARY ---
    @staticmethod
    def save_summary(doc_id: str, summary: str, key_points: List[str], important_dates: List[Dict[str, str]], entities: List[Dict[str, str]], action_items: List[str]) -> None:
        timestamp = get_db_timestamp()
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            sum_id = str(uuid.uuid4())
            cursor.execute(
                """INSERT OR REPLACE INTO document_summaries 
                (id, document_id, summary, key_points, important_dates, entities, action_items, created_at) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                (sum_id, doc_id, summary, json.dumps(key_points), json.dumps(important_dates), json.dumps(entities), json.dumps(action_items), timestamp)
            )
            conn.commit()
            conn.close()
        else:
            supabase_client.table("document_summaries").upsert({
                "document_id": doc_id,
                "summary": summary,
                "key_points": key_points,
                "important_dates": important_dates,
                "entities": entities,
                "action_items": action_items
            }, on_conflict="document_id").execute()

    @staticmethod
    def get_summary(doc_id: str) -> Optional[Dict[str, Any]]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM document_summaries WHERE document_id = ?", (doc_id,))
            row = cursor.fetchone()
            conn.close()
            if row:
                row_dict = dict(row)
                return {
                    "summary": row_dict["summary"],
                    "key_points": json.loads(row_dict["key_points"]),
                    "important_dates": json.loads(row_dict["important_dates"]),
                    "entities": json.loads(row_dict["entities"]),
                    "action_items": json.loads(row_dict["action_items"])
                }
            return None
        else:
            res = supabase_client.table("document_summaries").select("*").eq("document_id", doc_id).execute()
            if res.data:
                d = res.data[0]
                return {
                    "summary": d["summary"],
                    "key_points": d["key_points"],
                    "important_dates": d["important_dates"],
                    "entities": d["entities"],
                    "action_items": d["action_items"]
                }
            return None

    # --- CHAT SESSIONS & MESSAGES ---
    @staticmethod
    def create_chat_session(user_id: str, title: str = "New Conversation") -> Dict[str, Any]:
        sess_id = str(uuid.uuid4())
        timestamp = get_db_timestamp()
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute(
                "INSERT INTO chat_sessions (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (sess_id, user_id, title, timestamp, timestamp)
            )
            conn.commit()
            cursor.execute("SELECT * FROM chat_sessions WHERE id = ?", (sess_id,))
            sess = cursor.fetchone()
            conn.close()
            return dict(sess)
        else:
            res = supabase_client.table("chat_sessions").insert({
                "id": sess_id,
                "user_id": user_id,
                "title": title
            }).execute()
            return res.data[0]

    @staticmethod
    def list_chat_sessions(user_id: str) -> List[Dict[str, Any]]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC", (user_id,))
            sessions = [dict(row) for row in cursor.fetchall()]
            conn.close()
            return sessions
        else:
            res = supabase_client.table("chat_sessions").select("*").eq("user_id", user_id).order("updated_at", desc=True).execute()
            return res.data

    @staticmethod
    def get_chat_session(session_id: str) -> Optional[Dict[str, Any]]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM chat_sessions WHERE id = ?", (session_id,))
            sess = cursor.fetchone()
            conn.close()
            return dict(sess) if sess else None
        else:
            res = supabase_client.table("chat_sessions").select("*").eq("id", session_id).execute()
            return res.data[0] if res.data else None

    @staticmethod
    def add_chat_message(session_id: str, role: str, content: str, citations: List[Dict[str, Any]] = None, source_chunks: List[Dict[str, Any]] = None) -> Dict[str, Any]:
        msg_id = str(uuid.uuid4())
        timestamp = get_db_timestamp()
        cits = citations or []
        chunks = source_chunks or []
        
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute(
                """INSERT INTO chat_messages 
                (id, session_id, role, content, citations, source_chunks, created_at) 
                VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (msg_id, session_id, role, content, json.dumps(cits), json.dumps(chunks), timestamp)
            )
            # Update chat session updated_at
            cursor.execute("UPDATE chat_sessions SET updated_at = ? WHERE id = ?", (timestamp, session_id))
            conn.commit()
            cursor.execute("SELECT * FROM chat_messages WHERE id = ?", (msg_id,))
            msg = cursor.fetchone()
            conn.close()
            
            msg_dict = dict(msg)
            msg_dict["citations"] = json.loads(msg_dict["citations"])
            msg_dict["source_chunks"] = json.loads(msg_dict["source_chunks"])
            return msg_dict
        else:
            # Supabase insert
            res = supabase_client.table("chat_messages").insert({
                "id": msg_id,
                "session_id": session_id,
                "role": role,
                "content": content,
                "citations": cits,
                "source_chunks": chunks
            }).execute()
            # Update chat session timestamp
            supabase_client.table("chat_sessions").update({"updated_at": timestamp}).eq("id", session_id).execute()
            return res.data[0]

    @staticmethod
    def list_chat_messages(session_id: str) -> List[Dict[str, Any]]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC", (session_id,))
            rows = cursor.fetchall()
            conn.close()
            
            messages = []
            for row in rows:
                d = dict(row)
                d["citations"] = json.loads(d["citations"])
                d["source_chunks"] = json.loads(d["source_chunks"])
                messages.append(d)
            return messages
        else:
            res = supabase_client.table("chat_messages").select("*").eq("session_id", session_id).order("created_at", desc=False).execute()
            return res.data

    # --- DOCUMENT COMPARISON ---
    @staticmethod
    def save_comparison(user_id: str, doc_a_id: str, doc_b_id: str, comparison_results: Dict[str, Any]) -> Dict[str, Any]:
        comp_id = str(uuid.uuid4())
        timestamp = get_db_timestamp()
        
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute(
                """INSERT INTO document_comparisons 
                (id, user_id, doc_a_id, doc_b_id, comparison_results, created_at) 
                VALUES (?, ?, ?, ?, ?, ?)""",
                (comp_id, user_id, doc_a_id, doc_b_id, json.dumps(comparison_results), timestamp)
            )
            conn.commit()
            cursor.execute("SELECT * FROM document_comparisons WHERE id = ?", (comp_id,))
            comp = cursor.fetchone()
            conn.close()
            
            comp_dict = dict(comp)
            comp_dict["comparison_results"] = json.loads(comp_dict["comparison_results"])
            return comp_dict
        else:
            res = supabase_client.table("document_comparisons").insert({
                "id": comp_id,
                "user_id": user_id,
                "doc_a_id": doc_a_id,
                "doc_b_id": doc_b_id,
                "comparison_results": comparison_results
            }).execute()
            return res.data[0]

    @staticmethod
    def get_comparison(user_id: str, doc_a_id: str, doc_b_id: str) -> Optional[Dict[str, Any]]:
        if settings.USE_LOCAL_MOCK:
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            cursor.execute(
                "SELECT * FROM document_comparisons WHERE user_id = ? AND ((doc_a_id = ? AND doc_b_id = ?) OR (doc_a_id = ? AND doc_b_id = ?))",
                (user_id, doc_a_id, doc_b_id, doc_b_id, doc_a_id)
            )
            row = cursor.fetchone()
            conn.close()
            if row:
                row_dict = dict(row)
                row_dict["comparison_results"] = json.loads(row_dict["comparison_results"])
                return row_dict
            return None
        else:
            res = supabase_client.table("document_comparisons")\
                .select("*")\
                .eq("user_id", user_id)\
                .or_(f"and(doc_a_id.eq.{doc_a_id},doc_b_id.eq.{doc_b_id}),and(doc_a_id.eq.{doc_b_id},doc_b_id.eq.{doc_a_id})")\
                .execute()
            return res.data[0] if res.data else None
