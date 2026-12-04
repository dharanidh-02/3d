/**
 * Task 17 AI & Vision Lab: Physical AI grasping. Pure functions.
 *
 * WHAT THIS IS. The project has no recorded robot data, no physics-simulator output and no
 * trained grasping policy. The grasp sequences shown in the lab are therefore computed here,
 * once, from a small rule-based model of a parallel-jaw grasp (does the object fit, is there
 * room for the fingers, is the grasp inside the friction cone, is there enough friction to
 * carry the weight and to resist tipping). The frames are fixed data after that: playback
 * only steps through them.
 *
 * It is NOT a physics simulation, NOT a learned policy and NOT a real robot. Stages 1 to 4
 * (seeing and choosing) are scripted from the scenario description: no perception model
 * runs. Every number is a Practice simulation value.
 */

export const GRASP_NOTICE = 'Precomputed teaching sequences from a simple rule-based grasp model. No robot, no physics simulator and no learned policy is running, and every value is a Practice simulation value.';

const G = 9.81;

export interface GraspPoint {
    /** Distance of the grasp from the centre of mass, along the object, in mm. */
    offsetMm: number;
    /** Angle between the closing direction and the line through the two contact faces, in degrees. */
    angleDeg: number;
}

export interface GraspScenario {
    id: string;
    title: string;
    objective: string;
    object: { name: string; widthMm: number; lengthMm: number; heightMm: number; massKg: number; friction: number; surface: string };
    gripper: { maxOpeningMm: number; forceN: number; padLengthMm: number; fingerThicknessMm: number };
    environment: { clearanceMm: number; description: string };
    grasp: GraspPoint;
}

export type OutcomeId = 'success' | 'too-wide' | 'collision' | 'squeezed-out' | 'slip-on-lift' | 'rotates';

export const OUTCOMES: { id: OutcomeId; label: string }[] = [
    { id: 'success', label: 'The object is lifted and held.' },
    { id: 'too-wide', label: 'The gripper cannot get around the object.' },
    { id: 'collision', label: 'A finger hits a neighbouring object on the way down.' },
    { id: 'squeezed-out', label: 'The object is pushed out of the jaws as they close.' },
    { id: 'slip-on-lift', label: 'The object slips out of the jaws during the lift.' },
    { id: 'rotates', label: 'The object tips in the jaws during the lift.' },
];

export interface GraspOutcome {
    id: OutcomeId;
    success: boolean;
    /** The stage (1 to 8) at which it is decided. */
    decidedAtStage: number;
    explanation: string;
    /** Figures of the model. All Practice simulation. */
    metrics: {
        weightN: number;
        frictionForceN: number;
        /** Friction available divided by the weight. Below 1 the object slips. */
        holdingMargin: number;
        frictionConeDeg: number;
        tippingTorqueNmm: number;
        torqueCapacityNmm: number;
        displacementMm: number;
        tiltDeg: number;
    };
    stability: 'Stable' | 'Marginal' | 'Lost' | 'Not grasped';
}

