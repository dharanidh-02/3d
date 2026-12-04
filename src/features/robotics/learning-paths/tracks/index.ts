/**
 * Task 6 Learning Paths: public API of the five role tracks.
 */

export * from './types';
export { LEARNING_TRACKS, LEARNING_COMPETENCIES, DEFAULT_LEARNING_TRACKS_DATASET } from './data/tracks';
export { PASS_PERCENT } from './data/builder';
export * from './catalogue';
export * from './progress';
export { recommendNextLearning, getRecommendedLearningPaths, LEARNING_PATHS_HREF, type RecommendationOptions } from './recommendation';
export { LearningPathsService, InMemoryLearningStateStore, type LearningStateStore, type LabResultsProvider, type LearningProgressUpdate, type LearningServiceOptions } from './service';
export { BrowserLearningStateStore, DEVICE_LEARNER_ID, DEVICE_STORAGE_NOTE, parseStoredState } from './browserStore';
export { validateLearningTracks, detectTopicCycles, type TracksValidationReport, type TrackIssue } from './validate';
