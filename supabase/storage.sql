-- Run in Supabase SQL Editor after db/001_init.sql.
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('report-media','report-media',false,10485760,ARRAY['image/jpeg','image/png','image/webp','video/mp4'])
ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=10485760,
  allowed_mime_types=EXCLUDED.allowed_mime_types;

