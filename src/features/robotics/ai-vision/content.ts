/**
 * Task 17 AI & Vision Lab: learning content and links to other modules.
 *
 * Evidence on a note describes its TEXT:
 *   Verified : the cited research passage states it.
 *   Inferred : the research names the subject at the cited place; the wording is standard
 *              engineering teaching text.
 *   Generic  : general engineering knowledge, not established by the project research.
 */

import { DASHBOARD_MODULES } from '../dashboard/registry';
import type { DashboardModuleDefinition } from '../dashboard/types';
import { GLOSSARY_TERMS } from '../glossary/data/terms';
import { DOC_MAIN } from '../industry-map/data/explorerSources';
import type { EvidenceLabel } from '../industry-map/schemas/explorer';
import type { SourceReference } from '../knowledge/schemas/types';

export const MODULE_ID = 'ai-vision-lab';

export interface VisionSource extends SourceReference {
    match: string;
}

const s = (match: string, section: string, page: number): VisionSource => ({ documentName: DOC_MAIN, section, page, evidenceType: 'finding', match });

export type NoteTopic = 'vision' | 'physical-ai';

export interface LabNote {
    id: string;
    title: string;
    text: string;
    topic: NoteTopic;
    glossaryTermIds: string[];
    evidence: EvidenceLabel;
    sources: VisionSource[];
}

export const LAB_NOTES: LabNote[] = [
    { id: 'machine-vision', topic: 'vision', title: 'Machine vision', text: 'The research describes a camera as letting robots find, measure and inspect parts that are not perfectly positioned, giving images, poses and pass or fail results. Its learning task uses synthetic images with lighting, noise and occlusion.', glossaryTermIds: ['machine-vision', 'pose-estimation'], evidence: 'Verified', sources: [s('find, measure', '§3.3', 21), s('images with', '§3.3', 21)] },
    { id: 'job-build', topic: 'vision', title: 'How a vision job is built', text: 'The research gives the order: set up the image, locate the part (by edge, blob or pattern), apply inspection tools, then logic and outputs. Tuning uses good parts, acceptable variation and known failures to set ranges and thresholds.', glossaryTermIds: ['machine-vision'], evidence: 'Verified', sources: [s('(fixture via edge, blob or pattern)', '§3.6.6', 35), s('variation and known failures; tune', '§3.6.6', 35)] },
    { id: 'lighting', topic: 'vision', title: 'Lighting', text: 'The research states that vision reliability depends on controlled lighting, with glare, shadows and contrast as the typical problems. An image that is too dark changes every grey value, and a check that compares against a reference then reports differences on a good part.', glossaryTermIds: ['machine-vision'], evidence: 'Verified', sources: [s('Glare,', '§3.3', 21)] },
    { id: 'preprocessing', topic: 'vision', title: 'Preprocessing', text: 'Preprocessing prepares an image for the tool that follows: remove noise, bring out contrast, reduce colour to grey, separate part from background. Each step also removes information, so only the steps the tool needs are used.', glossaryTermIds: [], evidence: 'Generic', sources: [] },
    { id: 'classical-vs-learned', topic: 'vision', title: 'Rule-based tools and trained models', text: 'This lab uses rule-based tools: a threshold, connected regions and a shape rule. The research plans a detection model trained on synthetic images for the vision station; no such model is part of this project yet, so none is used or imitated here.', glossaryTermIds: ['machine-vision'], evidence: 'Verified', sources: [s('detection model', '§9.2', 70)] },
    { id: 'physical-ai', topic: 'physical-ai', title: 'Learned grasping', text: 'The research plans learned grasping as reinforcement learning in a physics simulator with domain randomisation, judged by success rate and failure cases. It names a practical task: a grasp policy that fails on shiny objects is improved by adding randomisation, retraining and evaluating.', glossaryTermIds: ['physical-ai', 'reinforcement-learning', 'domain-randomisation', 'sim-to-real'], evidence: 'Verified', sources: [s('MuJoCo RL with', '§9.2', 70), s('Policy fails on', '§14', 84)] },
    { id: 'grasp-physics', topic: 'physical-ai', title: 'What holds an object in a gripper', text: 'A parallel gripper holds by friction. The friction at the two pads must exceed the weight, the jaws must close nearly square to the faces they touch, and a grasp far from the centre of mass lets the weight turn the object between the pads. The research lists holding force and safety factor among the engineering calculations for grippers.', glossaryTermIds: ['gripper', 'end-effector'], evidence: 'Inferred', sources: [s('(holding force, safety', '§9.5', 75)] },
    { id: 'this-model', topic: 'physical-ai', title: 'What the sequences in this lab are', text: 'The grasp sequences here come from a few rules, not from a physics simulator or a trained policy. They show which condition decides the outcome. They cannot show what a learned policy would do, how contact really behaves, or how a result changes from simulation to a real robot.', glossaryTermIds: ['sim-to-real'], evidence: 'Generic', sources: [] },
];

/** What the lab does and does not contain. Shown to the learner. */
export const LAB_LIMITS: string[] = [
    'Every image is a drawing generated by code. It is not a photograph and not a render of a real camera, lens or light.',
    'No trained model runs. Detection is thresholding plus a shape rule; its score is a shape-match score, not a model confidence.',
    'The shape rule expects parts that lie square to the image and do not touch. It fails on others, on purpose.',
    'The comparison with the reference assumes the part sits in exactly the same place in every image.',
    'Grasp sequences are computed from a simple rule-based model. No physics simulator, learned policy or robot is involved.',
    'Stages 1 to 4 of a grasp sequence are scripted from the scenario description: no perception runs.',
    'Every size, mass, force and friction value is a Practice simulation value.',
];

export const TUTOR_LIMITS = 'The tutor can explain image processing, inspection and grasping. It cannot produce a detection, a measurement or a grasp result, and it does not check your answers: those come from the application.';

export interface ModuleLink {
    id: string;
    name: string;
    href: string | null;
    built: boolean;
    icon: string;
    detail: string;
}

export function getModuleLinks(registry: DashboardModuleDefinition[] = DASHBOARD_MODULES): ModuleLink[] {
    const detail: Record<string, string> = {
        'learning-paths': 'The perception and physical AI units this lab supports',
        'parts-explorer': 'Cameras, lighting and grippers as components',
        'product-teardowns': 'Where the camera and the gripper sit in a machine',
        'build-repair-bench': 'Changing and building a gripper',
        glossary: 'Terms used in this lab',
        'my-progress': 'Will show the experiments completed here',
    };
    return Object.keys(detail).flatMap((id) => {
        const mod = registry.find((m) => m.id === id);
        if (!mod) return [];
        const built = mod.implementation === 'built' && !!mod.href;
        return [{ id, name: mod.name, href: built ? mod.href : null, built, icon: mod.icon, detail: detail[id] }];
    });
}

export const getNotes = (topic: NoteTopic): LabNote[] => LAB_NOTES.filter((n) => n.topic === topic);
export const termName = (id: string): string | null => GLOSSARY_TERMS.find((t) => t.id === id)?.term ?? null;
