/**
 * Task 9 System Simulation Lab: guided explanations. General engineering teaching text
 * (evidence: Generic). Each links to existing Glossary terms where one exists.
 */

import type { EvidenceLabel } from '../industry-map/schemas/explorer';

export interface ConceptNote {
    id: string;
    title: string;
    text: string;
    /** What to try in the lab to see it. */
    tryIt: string;
    glossaryTermIds: string[];
    evidence: EvidenceLabel;
    tab: 'kinematics' | 'servo';
}

export const CONCEPT_NOTES: ConceptNote[] = [
    { id: 'joint-coordinates', tab: 'kinematics', evidence: 'Generic', title: 'Joint coordinates', text: 'A robot pose can be described by its joint angles: one number per joint. Each joint has a lower and an upper limit that it cannot pass.', tryIt: 'Move one slider at a time and watch which part of the arm turns.', glossaryTermIds: ['degrees-of-freedom', 'jogging'] },
    { id: 'forward-kinematics', tab: 'kinematics', evidence: 'Generic', title: 'Forward kinematics', text: 'Forward kinematics calculates where the tool is from the joint angles. Each joint contributes one transformation matrix, and multiplying them in order gives the tool position and orientation.', tryIt: 'Change a joint and read the new X, Y and Z of the tool.', glossaryTermIds: ['forward-kinematics', 'coordinate-frame'] },
    { id: 'end-effector-pose', tab: 'kinematics', evidence: 'Generic', title: 'End-effector pose', text: 'A pose is a position (X, Y, Z) and an orientation, shown here as roll, pitch and yaw. The wrist joints mainly change the orientation; the first three joints mainly change the position.', tryIt: 'Move only J4, J5 and J6 and compare how far the position and the orientation change.', glossaryTermIds: ['pose-estimation', 'tool-centre-point'] },
    { id: 'inverse-kinematics', tab: 'kinematics', evidence: 'Generic', title: 'Inverse kinematics', text: 'Inverse kinematics works backwards: it finds joint angles that put the tool at a wanted position. There may be several solutions or none, and a solution only counts if every joint is inside its limits.', tryIt: 'Enter a target position and choose "Move to target".', glossaryTermIds: ['inverse-kinematics'] },
    { id: 'workspace', tab: 'kinematics', evidence: 'Generic', title: 'Workspace and reachability', text: 'The workspace is the set of points the tool can reach. It is smaller than a sphere of radius "arm length": joint limits cut parts away and there is a region near the base the arm cannot fold into.', tryIt: 'Show the workspace sample, then test a target close to the base axis.', glossaryTermIds: ['degrees-of-freedom', 'payload'] },
    { id: 'jacobian', tab: 'kinematics', evidence: 'Generic', title: 'Jacobian', text: 'The Jacobian relates joint speeds to the speed of the tool. Each column shows how the tool moves when one joint turns. When the columns stop being independent, some tool motion becomes impossible.', tryIt: 'Watch det(J) as you approach one of the singular poses.', glossaryTermIds: ['inverse-kinematics', 'singularity'] },
    { id: 'singularity', tab: 'kinematics', evidence: 'Generic', title: 'Singularity', text: 'At a singularity the arm loses the ability to move the tool in some direction, and nearby a small tool motion needs very fast joint motion. A robot controller slows down or stops with an alarm there, so paths are taught to avoid these poses.', tryIt: 'Open the wrist, elbow and shoulder singularity poses and read what each one lines up.', glossaryTermIds: ['singularity', 'inverse-kinematics'] },
    { id: 'servo-control', tab: 'servo', evidence: 'Generic', title: 'Servo control', text: 'A servo loop measures the position, compares it with the reference and drives the motor to remove the difference. The controller gains decide how strongly it reacts.', tryIt: 'Raise the proportional gain and watch the response get faster.', glossaryTermIds: ['closed-loop-control', 'servo-drive', 'pid-control'] },
    { id: 'step-response', tab: 'servo', evidence: 'Generic', title: 'Step response', text: 'A step response shows what the output does when the reference jumps to a new value. Rise time, overshoot, settling time and steady-state error describe its quality.', tryIt: 'Raise Kp until the response overshoots, then add Kd to damp it.', glossaryTermIds: ['pid-control', 'closed-loop-control'] },
    { id: 'bode-plot', tab: 'servo', evidence: 'Generic', title: 'Bode plot', text: 'A Bode plot shows how the open loop amplifies and delays signals of each frequency. The phase margin, read where the gain crosses 0 dB, tells how far the loop is from instability: a small margin goes with a large overshoot.', tryIt: 'Compare the phase margin with the overshoot as you change the gains.', glossaryTermIds: ['pid-control'] },
];
