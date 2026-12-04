import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DASHBOARD_MODULES } from '../../dashboard/registry';
import {
    ALPHABET,
    GLOSSARY_CATEGORIES,
    GLOSSARY_TERMS,
    INITIAL_GLOSSARY_VIEW,
    filterGlossary,
    getAllGlossaryTerms,
    getAvailableLetters,
    getGlossaryCategories,
    getGlossaryTermById,
    getGlossaryTermDetail,
    getRelatedTerms,
    getTermsByCategory,
    getTermsByComponent,
    glossaryViewReducer,
    hasActiveFilters,
    letterOf,
    searchGlossary,
    validateGlossary,
    type GlossaryTermRecord,
} from '../index';

const ROOT = process.cwd();
const APP = join(ROOT, 'src', 'app', 'robotics', '(app)');
const UI = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'glossary', 'ui', 'Glossary.tsx'), 'utf8');
const ids = (terms: GlossaryTermRecord[]) => terms.map((t) => t.id);

/** The research text split into pages, for checking citations. */
function researchPages(): Map<number, string> {
    const file = join(ROOT, 'docs', 'research', 'Sector Research — Robotics, Physical AI & Industrial Automation.txt');
    const pages = new Map<number, string>();
    let buffer: string[] = [];
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
        buffer.push(line);
        const m = line.match(/Page (\d+) of 105/);
        if (m) {
            pages.set(Number(m[1]), buffer.join('\n'));
            buffer = [];
        }
    }
    return pages;
}

