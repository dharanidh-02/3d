/**
 * Where a Parts Explorer component sits inside a Product Teardowns robot.
 *
 * Product Teardowns and Parts Explorer share one part record: each robot component names the Parts
 * Explorer part it is (its partRef). Locate in robot opens the robot workspace in Explore with that
 * component selected and framed. A robot whose 3D assembly draws the component is preferred, and
 * the robot and component the learner came from are preferred over any other.
 */

import { robotsUsingPart, sceneFor, teardownHref } from '../../robot-library/catalogue';

export interface ProductLocation {
    /** Robot model id. */
    productId: string;
    productName: string;
    /** Component id inside the robot. */
    nodeId: string;
    componentName: string;
    /** Number of drawn parts of the component in the robot's default assembly (0: tree only). */
    drawnParts: number;
    href: string;
}

/** Every robot component that is this part, drawn ones first. */
export function robotLocations(partId: string): ProductLocation[] {
    return robotsUsingPart(partId)
        .map(({ model, component }) => {
            const scene = sceneFor(model, model.defaultConfig);
            const drawnParts = scene.parts.filter((p) => p.shape && p.nodeId === component.id).length;
            return { productId: model.id, productName: model.name, nodeId: component.id, componentName: component.name, drawnParts, href: teardownHref({ robotId: model.id, mode: 'explore', componentId: component.id }) };
        })
        .sort((a, b) => Number(b.drawnParts > 0) - Number(a.drawnParts > 0));
}

export function locateInRobot(partId: string, prefer?: { robotId?: string | null; componentId?: string | null }): ProductLocation | null {
    const all = robotLocations(partId);
    if (prefer?.robotId) {
        const exact = all.find((l) => l.productId === prefer.robotId && (!prefer.componentId || l.nodeId === prefer.componentId));
        if (exact) return exact;
        const sameRobot = all.find((l) => l.productId === prefer.robotId);
        if (sameRobot) return sameRobot;
    }
    return all[0] ?? null;
}

/** Names of the robot models that use the part, for "Found in" lists. */
export function robotNames(partId: string): string[] {
    return [...new Set(robotLocations(partId).map((l) => l.productName))];
}