const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/** The outcome of a grasp, by the rules of the model, checked in the order in which they act. */
export function evaluateGrasp(scenario: GraspScenario, grasp: GraspPoint = scenario.grasp): GraspOutcome {
    const { object, gripper, environment } = scenario;
    const weightN = object.massKg * G;
    const frictionForceN = 2 * object.friction * gripper.forceN;
    const frictionConeDeg = (Math.atan(object.friction) * 180) / Math.PI;
    const tippingTorqueNmm = weightN * Math.abs(grasp.offsetMm);
    const torqueCapacityNmm = object.friction * gripper.forceN * gripper.padLengthMm;
    const base = { weightN: round(weightN), frictionForceN: round(frictionForceN), holdingMargin: round(frictionForceN / weightN, 2), frictionConeDeg: round(frictionConeDeg), tippingTorqueNmm: round(tippingTorqueNmm, 0), torqueCapacityNmm: round(torqueCapacityNmm, 0) };
    const fail = (id: OutcomeId, decidedAtStage: number, explanation: string, displacementMm: number, tiltDeg: number, stability: GraspOutcome['stability']): GraspOutcome => ({ id, success: false, decidedAtStage, explanation, metrics: { ...base, displacementMm, tiltDeg }, stability });
    if (object.widthMm > gripper.maxOpeningMm) return fail('too-wide', 5, `The object is ${object.widthMm} mm across and the jaws open to ${gripper.maxOpeningMm} mm, so the fingers land on top of it.`, 0, 0, 'Not grasped');
    if (environment.clearanceMm < gripper.fingerThicknessMm) return fail('collision', 5, `There is ${environment.clearanceMm} mm beside the object and a finger is ${gripper.fingerThicknessMm} mm thick, so a finger comes down on the neighbour.`, 10, 0, 'Not grasped');
    if (Math.abs(grasp.angleDeg) > frictionConeDeg) return fail('squeezed-out', 6, `The jaws close ${Math.abs(grasp.angleDeg)} degrees off the line through the two faces. Friction can only resist up to ${round(frictionConeDeg)} degrees, so the closing jaws push the object sideways.`, 15, 20, 'Lost');
    if (frictionForceN < weightN) return fail('slip-on-lift', 7, `Friction at the two pads gives ${round(frictionForceN)} N and the object weighs ${round(weightN)} N, so it slides out as it is lifted.`, 25, 0, 'Lost');
    if (tippingTorqueNmm > torqueCapacityNmm) return fail('rotates', 7, `The grasp is ${Math.abs(grasp.offsetMm)} mm from the centre of mass. The weight turns the object about the pads harder than friction can resist.`, 0, 30, 'Lost');
    const margin = frictionForceN / weightN;
    const stability = margin >= 2 && tippingTorqueNmm <= torqueCapacityNmm / 2 ? 'Stable' : 'Marginal';
    return { id: 'success', success: true, decidedAtStage: 8, explanation: stability === 'Stable' ? 'The object fits, the fingers have room, the jaws close square to the faces and friction carries the weight with margin to spare.' : 'The object is held, but with little margin: a slightly heavier or smoother object would be lost.', metrics: { ...base, displacementMm: 0, tiltDeg: 0 }, stability };
}

/* ---------------- Sequences ---------------- */

export const STAGES: { number: number; name: string; kind: 'scripted' | 'computed'; description: string }[] = [
    { number: 1, name: 'Scene observation', kind: 'scripted', description: 'A camera above the table takes an image of the scene.' },
    { number: 2, name: 'Object identification', kind: 'scripted', description: 'The objects in the image are found and outlined.' },
    { number: 3, name: 'Target selection', kind: 'scripted', description: 'One object is chosen as the target.' },
    { number: 4, name: 'Grasp-point estimation', kind: 'scripted', description: 'A place and a direction for the two fingers are chosen on the target.' },
    { number: 5, name: 'Approach movement', kind: 'computed', description: 'The open gripper moves down over the grasp point.' },
    { number: 6, name: 'Gripper closure', kind: 'computed', description: 'The jaws close on the object.' },
    { number: 7, name: 'Object lifting', kind: 'computed', description: 'The gripper moves up with the object.' },
    { number: 8, name: 'Grasp verification', kind: 'computed', description: 'The result is checked: is the object in the gripper?' },
];

export interface GraspFrame {
    index: number;
    stage: number;
    /** Height of the fingertips above the table, mm. */
    gripperZ: number;
    /** Distance between the jaws, mm. */
    opening: number;
    /** Height of the underside of the object above the table, mm. */
    objectZ: number;
    /** Sideways shift of the object, mm. */
    objectX: number;
    objectTilt: number;
    /** Sideways shift of the neighbouring object, mm. */
    neighbourX: number;
    caption: string;
}

export interface GraspRun {
    scenarioId: string;
    outcome: GraspOutcome;
    frames: GraspFrame[];
    /** Stages that have frames. A failed grasp ends early and then goes to verification. */
    stagesShown: number[];
}

const START_HEIGHT = 150;
const LIFT_HEIGHT = 90;
const lerp = (a: number, b: number, t: number) => round(a + (b - a) * t);