describe('Task 7 Glossary', () => {
    it('1. loads about 80 complete, valid terms in 12 categories', () => {
        const report = validateGlossary();
        assert.deepEqual(report.errors, []);
        assert.equal(report.valid, true);
        assert.equal(GLOSSARY_TERMS.length, 91);
        assert.ok(GLOSSARY_TERMS.length >= 80 && GLOSSARY_TERMS.length <= 100);
        assert.equal(GLOSSARY_CATEGORIES.length, 12);
        const categories = getGlossaryCategories();
        assert.equal(categories.reduce((s, c) => s + c.count, 0), GLOSSARY_TERMS.length);
        for (const c of categories) assert.ok(c.count >= 4, `${c.name} has ${c.count} terms`);
        for (const t of GLOSSARY_TERMS) {
            assert.ok(t.term && t.shortDefinition && t.explanation && t.application, t.id);
            assert.ok(t.shortDefinition.length <= 200, `${t.id} short definition is short`);
            assert.ok(t.relatedTermIds.length >= 1, `${t.id} has a related term`);
            assert.equal(getGlossaryTermById(t.id), t);
        }
        assert.deepEqual(ids(getAllGlossaryTerms()), ids([...GLOSSARY_TERMS].sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }))));
        assert.equal(getGlossaryTermById('nope'), undefined);
        assert.deepEqual(report.totals, { terms: 91, categories: 12, verified: 24, inferred: 65, generic: 2, withAbbreviation: 35 });
    });

    it('1b. every research citation points at a page where the cited text really is', () => {
        const pages = researchPages();
        assert.equal(pages.size, 105);
        let checked = 0;
        for (const t of GLOSSARY_TERMS) {
            for (const s of t.sources) {
                const page = pages.get(s.page!);
                assert.ok(page, `${t.id}: page ${s.page}`);
                assert.ok(new RegExp(s.match, 'i').test(page), `${t.id}: "${s.match}" is not on page ${s.page}`);
                assert.match(s.section ?? '', /^§\d+(\.\d+){0,2}$/);
                checked++;
            }
        }
        assert.ok(checked >= 89);
        // The research has no glossary section, so most definitions are labelled Inferred, not Verified.
        assert.ok(GLOSSARY_TERMS.filter((t) => t.evidence === 'Inferred').length > GLOSSARY_TERMS.filter((t) => t.evidence === 'Verified').length);
    });

    it('2. searches by term', () => {
        assert.equal(searchGlossary('servo motor')[0].term.id, 'servo-motor');
        assert.equal(searchGlossary('Digital Twin')[0].term.id, 'digital-twin');
        assert.equal(searchGlossary('  light   curtain ')[0].term.id, 'light-curtain');
        assert.ok(searchGlossary('kinematics').length >= 2);
        assert.ok(searchGlossary('servo')[0].matchedFields.includes('term'));
        assert.deepEqual(searchGlossary(''), []);
        assert.deepEqual(searchGlossary('   '), []);
        for (const t of GLOSSARY_TERMS) assert.equal(searchGlossary(t.term)[0].term.id, t.id, `searching "${t.term}" finds it first`);
    });

    it('3. searches by abbreviation, acronym and other names', () => {
        for (const [query, id] of [['PLC', 'plc'], ['plc', 'plc'], ['HMI', 'hmi'], ['AMR', 'amr'], ['SLAM', 'slam'], ['TCP', 'tool-centre-point'], ['EOAT', 'end-effector'], ['OEE', 'oee'], ['FAT', 'factory-acceptance-test'], ['LOTO', 'lockout-tagout'], ['VLA', 'vision-language-action-model'], ['E-stop', 'emergency-stop'], ['I/O', 'input-output']]) {
            assert.equal(searchGlossary(query)[0].term.id, id, query);
        }
        assert.equal(searchGlossary('harmonic drive')[0].term.id, 'strain-wave-gear');
        assert.equal(searchGlossary('photo-eye')[0].term.id, 'photoelectric-sensor');
        assert.equal(searchGlossary('deadman')[0].term.id, 'enabling-switch');
        for (const t of GLOSSARY_TERMS.filter((x) => x.abbreviation)) assert.ok(ids(searchGlossary(t.abbreviation!).map((h) => h.term)).includes(t.id), t.abbreviation!);
    });

    it('4. searches definition and explanation keywords', () => {
        assert.deepEqual(ids(searchGlossary('laser').map((h) => h.term)).sort(), ['lidar', 'safety-laser-scanner']);
        assert.ok(ids(searchGlossary('compressed air').map((h) => h.term)).includes('pneumatics'));
        assert.ok(ids(searchGlossary('reward').map((h) => h.term)).includes('reinforcement-learning'));
        assert.ok(ids(searchGlossary('gravity').map((h) => h.term)).includes('holding-brake'));
        const hit = searchGlossary('reward').find((h) => h.term.id === 'reinforcement-learning')!;
        assert.ok(hit.matchedFields.includes('definition'));
        // A term match ranks above a mention in another definition.
        const encoder = searchGlossary('encoder');
        assert.equal(encoder[0].term.id, 'encoder');
        assert.ok(encoder.length > 1);
    });

    it('5. filters by category', () => {
        for (const c of GLOSSARY_CATEGORIES) {
            const list = filterGlossary({ categoryId: c.id });
            assert.ok(list.length > 0 && list.every((t) => t.categoryId === c.id), c.id);
            assert.deepEqual(ids(list), ids(getTermsByCategory(c.id)));
        }
        assert.equal(filterGlossary({ categoryId: 'safety' }).length, 15);
        assert.equal(filterGlossary({}).length, GLOSSARY_TERMS.length);
        assert.equal(hasActiveFilters({}), false);
        assert.equal(hasActiveFilters({ categoryId: 'safety' }), true);
    });

    it('6. filters alphabetically and knows which letters are empty', () => {
        const available = getAvailableLetters();
        assert.deepEqual(available, [...new Set(GLOSSARY_TERMS.map(letterOf))].sort());
        for (const letter of ALPHABET) {
            const list = filterGlossary({ letter });
            assert.equal(list.length > 0, available.includes(letter), letter);
            assert.ok(list.every((t) => t.term.toUpperCase().startsWith(letter)));
        }
        assert.ok(!available.includes('X') && !available.includes('Z'));
        assert.ok(ids(filterGlossary({ letter: 'P' })).includes('plc'), 'PLC is listed under its full name, Programmable logic controller');
        assert.ok(ids(filterGlossary({ letter: 'P' })).includes('payload'));
        assert.equal(ALPHABET.reduce((s, l) => s + filterGlossary({ letter: l }).length, 0), GLOSSARY_TERMS.length, 'every term is reachable from a letter');
    });

    it('7. combines search, category and letter', () => {
        assert.deepEqual(ids(filterGlossary({ query: 'safety', categoryId: 'plc-control' })), ['interlock']);
        assert.ok(filterGlossary({ query: 'safety' }).length > 5);
        const safetyS = filterGlossary({ categoryId: 'safety', letter: 'S' });
        assert.deepEqual(ids(safetyS), ['safety-distance', 'safety-integrity-level', 'safety-laser-scanner', 'safety-plc', 'speed-and-separation-monitoring', 'stop-category']);
        assert.deepEqual(ids(filterGlossary({ query: 'laser', categoryId: 'safety', letter: 'S' })), ['safety-laser-scanner']);
        assert.deepEqual(filterGlossary({ query: 'laser', categoryId: 'networks' }), []);
        assert.equal(filterGlossary({ query: 'plc' })[0].id, 'plc', 'search results stay in relevance order');
    });

    it('8. opens and closes term details through the screen state', () => {
        let view = INITIAL_GLOSSARY_VIEW;
        assert.equal(view.selectedId, null);
        view = glossaryViewReducer(view, { type: 'open', id: 'plc' });
        assert.equal(view.selectedId, 'plc');
        assert.equal(glossaryViewReducer(view, { type: 'open', id: 'nope' }), view, 'an unknown term is ignored');
        view = glossaryViewReducer(view, { type: 'search', query: 'laser' });
        assert.equal(view.selectedId, 'plc', 'searching keeps the open term');
        view = glossaryViewReducer(view, { type: 'close' });
        assert.equal(view.selectedId, null);
        assert.equal(view.query, 'laser');
        view = glossaryViewReducer(view, { type: 'clear-search' });
        assert.equal(view.query, '');
        // Filters toggle and clear.
        view = glossaryViewReducer(view, { type: 'category', categoryId: 'safety' });
        view = glossaryViewReducer(view, { type: 'letter', letter: 'S' });
        assert.deepEqual([view.categoryId, view.letter], ['safety', 'S']);
        assert.equal(glossaryViewReducer(view, { type: 'letter', letter: 'X' }), view, 'a letter with no terms cannot be selected');
        assert.equal(glossaryViewReducer(view, { type: 'category', categoryId: 'safety' }).categoryId, null, 'selecting the active category clears it');
        assert.equal(glossaryViewReducer(view, { type: 'letter', letter: 'S' }).letter, null);
        view = glossaryViewReducer({ ...view, query: 'x', selectedId: 'plc' }, { type: 'clear-filters' });
        assert.deepEqual(view, { query: '', categoryId: null, letter: null, selectedId: 'plc' });

        const detail = getGlossaryTermDetail('plc')!;
        assert.equal(detail.term.id, 'plc');
        assert.equal(detail.category.name, 'PLC and Control Systems');
        assert.ok(detail.components.some((c) => c.id === 'plc') && detail.references.length >= 1 && detail.learningUnits.length >= 1 && detail.machines.length === 1);
        assert.equal(getGlossaryTermDetail('nope'), null);
        for (const text of ['Close', 'Explanation', 'In industry', 'Related terms', 'Related components', 'Related learning units', 'Standards and references', 'Evidence', 'Abbreviation']) assert.ok(UI.includes(text), text);
    });

    it('9. navigates between related terms', () => {
        for (const t of GLOSSARY_TERMS) {
            const related = getRelatedTerms(t.id);
            assert.equal(related.length, t.relatedTermIds.length, `${t.id}: every related term exists`);
            assert.ok(!related.includes(t));
        }
        let view = glossaryViewReducer(INITIAL_GLOSSARY_VIEW, { type: 'open', id: 'servo-motor' });
        const next = getGlossaryTermDetail(view.selectedId!)!.relatedTerms[0];
        view = glossaryViewReducer(view, { type: 'open', id: next.id });
        assert.equal(view.selectedId, 'servo-drive');
        assert.ok(getGlossaryTermDetail('servo-drive')!.relatedTerms.some((r) => r.id === 'servo-motor'), 'and back again');
        assert.deepEqual(getRelatedTerms('nope'), []);
        // Every term can be reached from another term.
        const referenced = new Set(GLOSSARY_TERMS.flatMap((t) => t.relatedTermIds));
        assert.deepEqual(GLOSSARY_TERMS.filter((t) => !referenced.has(t.id)).map((t) => t.id), []);
    });

    it('10. returns an empty result for a search with no match', () => {
        assert.deepEqual(searchGlossary('zzzzqqq'), []);
        assert.deepEqual(filterGlossary({ query: 'zzzzqqq' }), []);
        assert.deepEqual(filterGlossary({ query: 'servo zzzz' }), [], 'every word must match');
        assert.deepEqual(filterGlossary({ letter: 'X' }), []);
        assert.equal(hasActiveFilters({ query: 'zzzzqqq' }), true);
        for (const text of ['No terms match.', 'Clear all filters', 'Clear search']) assert.ok(UI.includes(text), text);
    });

    it('11. rejects invalid or missing term data', () => {
        const base = GLOSSARY_TERMS[0];
        const codes = (terms: unknown[]) => validateGlossary([...GLOSSARY_TERMS.slice(1), ...(terms as GlossaryTermRecord[])]).errors.map((e) => e.code);
        assert.ok(codes([{ ...base, shortDefinition: '' }]).includes('INCOMPLETE'));
        assert.ok(codes([{ ...base, id: 'Bad Id' }]).includes('INVALID_ID'));
        assert.ok(codes([base, { ...base }]).includes('DUPLICATE_ID'));
        assert.ok(codes([base, { ...base, id: 'copy' }]).includes('DUPLICATE_TERM'));
        assert.ok(codes([base, { ...base, id: 'copy', term: 'Other' }]).includes('DUPLICATE_DEFINITION'));
        assert.ok(codes([{ ...base, categoryId: 'nope' }]).includes('UNKNOWN_CATEGORY'));
        assert.ok(codes([{ ...base, relatedTermIds: ['nope'] }]).includes('MISSING_REFERENCE'));
        assert.ok(codes([{ ...base, relatedTermIds: [base.id] }]).includes('SELF_REFERENCE'));
        assert.ok(codes([{ ...base, componentIds: ['nope'] }]).includes('MISSING_REFERENCE'));
        assert.ok(codes([{ ...base, referenceIds: ['nope'] }]).includes('MISSING_REFERENCE'));
        assert.ok(codes([{ ...base, evidence: 'Verified', sources: [] }]).includes('EVIDENCE'), 'Verified without a citation');
        assert.ok(codes([{ ...base, evidence: 'Generic' }]).includes('EVIDENCE'), 'Generic with a citation');
        assert.ok(codes([{ ...base, sources: [{ ...base.sources[0], page: 0 }] }]).includes('INVALID_SOURCE'));
        assert.ok(codes([{ ...base, application: 'It lifts 10 kg.' }]).includes('UNSOURCED_NUMBER'), 'an invented number is rejected');
        assert.ok(codes([null]).includes('INVALID_ID'));
        assert.ok(validateGlossary(GLOSSARY_TERMS.filter((t) => t.categoryId !== 'sensors')).errors.some((e) => e.code === 'EMPTY_CATEGORY'));
        // Queries stay safe on a broken list.
        assert.deepEqual(searchGlossary('plc', []), []);
        assert.equal(getGlossaryTermDetail('plc', []), null);
    });

    it('12. shows an accurate evidence label for every term', () => {
        for (const t of GLOSSARY_TERMS) {
            assert.ok(['Verified', 'Inferred', 'Generic'].includes(t.evidence), t.id);
            assert.equal(t.evidence === 'Generic', t.sources.length === 0, `${t.id}: only Generic terms have no citation`);
        }
        assert.deepEqual(ids(GLOSSARY_TERMS.filter((t) => t.evidence === 'Generic')).sort(), ['forward-kinematics', 'tool-centre-point']);
        assert.equal((UI.match(/<EvidenceChip label=\{term\.evidence\} \/>/g) ?? []).length, 3, 'card, detail header and evidence section');
        for (const text of ['EvidenceLegend', 'Sources sources={term.sources}', 'The research states this definition', 'does not define it', 'not in the project research']) assert.ok(UI.includes(text), text);
        // The only number with a unit is a cited research fact.
        const numeric = GLOSSARY_TERMS.filter((t) => /\d+\s?mm\/s/.test(t.shortDefinition + t.explanation));
        assert.deepEqual(ids(numeric), ['manual-reduced-speed']);
        assert.equal(numeric[0].evidence, 'Verified');
    });

    it('13. links only to real records and built routes', () => {
        const linked = new Set<string>();
        for (const t of GLOSSARY_TERMS) {
            const d = getGlossaryTermDetail(t.id)!;
            assert.equal(d.components.length, t.componentIds.length);
            assert.equal(d.references.length, t.referenceIds.length);
            for (const m of d.moduleLinks) {
                linked.add(m.moduleId);
                const mod = DASHBOARD_MODULES.find((x) => x.id === m.moduleId)!;
                assert.equal(mod.implementation, 'built');
                const page = join(APP, ...m.href.split('/').filter(Boolean), 'page.tsx');
                assert.ok(existsSync(page) && !readFileSync(page, 'utf8').includes('ModulePlaceholder'), m.href);
            }
        }
        assert.deepEqual([...linked].sort(), ['industry-map', 'learning-paths', 'parts-explorer', 'product-teardowns', 'reference-library']);
        assert.ok(getGlossaryTermDetail('servo-motor')!.moduleLinks.some((m) => m.moduleId === 'product-teardowns'));
        assert.ok(ids(getTermsByComponent('servo-motor')).includes('servo-motor'));
        // Exam Prep is not built, so nothing links to it.
        const placeholder = DASHBOARD_MODULES.map((m) => (m.id === 'parts-explorer' ? { ...m, implementation: 'placeholder' as const } : m));
        assert.ok(!getGlossaryTermDetail('servo-motor', GLOSSARY_TERMS, placeholder)!.moduleLinks.some((m) => m.moduleId === 'parts-explorer'), 'a module that is not built is never linked');

        const page = readFileSync(join(APP, 'terms', 'page.tsx'), 'utf8');
        assert.ok(page.includes('Glossary') && !page.includes('ModulePlaceholder'));
        assert.equal(DASHBOARD_MODULES.find((m) => m.id === 'glossary')!.implementation, 'built');
        assert.ok(UI.includes("from '@/features/sector-shell/nav'") && !UI.includes("from 'next/link'"));
        assert.deepEqual([...UI.matchAll(/href="(\/[^"]*)"/g)], [], 'no hard-coded routes');
        // The shared content file carries the same terms for Exam Prep and shared modules.
        const content = readFileSync(join(ROOT, 'src', 'features', 'robotics', 'content', 'glossary.ts'), 'utf8');
        assert.ok(content.includes('GLOSSARY_TERMS.map'));
    });

    it('14. UI source is accessible, responsive and themed (static check; the browser check is separate)', () => {
        for (const token of ['htmlFor="glossary-search"', 'type="search"', 'aria-pressed', 'aria-label', 'aria-live="polite"', 'disabled={!available.has(l)}', 'role="group"', '<nav']) assert.ok(UI.includes(token), token);
        for (const cls of ['md:grid-cols-2', 'xl:grid-cols-3', 'xl:grid-cols-2', 'flex-wrap', 'min-w-0']) assert.ok(UI.includes(cls), cls);
        assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(UI), false, 'no hard-coded colours');
        assert.equal(/\b(bg|text|border)-(white|black|gray|slate|zinc|neutral|red|green|blue|yellow)-?\d*/.test(UI), false);
        assert.equal(/\p{Extended_Pictographic}/u.test(UI + JSON.stringify(GLOSSARY_TERMS)), false, 'no emoji');
    });
});
