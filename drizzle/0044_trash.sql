-- A video its owner moved to the trash. deleted_at is set with it, so it is hidden like any removed video;
-- trashed_at is what keeps it counting toward hours and listed in Trash (free-plan cleanup leaves it null).
ALTER TABLE uploads ADD COLUMN trashed_at TEXT;
