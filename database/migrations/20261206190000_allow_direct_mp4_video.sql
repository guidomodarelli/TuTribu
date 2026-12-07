ALTER TABLE public.course_lessons
  DROP CONSTRAINT course_lessons_video_provider_check,
  ADD CONSTRAINT course_lessons_video_provider_check
    CHECK (video_provider IN ('vimeo', 'wistia', 'loom', 'youtube', 'mp4'));

ALTER TABLE public.message_videos
  DROP CONSTRAINT message_videos_provider_check,
  ADD CONSTRAINT message_videos_provider_check
    CHECK (external_video_provider IN ('vimeo', 'wistia', 'loom', 'youtube', 'mp4'));

ALTER TABLE public.event_occurrence_recordings
  DROP CONSTRAINT event_occurrence_recordings_valid_provider,
  DROP CONSTRAINT event_occurrence_recordings_valid_external_id,
  ADD CONSTRAINT event_occurrence_recordings_valid_provider
    CHECK (video_provider IN ('loom', 'vimeo', 'wistia', 'youtube', 'mp4')),
  ADD CONSTRAINT event_occurrence_recordings_valid_external_id
    CHECK (
      length(external_video_id) BETWEEN 1 AND
        CASE WHEN video_provider = 'mp4' THEN 2048 ELSE 200 END
    );