/** Computes the whole sequence of one scenario from the model. The same scenario always gives the same frames. */
export function computeGraspRun(scenario: GraspScenario, grasp: GraspPoint = scenario.grasp): GraspRun {
    const outcome = evaluateGrasp(scenario, grasp);
    const { object, gripper } = scenario;
    const frames: GraspFrame[] = [];
    const rest = { objectZ: 0, objectX: 0, objectTilt: 0, neighbourX: 0 };
    const add = (stage: number, f: Partial<GraspFrame> & { caption: string }) => frames.push({ index: frames.length, stage, gripperZ: START_HEIGHT, opening: gripper.maxOpeningMm, ...rest, ...f });
    add(1, { caption: 'The camera sees the table from above.' });
    add(2, { caption: 'Every object in the image is outlined.' });
    add(3, { caption: `Target: ${object.name}.` });
    add(4, { caption: `Grasp point: ${Math.abs(grasp.offsetMm)} mm from the centre of mass, jaws ${Math.abs(grasp.angleDeg)} degrees off square.` });

    const graspZ = round(object.heightMm / 2);
    const blocked = outcome.id === 'too-wide' || outcome.id === 'collision';
    const approachEnd = blocked ? object.heightMm : graspZ;
    for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        add(5, { gripperZ: lerp(START_HEIGHT, approachEnd, t), neighbourX: outcome.id === 'collision' && i >= 5 ? (i - 4) * 5 : 0, caption: i < 6 ? 'The open gripper moves down.' : blocked ? (outcome.id === 'too-wide' ? 'The fingers land on top of the object.' : 'A finger pushes the neighbouring object.') : 'The fingers are beside the object.' });
    }
    let held = false;
    if (!blocked) {
        const squeezed = outcome.id === 'squeezed-out';
        for (let i = 1; i <= 5; i++) {
            const t = i / 5;
            add(6, { gripperZ: graspZ, opening: lerp(gripper.maxOpeningMm, squeezed ? 0 : object.widthMm, t), objectX: squeezed ? lerp(0, 15, t) : 0, objectTilt: squeezed ? lerp(0, 20, t) : 0, caption: squeezed ? 'The closing jaws push the object out sideways.' : i < 5 ? 'The jaws close.' : 'Both pads touch the object.' });
        }
        if (!squeezed) {
            held = outcome.success;
            for (let i = 1; i <= 6; i++) {
                const t = i / 6;
                const z = lerp(graspZ, graspZ + LIFT_HEIGHT, t);
                if (outcome.id === 'slip-on-lift') add(7, { gripperZ: z, opening: object.widthMm, objectZ: i <= 2 ? lerp(0, 25, i / 2) : 0, caption: i <= 2 ? 'The object starts to rise.' : 'The object slides out and falls back.' });
                else if (outcome.id === 'rotates') add(7, { gripperZ: z, opening: object.widthMm, objectZ: lerp(0, LIFT_HEIGHT, t), objectTilt: lerp(0, 30, Math.min(1, t * 2)), caption: 'The heavy end sinks: the object turns between the pads.' });
                else add(7, { gripperZ: z, opening: object.widthMm, objectZ: lerp(0, LIFT_HEIGHT, t), caption: 'The object rises with the gripper.' });
            }
        }
    }
    const last = frames[frames.length - 1];
    add(8, { gripperZ: last.gripperZ, opening: last.opening, objectZ: last.objectZ, objectX: last.objectX, objectTilt: last.objectTilt, neighbourX: last.neighbourX, caption: held ? 'Verified: the object is in the gripper.' : `Verification failed: ${OUTCOMES.find((o) => o.id === outcome.id)!.label}` });
    return { scenarioId: scenario.id, outcome, frames, stagesShown: [...new Set(frames.map((f) => f.stage))] };
}

/* ---------------- Scenarios ---------------- */

const GRIPPER = { maxOpeningMm: 80, forceN: 40, padLengthMm: 30, fingerThicknessMm: 12 };
const FREE = { clearanceMm: 40, description: 'The object stands alone on the table.' };

export const GRASP_SCENARIOS: GraspScenario[] = [
    { id: 'box-centred', title: 'A small box, grasped at its middle', objective: 'See a grasp in which every condition is met.', object: { name: 'Cardboard box', widthMm: 50, lengthMm: 80, heightMm: 40, massKg: 0.4, friction: 0.6, surface: 'Cardboard' }, gripper: GRIPPER, environment: FREE, grasp: { offsetMm: 0, angleDeg: 0 } },
    { id: 'smooth-heavy', title: 'A heavy, smooth cylinder', objective: 'See what limits a grasp when the object fits but is heavy and slippery.', object: { name: 'Oiled steel cylinder', widthMm: 60, lengthMm: 60, heightMm: 90, massKg: 2.0, friction: 0.15, surface: 'Oiled steel' }, gripper: GRIPPER, environment: FREE, grasp: { offsetMm: 0, angleDeg: 0 } },
    { id: 'too-wide', title: 'A wide crate', objective: 'See a grasp that fails before the gripper touches the sides of the object.', object: { name: 'Plastic crate', widthMm: 120, lengthMm: 160, heightMm: 60, massKg: 0.8, friction: 0.5, surface: 'Plastic' }, gripper: GRIPPER, environment: FREE, grasp: { offsetMm: 0, angleDeg: 0 } },
    { id: 'cluttered', title: 'A box packed against its neighbour', objective: 'See how the surroundings, not the object, can make a grasp fail.', object: { name: 'Cardboard box', widthMm: 50, lengthMm: 80, heightMm: 40, massKg: 0.4, friction: 0.6, surface: 'Cardboard' }, gripper: GRIPPER, environment: { clearanceMm: 5, description: 'Another box stands 5 mm away on one side.' }, grasp: { offsetMm: 0, angleDeg: 0 } },
    { id: 'bar-off-centre', title: 'A long bar, grasped near one end', objective: 'See why the place of the grasp along the object matters.', object: { name: 'Aluminium bar', widthMm: 30, lengthMm: 300, heightMm: 30, massKg: 0.8, friction: 0.5, surface: 'Aluminium' }, gripper: GRIPPER, environment: FREE, grasp: { offsetMm: 110, angleDeg: 0 } },
    { id: 'misaligned', title: 'A box, with the jaws turned', objective: 'See why the direction in which the jaws close matters.', object: { name: 'Plastic box', widthMm: 50, lengthMm: 80, heightMm: 40, massKg: 0.4, friction: 0.3, surface: 'Smooth plastic' }, gripper: GRIPPER, environment: FREE, grasp: { offsetMm: 0, angleDeg: 25 } },
];

