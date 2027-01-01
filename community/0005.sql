-- Reference videos support tab discovery. Timing remains tied to the original recording.
CREATE TABLE proposal_videos (
  proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL CHECK(length(video_id)=11),
  PRIMARY KEY(proposal_id,video_id)
);
CREATE INDEX proposals_by_video ON proposal_videos(video_id,proposal_id);
