import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
    DEFAULT_KNOWLEDGE_DATASET,
    assertValidKnowledgeDataset,
} from '../../knowledge/index';
import {
    DEFAULT_INDUSTRY_MAP_DATASET,
    assertValidIndustryMap,
} from '../../industry-map/index';
import {
    DEFAULT_PARTS_EXPLORER_DATASET,
    assertValidPartsExplorer,
} from '../../parts-explorer/index';
import {
    DEFAULT_PRODUCT_TEARDOWNS_DATASET,
    assertValidProductTeardowns,
} from '../../product-teardowns/index';
import {
    DEFAULT_LEARNING_PATHS_DATASET,
    getAllLearningPaths,
    getLearningPathById,
    getLearningPathsByDomain,
    getLearningPathsByIndustry,
    getLearningPathsByRole,
    getLearningModules,
    getLearningTopics,
    getModulePrerequisites,
    checkPrerequisites,
    getRecommendedLearningSequence,
    getLearningActivities,
    getAssessmentsByModule,
    getRequiredCompetencies,
    getLearningPathProgress,
    getNextRecommendedModule,
    searchLearningPaths,
    detectCircularDependencies,
    calculateCompletionPercentage,
    completeModuleIfEligible,
    validateLearningPaths,
    assertValidLearningPaths,
    type LearnerProgressRecord,
} from '../index';

const sampleProgress: LearnerProgressRecord = {
    learnerId: 'learner-1',
    pathId: 'path-robotics-fundamentals',
    enrolmentDate: '2026-12-01',
    currentModuleId: 'mod-fund-kinematics-actuation',
    completedModuleIds: ['mod-fund-anatomy'],
    completedTopicIds: [
        'topic-robot-anatomy-classification',
        'topic-coordinate-frames-dof',
        'topic-kinematics-dynamics',
        'topic-servo-motor-fundamentals',
    ],
    completedActivityIds: ['act-fund-classify', 'act-fund-servo-id'],
    assessmentResults: [
        { assessmentId: 'assess-fund-terminology', passed: true, scorePercent: 90, completedAt: '2026-12-01' },
        { assessmentId: 'assess-fund-kinematics', passed: true, scorePercent: 85, completedAt: '2026-12-01' },
    ],
    competencyLevel: 'L1',
    completionPercentage: 33,
    lastActivityDate: '2026-12-01',
    status: 'In Progress',
};