export const getGraspScenario = (id: string): GraspScenario | undefined => GRASP_SCENARIOS.find((s) => s.id === id);

const runs = new Map<string, GraspRun>();
/** The precomputed sequence of a scenario (computed on first use, then fixed). */
export function getGraspRun(id: string): GraspRun | null {
    const scenario = getGraspScenario(id);
    if (!scenario) return null;
    let run = runs.get(id);
    if (!run) {
        run = computeGraspRun(scenario);
        runs.set(id, run);
    }
    return run;
}

/* ---------------- Playback ---------------- */

export const FRAME_MS = 500;
export const SPEEDS = [0.5, 1, 2];

export interface PlaybackState {
    scenarioId: string;
    frame: number;
    playing: boolean;
    speed: number;
    /** Time gathered toward the next frame, ms. */
    carryMs: number;
    /** The last frame has been reached at least once. */
    finished: boolean;
}

export type PlaybackAction = { type: 'select'; scenarioId: string } | { type: 'play' } | { type: 'pause' } | { type: 'reset' } | { type: 'step'; by: 1 | -1 } | { type: 'seek'; frame: number } | { type: 'set-speed'; speed: number } | { type: 'tick'; seconds: number };

export const createPlayback = (scenarioId = GRASP_SCENARIOS[0].id): PlaybackState => ({ scenarioId, frame: 0, playing: false, speed: 1, carryMs: 0, finished: false });

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
    const run = getGraspRun(state.scenarioId);
    if (!run) return state;
    const last = run.frames.length - 1;
    const at = (frame: number, extra: Partial<PlaybackState> = {}): PlaybackState => {
        const f = Math.min(last, Math.max(0, Math.round(frame)));
        return { ...state, ...extra, frame: f, carryMs: 0, finished: state.finished || f === last, playing: (extra.playing ?? state.playing) && f < last };
    };
    switch (action.type) {
        case 'select':
            return getGraspScenario(action.scenarioId) && action.scenarioId !== state.scenarioId ? { ...createPlayback(action.scenarioId), speed: state.speed } : state;
        case 'play':
            // Play from the end starts again from the beginning.
            return state.playing ? state : state.frame === last ? { ...state, frame: 0, carryMs: 0, playing: true } : { ...state, playing: true };
        case 'pause':
            return state.playing ? { ...state, playing: false } : state;
        case 'reset':
            return { ...state, frame: 0, carryMs: 0, playing: false };
        case 'step':
            return at(state.frame + action.by, { playing: false });
        case 'seek':
            return Number.isFinite(action.frame) ? at(action.frame, { playing: false }) : state;
        case 'set-speed':
            return SPEEDS.includes(action.speed) ? { ...state, speed: action.speed } : state;
        case 'tick': {
            if (!state.playing || !(action.seconds > 0)) return state;
            const total = state.carryMs + Math.min(action.seconds, 1) * 1000 * state.speed;
            const advance = Math.floor(total / FRAME_MS);
            if (advance === 0) return { ...state, carryMs: total };
            const next = at(state.frame + advance);
            return { ...next, carryMs: next.frame === last ? 0 : total - advance * FRAME_MS };
        }
    }
}

/* ---------------- Learning activities ---------------- */

export interface Change {
    id: string;
    label: string;
    apply: (scenario: GraspScenario) => GraspScenario;
}

