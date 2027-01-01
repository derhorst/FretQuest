-- Names are supplied explicitly by the author. Never infer them from private files.
ALTER TABLE proposals ADD COLUMN public_title TEXT CHECK(length(public_title) BETWEEN 1 AND 200);
ALTER TABLE proposals ADD COLUMN public_artist TEXT CHECK(length(public_artist)<=200);
ALTER TABLE proposals ADD COLUMN search_name TEXT;
