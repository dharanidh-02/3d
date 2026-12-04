import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateCadSpec } from '../module/cadAssembly';
import { PRODUCT_MODELS } from '../sector/models';
import { getPartModel } from '../../parts-explorer/catalogue/partModels';

describe('Product Teardowns & Parts Explorer Redevelopment', () => {
    it('provides valid CadProductSpec for all 6 products', () => {
        const productIds = Object.keys(PRODUCT_MODELS);
        assert.equal(productIds.length, 6);
        for (const id of productIds) {
            const entry = PRODUCT_MODELS[id];
            assert.ok(entry.cad, `Expected cad spec for ${id}`);
            const errors = validateCadSpec(entry.model, entry.cad);
            assert.deepEqual(errors, [], `CAD validation errors for ${id}: ${errors.join('; ')}`);
        }
    });

    it('includes all 6 realistic product images in public/images/products', () => {
        const expected = [
            'industrial-servo-motor.jpg',
            'six-axis-robot.jpg',
            'collaborative-robot.jpg',
            'amr.jpg',
            'safety-laser-scanner.jpg',
            'plc-automation-cell.jpg',
        ];
        for (const file of expected) {
            const full = path.resolve(process.cwd(), 'public/images/products', file);
            assert.ok(fs.existsSync(full), `Missing product image: ${file}`);
            assert.ok(fs.statSync(full).size > 10000, `Image too small: ${file}`);
        }
    });

    it('maps individual parts in Parts Explorer to their own 3D models', () => {
        const enc = getPartModel('encoder', 'Encoder', 'manipulator-and-motion');
        assert.equal(enc.sourceKind, 'dedicated-procedural');
        assert.ok(enc.model.parts.some((p) => p.id === 'enc-disc' && p.shape));
        assert.ok(!enc.model.parts.some((p) => p.id === 'sm-stator'));

        const hd = getPartModel('harmonic-drive', 'Harmonic Drive', 'manipulator-and-motion');
        assert.equal(hd.sourceKind, 'dedicated-procedural');
        assert.ok(hd.model.parts.some((p) => p.id === 'hd-flex' && p.shape));

        const fallback = getPartModel('unknown-custom-part', 'Custom Sensor', 'perception-and-vision');
        assert.equal(fallback.sourceKind, 'family-educational');
        assert.ok(fallback.model.parts.some((p) => p.shape));
    });
});
