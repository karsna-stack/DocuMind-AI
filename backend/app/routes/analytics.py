from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Dict, Any
from backend.app.models import AnalyticsResponse, CategoryStat, StatusStat, TrendPoint, TopicStat
from backend.app.database import DBInterface, settings
from backend.app.auth_utils import get_current_user

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("", response_model=AnalyticsResponse)
async def get_analytics(current_user: dict = Depends(get_current_user)):
    user_id = current_user["id"]
    
    if settings.USE_LOCAL_MOCK:
        try:
            from backend.app.database import get_sqlite_conn
            conn = get_sqlite_conn()
            cursor = conn.cursor()
            
            # 1. Total documents
            cursor.execute("SELECT COUNT(*) FROM documents WHERE user_id = ?", (user_id,))
            total_docs = cursor.fetchone()[0]
            
            # 2. Total users (admin view, mock shows 1 since it's local)
            cursor.execute("SELECT COUNT(*) FROM users")
            total_users = cursor.fetchone()[0]
            
            # 3. Documents by category
            cursor.execute("SELECT category, COUNT(*) FROM documents WHERE user_id = ? AND category IS NOT NULL GROUP BY category", (user_id,))
            cat_rows = cursor.fetchall()
            cat_stats = [CategoryStat(category=row[0], count=row[1]) for row in cat_rows]
            
            # Fill in categories if missing
            all_cats = ["Invoice", "Contract", "Report", "Resume", "Form", "Other"]
            existing_cats = [c.category for c in cat_stats]
            for c in all_cats:
                if c not in existing_cats:
                    cat_stats.append(CategoryStat(category=c, count=0))
            
            # 4. Documents by status
            cursor.execute("SELECT status, COUNT(*) FROM documents WHERE user_id = ? GROUP BY status", (user_id,))
            status_rows = cursor.fetchall()
            status_stats = [StatusStat(status=row[0], count=row[1]) for row in status_rows]
            
            # Fill in statuses if missing
            all_statuses = ["Uploaded", "Processing", "Completed", "Failed"]
            existing_statuses = [s.status for s in status_stats]
            for s in all_statuses:
                if s not in existing_statuses:
                    status_stats.append(StatusStat(status=s, count=0))
                    
            # 5. Upload trends (last 7 days)
            cursor.execute("""
                SELECT SUBSTR(created_at, 1, 10) as day, COUNT(*) 
                FROM documents 
                WHERE user_id = ? 
                GROUP BY day 
                ORDER BY day ASC 
                LIMIT 7
            """, (user_id,))
            trend_rows = cursor.fetchall()
            trend_stats = [TrendPoint(date=row[0], count=row[1]) for row in trend_rows]
            
            if not trend_stats:
                from datetime import datetime, timedelta
                today_str = datetime.utcnow().strftime("%Y-%m-%d")
                trend_stats = [TrendPoint(date=today_str, count=0)]
                
            # 6. AI Questions asked
            cursor.execute("""
                SELECT COUNT(*) 
                FROM chat_messages cm
                JOIN chat_sessions cs ON cm.session_id = cs.id
                WHERE cs.user_id = ? AND cm.role = 'user'
            """, (user_id,))
            ai_questions = cursor.fetchone()[0]
            
            # 7. Most frequently searched topics (mocked based on chat history or simple extraction)
            cursor.execute("""
                SELECT content 
                FROM chat_messages cm
                JOIN chat_sessions cs ON cm.session_id = cs.id
                WHERE cs.user_id = ? AND cm.role = 'user'
            """, (user_id,))
            queries = [row[0].lower() for row in cursor.fetchall()]
            
            # Extract common terms
            terms = ["amount", "payment", "expire", "date", "contract", "parties", "total", "obligations"]
            term_counts = {t: 0 for t in terms}
            for q in queries:
                for t in terms:
                    if t in q:
                        term_counts[t] += 1
                        
            frequent_topics = [
                TopicStat(topic=t.capitalize(), count=count) 
                for t, count in sorted(term_counts.items(), key=lambda x: x[1], reverse=True)
            ][:5]
            
            conn.close()
            
            return AnalyticsResponse(
                total_documents=total_docs,
                total_users=total_users,
                documents_by_category=cat_stats,
                documents_by_status=status_stats,
                upload_trends=trend_stats,
                ai_questions_count=ai_questions,
                frequent_topics=frequent_topics
            )
            
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Mock analytics error: {str(e)}"
            )
    else:
        # Supabase live queries
        try:
            from backend.app.database import supabase_client
            
            # 1. Total documents count
            docs_res = supabase_client.table("documents").select("id, category, status, created_at").eq("user_id", user_id).execute()
            docs = docs_res.data
            total_docs = len(docs)
            
            # 2. Total users
            # Supabase doesn't easily expose auth.users count to anon key, so we check profiles
            profiles_res = supabase_client.table("profiles").select("id", count="exact").execute()
            total_users = profiles_res.count if profiles_res.count is not None else 1
            
            # Process categories
            cats_counts = {}
            status_counts = {}
            trend_counts = {}
            
            for doc in docs:
                cat = doc.get("category") or "Other"
                status_val = doc.get("status") or "Uploaded"
                date_str = (doc.get("created_at") or "")[:10]
                
                cats_counts[cat] = cats_counts.get(cat, 0) + 1
                status_counts[status_val] = status_counts.get(status_val, 0) + 1
                if date_str:
                    trend_counts[date_str] = trend_counts.get(date_str, 0) + 1
                    
            cat_stats = [CategoryStat(category=k, count=v) for k, v in cats_counts.items()]
            all_cats = ["Invoice", "Contract", "Report", "Resume", "Form", "Other"]
            for c in all_cats:
                if not any(x.category == c for x in cat_stats):
                    cat_stats.append(CategoryStat(category=c, count=0))
                    
            status_stats = [StatusStat(status=k, count=v) for k, v in status_counts.items()]
            all_statuses = ["Uploaded", "Processing", "Completed", "Failed"]
            for s in all_statuses:
                if not any(x.status == s for x in status_stats):
                    status_stats.append(StatusStat(status=s, count=0))
                    
            trend_stats = [TrendPoint(date=k, count=v) for k, v in sorted(trend_counts.items())]
            if not trend_stats:
                from datetime import datetime
                trend_stats = [TrendPoint(date=datetime.utcnow().strftime("%Y-%m-%d"), count=0)]
                
            # Questions Count & Topics
            # We select all sessions
            sessions_res = supabase_client.table("chat_sessions").select("id").eq("user_id", user_id).execute()
            session_ids = [s["id"] for s in sessions_res.data]
            
            ai_questions = 0
            frequent_topics = []
            
            if session_ids:
                # We can fetch messages in batches or select all role=user messages
                # Since supabase-py has limit, let's select messages
                # Filter by session_id in list
                messages_res = supabase_client.table("chat_messages").select("content").in_("session_id", session_ids).eq("role", "user").execute()
                ai_questions = len(messages_res.data)
                
                # Topics calculation
                queries = [m["content"].lower() for m in messages_res.data]
                terms = ["amount", "payment", "expire", "date", "contract", "parties", "total", "obligations"]
                term_counts = {t: 0 for t in terms}
                for q in queries:
                    for t in terms:
                        if t in q:
                            term_counts[t] += 1
                frequent_topics = [
                    TopicStat(topic=t.capitalize(), count=count) 
                    for t, count in sorted(term_counts.items(), key=lambda x: x[1], reverse=True)
                ][:5]
                
            if not frequent_topics:
                frequent_topics = [TopicStat(topic="General", count=0)]
                
            return AnalyticsResponse(
                total_documents=total_docs,
                total_users=total_users,
                documents_by_category=cat_stats,
                documents_by_status=status_stats,
                upload_trends=trend_stats,
                ai_questions_count=ai_questions,
                frequent_topics=frequent_topics
            )
            
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Supabase analytics error: {str(e)}"
            )