/** One change at a time that a learner may try on a failing grasp. */
export const CHANGES: Change[] = [
    { id: 'more-force', label: 'Double the grip force.', apply: (s) => ({ ...s, gripper: { ...s.gripper, forceN: s.gripper.forceN * 2 } }) },
    { id: 'rubber-pads', label: 'Fit rubber pads that double the friction.', apply: (s) => ({ ...s, object: { ...s.object, friction: s.object.friction * 2 } }) },
    { id: 'centre', label: 'Grasp at the centre of mass.', apply: (s) => ({ ...s, grasp: { ...s.grasp, offsetMm: 0 } }) },
    { id: 'square', label: 'Turn the jaws square to the faces.', apply: (s) => ({ ...s, grasp: { ...s.grasp, angleDeg: 0 } }) },
    { id: 'wider-gripper', label: 'Use a gripper that opens twice as wide.', apply: (s) => ({ ...s, gripper: { ...s.gripper, maxOpeningMm: s.gripper.maxOpeningMm * 2 } }) },
    { id: 'clear-space', label: 'Move the neighbouring object away first.', apply: (s) => ({ ...s, environment: { ...s.environment, clearanceMm: 40 } }) },
];

/** The outcome each single change would give, by the model. */
export function tryChanges(scenario: GraspScenario): { change: Change; outcome: GraspOutcome }[] {
    return CHANGES.map((change) => ({ change, outcome: evaluateGrasp(change.apply(scenario), change.apply(scenario).grasp) }));
}

export interface ActivityFeedback {
    correct: boolean;
    text: string;
}

/** Was the predicted outcome the one the model gives? */
export function checkPrediction(scenarioId: string, predicted: string): ActivityFeedback | null {
    const run = getGraspRun(scenarioId);
    if (!run || !OUTCOMES.some((o) => o.id === predicted)) return null;
    const correct = run.outcome.id === predicted;
    return { correct, text: `${correct ? 'Correct.' : `Not what happens. Outcome: ${OUTCOMES.find((o) => o.id === run.outcome.id)!.label}`} ${run.outcome.explanation}` };
}

/** Does the chosen single change turn a failing grasp into a successful one? */
export function checkFix(scenarioId: string, changeId: string): ActivityFeedback | null {
    const scenario = getGraspScenario(scenarioId);
    const tried = scenario && tryChanges(scenario);
    const chosen = tried?.find((t) => t.change.id === changeId);
    if (!scenario || !tried || !chosen || evaluateGrasp(scenario).success) return null;
    const working = tried.filter((t) => t.outcome.success).map((t) => t.change.label);
    return { correct: chosen.outcome.success, text: chosen.outcome.success ? `Correct. With this change the grasp succeeds: ${chosen.outcome.explanation}` : `With this change the grasp still fails: ${chosen.outcome.explanation}${working.length ? '' : ' No single change in the list is enough for this grasp.'}` };
}

export interface GraspCandidate {
    id: string;
    label: string;
    grasp: GraspPoint;
}

/** The grasp-point activity: where on the long bar should the gripper take hold? */
export const GRASP_POINT_SCENARIO_ID = 'bar-off-centre';
export const GRASP_CANDIDATES: GraspCandidate[] = [
    { id: 'end', label: 'Near one end, jaws square to the bar.', grasp: { offsetMm: 110, angleDeg: 0 } },
    { id: 'middle', label: 'At the middle, jaws square to the bar.', grasp: { offsetMm: 0, angleDeg: 0 } },
    { id: 'middle-turned', label: 'At the middle, jaws turned 35 degrees.', grasp: { offsetMm: 0, angleDeg: 35 } },
    { id: 'quarter', label: 'A quarter of the way along, jaws square to the bar.', grasp: { offsetMm: 60, angleDeg: 0 } },
];

export function checkGraspPoint(candidateId: string): ActivityFeedback | null {
    const scenario = getGraspScenario(GRASP_POINT_SCENARIO_ID)!;
    const chosen = GRASP_CANDIDATES.find((c) => c.id === candidateId);
    if (!chosen) return null;
    const results = GRASP_CANDIDATES.map((c) => ({ c, outcome: evaluateGrasp(scenario, c.grasp) }));
    const good = results.filter((r) => r.outcome.success);
    const outcome = results.find((r) => r.c.id === candidateId)!.outcome;
    return { correct: outcome.success, text: `${outcome.success ? 'Correct.' : 'This grasp fails.'} ${outcome.explanation} By the model, ${good.length} of the ${results.length} candidates hold the bar.` };
}