describe('Feature 5: Learning Paths', () => {
    it('1. retrieves all 5 learning paths and by ID', () => {
        const all = getAllLearningPaths();
        assert.equal(all.length, 5);
        assert.ok(getLearningPathById('path-robotics-fundamentals'));
        assert.equal(getLearningPathById('unknown-path'), undefined);
    });

    it('2. retrieves learning paths by domain', () => {
        const autoPaths = getLearningPathsByDomain('industrial-automation');
        assert.ok(autoPaths.some((p) => p.id === 'path-industrial-automation'));
    });

    it('3. retrieves learning paths by industry', () => {
        const warehousePaths = getLearningPathsByIndustry('warehousing-and-logistics');
        assert.ok(warehousePaths.some((p) => p.id === 'path-mobile-robotics'));
    });

    it('4. retrieves learning paths by professional role', () => {
        const plcPaths = getLearningPathsByRole('automation-plc-engineer');
        assert.ok(plcPaths.some((p) => p.id === 'path-industrial-automation'));
    });

    it('5. retrieves modules for a learning path', () => {
        const mods = getLearningModules('path-robotics-fundamentals');
        assert.equal(mods.length, 3);
    });

    it('6. retrieves topics for a module mapped to Features 1-4', () => {
        const topics = getLearningTopics('mod-fund-kinematics-actuation');
        assert.ok(topics.some((t) => t.id === 'topic-servo-motor-fundamentals'));
        const servoTopic = topics.find((t) => t.id === 'topic-servo-motor-fundamentals');
        assert.ok(servoTopic?.componentIds.includes('servo-motor'));
        assert.ok(servoTopic?.internalPartIds.includes('servo-stator'));
    });

    it('7. checks mandatory, optional, and alternative prerequisites', () => {
        const prereqs = getModulePrerequisites('mod-fund-kinematics-actuation');
        assert.equal(prereqs[0].id, 'mod-fund-anatomy');

        const satisfiedCheck = checkPrerequisites('mod-fund-kinematics-actuation', sampleProgress);
        assert.equal(satisfiedCheck.satisfied, true);

        const missingCheck = checkPrerequisites('mod-fund-sensors-safety', sampleProgress);
        assert.equal(missingCheck.satisfied, false);
        assert.ok(missingCheck.missingModuleIds.includes('mod-fund-kinematics-actuation'));

        // Alternative group check on mod-pai-perception-fusion
        const altUnsatisfied = checkPrerequisites('mod-pai-perception-fusion', {
            completedModuleIds: ['mod-fund-sensors-safety'],
        });
        assert.equal(altUnsatisfied.satisfied, false);
        assert.equal(altUnsatisfied.missingAlternativeGroups.length, 1);

        const altSatisfied = checkPrerequisites('mod-pai-perception-fusion', {
            completedModuleIds: ['mod-fund-sensors-safety', 'mod-auto-plc-io'],
        });
        assert.equal(altSatisfied.satisfied, true);
    });

    it('8. detects circular dependencies in module prerequisites', () => {
        const cyclicModules = DEFAULT_LEARNING_PATHS_DATASET.modules.map((m) => {
            if (m.id === 'mod-fund-anatomy') return { ...m, prerequisiteModuleIds: ['mod-fund-sensors-safety'] };
            return m;
        });
        const cycles = detectCircularDependencies(cyclicModules);
        assert.ok(cycles.length >= 1);

        const report = validateLearningPaths({
            ...DEFAULT_LEARNING_PATHS_DATASET,
            modules: cyclicModules,
        });
        assert.equal(report.valid, false);
        assert.ok(report.circularDependencies.length >= 1);
    });

    it('9 & 10. generates ordered learning sequence and handles completed modules', () => {
        const seq = getRecommendedLearningSequence('path-robotics-fundamentals', sampleProgress);
        assert.equal(seq.length, 3);
        assert.equal(seq[0].module.id, 'mod-fund-anatomy');
        assert.equal(seq[0].status, 'completed');
        assert.equal(seq[1].module.id, 'mod-fund-kinematics-actuation');
        assert.equal(seq[1].status, 'available');
        assert.equal(seq[2].module.id, 'mod-fund-sensors-safety');
        assert.equal(seq[2].status, 'locked');
    });

    it('11. recommends next available module for a learner', () => {
        const rec = getNextRecommendedModule('learner-1', 'path-robotics-fundamentals', [sampleProgress]);
        assert.equal(rec.module?.id, 'mod-fund-kinematics-actuation');
        assert.match(rec.reason, /ready to start/i);
    });

    it('12. retrieves learning activities by module', () => {
        const acts = getLearningActivities('mod-ind-tuning-maintenance');
        assert.ok(acts.some((a) => a.id === 'act-ind-encoder-fault'));
    });

    it('13. retrieves assessments by module', () => {
        const assess = getAssessmentsByModule('mod-auto-safety-integration');
        assert.ok(assess.some((a) => a.id === 'assess-auto-safety' && a.competencyLevel === 'L4'));
    });

    it('14. retrieves role-based pathways and required competencies (15 roles)', () => {
        assert.equal(DEFAULT_LEARNING_PATHS_DATASET.rolePathways.length, 15);
        const safetyRole = getRequiredCompetencies('robot-safety-engineer');
        assert.ok(safetyRole);
        assert.equal(safetyRole.expectedCompetencyLevel, 'L4');
        assert.match(safetyRole.honestDisclaimer, /Demonstrated in simulation/i);
    });

    it('15. enforces completion conditions and calculates progress', () => {
        const path = getLearningPathById('path-robotics-fundamentals')!;
        const mod2 = getLearningModules('path-robotics-fundamentals').find(
            (m) => m.id === 'mod-fund-kinematics-actuation'
        )!;

        // Eligible when all topics, activities, and passed assessments are present
        const ok = completeModuleIfEligible(mod2, path, sampleProgress);
        assert.equal(ok.completed, true);
        assert.equal(ok.updated.completionPercentage, 67);
        assert.equal(calculateCompletionPercentage(path, ok.updated), 67);

        // Blocked when assessment is not passed
        const blocked = completeModuleIfEligible(mod2, path, {
            ...sampleProgress,
            assessmentResults: [],
        });
        assert.equal(blocked.completed, false);
        assert.ok(blocked.missingRequirements.some((r) => r.includes('Unpassed assessment')));

        const fetched = getLearningPathProgress('learner-1', 'path-robotics-fundamentals', [sampleProgress]);
        assert.equal(fetched?.learnerId, 'learner-1');
    });

    it('16. detects invalid progress records', () => {
        const badProgress: LearnerProgressRecord = {
            ...sampleProgress,
            pathId: 'non-existent-path',
            completionPercentage: 150,
        };
        const report = validateLearningPaths(
            DEFAULT_LEARNING_PATHS_DATASET,
            DEFAULT_KNOWLEDGE_DATASET,
            DEFAULT_PARTS_EXPLORER_DATASET,
            [badProgress]
        );
        assert.equal(report.valid, false);
        assert.ok(report.missingReferences.some((e) => e.message.includes('non-existent-path')));
        assert.ok(report.errors.some((e) => e.code === 'INVALID_PROGRESS'));
    });

    it('17. detects missing knowledge references and supports searchLearningPaths', () => {
        const brokenTopics = DEFAULT_LEARNING_PATHS_DATASET.topics.map((t, idx) =>
            idx === 0 ? { ...t, componentIds: ['missing-comp'] } : t
        );
        const report = validateLearningPaths({
            ...DEFAULT_LEARNING_PATHS_DATASET,
            topics: brokenTopics,
        });
        assert.equal(report.valid, false);
        assert.ok(report.missingReferences.some((e) => e.message.includes('missing-comp')));

        const hits = searchLearningPaths('Physical AI');
        assert.ok(hits.some((h) => h.path.id === 'path-physical-ai'));
        assert.deepEqual(searchLearningPaths('   '), []);
    });

    it('18. passes full validation while Features 1-4 remain unaffected', () => {
        assert.equal(assertValidKnowledgeDataset(DEFAULT_KNOWLEDGE_DATASET).valid, true);
        assert.equal(assertValidIndustryMap(DEFAULT_INDUSTRY_MAP_DATASET, DEFAULT_KNOWLEDGE_DATASET).valid, true);
        assert.equal(assertValidPartsExplorer(DEFAULT_PARTS_EXPLORER_DATASET).valid, true);
        assert.equal(assertValidProductTeardowns(DEFAULT_PRODUCT_TEARDOWNS_DATASET).valid, true);

        const report = assertValidLearningPaths();
        assert.equal(report.valid, true);
        assert.equal(report.errors.length, 0);
        assert.equal(report.totals.learningPaths, 5);
        assert.equal(report.totals.learningModules, 15);
        assert.equal(report.totals.topics, 24);
        assert.equal(report.totals.activities, 15);
        assert.equal(report.totals.assessmentMappings, 15);
        assert.equal(report.totals.rolePathways, 15);
    });
});
