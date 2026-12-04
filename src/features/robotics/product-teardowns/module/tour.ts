/**
 * Teardown module: guided-tour state machine (Next, Previous, Restart, Exit, step indicator).
 * Works with any tour that has an id and a list of steps.
 */

import type { TourLike, TourState } from './types';

export function startTour(tour: TourLike): TourState {
    if (!tour.steps.length) throw new Error(`Tour "${tour.id}" has no steps.`);
    return { tourId: tour.id, active: true, index: 0, completed: false };
}

export function nextStep(tour: TourLike, state: TourState): TourState {
    if (!state.active) return state;
    // "Next" on the last step finishes the tour and stays on that step.
    if (state.index >= tour.steps.length - 1) return { ...state, completed: true };
    return { ...state, index: state.index + 1, completed: false };
}

export function previousStep(_tour: TourLike, state: TourState): TourState {
    if (!state.active || state.index === 0) return state;
    return { ...state, index: state.index - 1, completed: false };
}

export function exitTour(state: TourState): TourState {
    return { ...state, active: false };
}

export function restartTour(tour: TourLike): TourState {
    return startTour(tour);
}

export function currentStep<T extends TourLike>(tour: T, state: TourState): T['steps'][number] | null {
    return state.active ? (tour.steps[state.index] ?? null) : null;
}

export function tourProgress(tour: TourLike, state: TourState): { step: number; total: number; isFirst: boolean; isLast: boolean } {
    return { step: state.index + 1, total: tour.steps.length, isFirst: state.index === 0, isLast: state.index === tour.steps.length - 1 };
}
