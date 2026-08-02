-- DocuMind AI Database Schema
-- Run this in your Supabase SQL Editor.

-- Enable pgvector extension for AI embeddings
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create profiles table (links to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create documents table
CREATE TABLE IF NOT EXISTS public.documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    file_size INT NOT NULL,
    storage_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Uploaded', -- Uploaded, Processing, Completed, Failed
    category TEXT, -- Invoice, Contract, Report, Resume, Form, Other
    confidence_score FLOAT DEFAULT 0.0,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create document_chunks table with embedding column (Gemini text-embedding-004 is 768 dimensions)
CREATE TABLE IF NOT EXISTS public.document_chunks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    page_number INT NOT NULL DEFAULT 1,
    chunk_index INT NOT NULL,
    embedding vector(768),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create document_extractions table
CREATE TABLE IF NOT EXISTS public.document_extractions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    extracted_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_document_extraction UNIQUE (document_id)
);

-- Create document_summaries table
CREATE TABLE IF NOT EXISTS public.document_summaries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    summary TEXT NOT NULL,
    key_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    important_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
    entities JSONB NOT NULL DEFAULT '[]'::jsonb,
    action_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_document_summary UNIQUE (document_id)
);

-- Create chat_sessions table
CREATE TABLE IF NOT EXISTS public.chat_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New Conversation',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create chat_messages table
CREATE TABLE IF NOT EXISTS public.chat_messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL, -- user, assistant
    content TEXT NOT NULL,
    citations JSONB DEFAULT '[]'::jsonb, -- array of document info
    source_chunks JSONB DEFAULT '[]'::jsonb, -- array of chunks used
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create document_comparisons table
CREATE TABLE IF NOT EXISTS public.document_comparisons (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    doc_a_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    doc_b_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    comparison_results JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance and vector search
CREATE INDEX IF NOT EXISTS idx_documents_user_id ON public.documents(user_id);
CREATE INDEX IF NOT EXISTS idx_document_chunks_doc_id ON public.document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_id ON public.chat_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON public.chat_messages(session_id);

-- Create vector cosine similarity index for RAG queries
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding 
ON public.document_chunks 
USING hnsw (embedding vector_cosine_ops);

-- Enable Row Level Security (RLS) on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_extractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_comparisons ENABLE ROW LEVEL SECURITY;

-- Set up RLS Policies

-- Profiles Policies
CREATE POLICY "Users can view their own profile." 
ON public.profiles FOR SELECT 
USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile." 
ON public.profiles FOR UPDATE 
USING (auth.uid() = id);

-- Documents Policies
CREATE POLICY "Users can CRUD their own documents." 
ON public.documents FOR ALL 
USING (auth.uid() = user_id) 
WITH CHECK (auth.uid() = user_id);

-- Document Chunks Policies (Check via related document ownership)
CREATE POLICY "Users can read chunks of their own documents." 
ON public.document_chunks FOR SELECT 
USING (
    EXISTS (
        SELECT 1 FROM public.documents d 
        WHERE d.id = public.document_chunks.document_id 
        AND d.user_id = auth.uid()
    )
);

CREATE POLICY "Users can insert chunks for their own documents." 
ON public.document_chunks FOR INSERT 
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.documents d 
        WHERE d.id = public.document_chunks.document_id 
        AND d.user_id = auth.uid()
    )
);

CREATE POLICY "Users can delete chunks of their own documents." 
ON public.document_chunks FOR DELETE 
USING (
    EXISTS (
        SELECT 1 FROM public.documents d 
        WHERE d.id = public.document_chunks.document_id 
        AND d.user_id = auth.uid()
    )
);

-- Extractions Policies
CREATE POLICY "Users can CRUD extractions of their own documents." 
ON public.document_extractions FOR ALL 
USING (
    EXISTS (
        SELECT 1 FROM public.documents d 
        WHERE d.id = public.document_extractions.document_id 
        AND d.user_id = auth.uid()
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.documents d 
        WHERE d.id = public.document_extractions.document_id 
        AND d.user_id = auth.uid()
    )
);

-- Summaries Policies
CREATE POLICY "Users can CRUD summaries of their own documents." 
ON public.document_summaries FOR ALL 
USING (
    EXISTS (
        SELECT 1 FROM public.documents d 
        WHERE d.id = public.document_summaries.document_id 
        AND d.user_id = auth.uid()
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.documents d 
        WHERE d.id = public.document_summaries.document_id 
        AND d.user_id = auth.uid()
    )
);

-- Chat Sessions Policies
CREATE POLICY "Users can CRUD their own chat sessions." 
ON public.chat_sessions FOR ALL 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Chat Messages Policies
CREATE POLICY "Users can CRUD messages in their own chat sessions." 
ON public.chat_messages FOR ALL 
USING (
    EXISTS (
        SELECT 1 FROM public.chat_sessions s 
        WHERE s.id = public.chat_messages.session_id 
        AND s.user_id = auth.uid()
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.chat_sessions s 
        WHERE s.id = public.chat_messages.session_id 
        AND s.user_id = auth.uid()
    )
);

-- Comparisons Policies
CREATE POLICY "Users can CRUD their own Comparisons." 
ON public.document_comparisons FOR ALL 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Trigger to create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name)
    VALUES (new.id, new.email, new.raw_user_meta_data->>'full_name');
    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
