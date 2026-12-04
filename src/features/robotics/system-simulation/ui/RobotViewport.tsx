'use client';

import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useDarkMode } from '@/platform/theme/useTheme';
import { type Mat4, type Vec3, add, axisX, axisY, axisZ, distance, origin, quaternionFromYTo, scale, sub } from '../engine/math';

/**
 * Rendering layer of the System Simulation Lab. It draws exactly the frames the kinematics
 * engine calculated: every link is a cylinder between two frame origins and every joint
 * marker lies on the joint's rotation axis. Nothing here computes robot motion.
 *
 * The engine is Z-up; three.js is Y-up, so the robot group is turned -90° about X.
 * Rotate, zoom and pan with the mouse or touch (OrbitControls).
 */

export interface RobotViewportProps {
    frames: Mat4[];
    /** Joint ids to show in the warning colour (those involved in a singularity). */
    warningJointIds: string[];
    target: Vec3 | null;
    /** null: not checked yet. */
    targetReachable: boolean | null;
    workspace: Vec3[] | null;
    /** Changing this number returns the camera to its starting view. */
    cameraResetKey: number;
}

interface Colours {
    link: string;
    joint: string;
    warning: string;
    tool: string;
    good: string;
    bad: string;
    muted: string;
    line: string;
}

function readColours(element: Element): Colours {
    const style = getComputedStyle(element);
    const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    return {
        link: token('--muted', 'gray'),
        joint: token('--accent', 'royalblue'),
        warning: token('--bad', 'firebrick'),
        tool: token('--stamp', 'crimson'),
        good: token('--good', 'seagreen'),
        bad: token('--bad', 'firebrick'),
        muted: token('--muted', 'gray'),
        line: token('--line', 'lightgray'),
    };
}

function Segment({ from, to, radius, colour }: { from: Vec3; to: Vec3; radius: number; colour: string }) {
    const length = distance(from, to);
    if (length < 1e-6) return null;
    return (
        <mesh position={scale(add(from, to), 0.5)} quaternion={quaternionFromYTo(sub(to, from))}>
            <cylinderGeometry args={[radius, radius, length, 20]} />
            <meshStandardMaterial color={colour} metalness={0.2} roughness={0.6} />
        </mesh>
    );
}

function JointMarker({ at, axis, colour }: { at: Vec3; axis: Vec3; colour: string }) {
    return (
        <mesh position={at} quaternion={quaternionFromYTo(axis)}>
            <cylinderGeometry args={[0.055, 0.055, 0.13, 24]} />
            <meshStandardMaterial color={colour} metalness={0.3} roughness={0.4} />
        </mesh>
    );
}

const CAMERA_POSITION: Vec3 = [1.9, 1.5, 1.9];
const CAMERA_TARGET: Vec3 = [0, 0.6, 0];

function Scene({ frames, warningJointIds, target, targetReachable, workspace, cameraResetKey, dark }: RobotViewportProps & { dark: boolean }) {
    const { gl } = useThree();
    const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
    // Colours come from the theme tokens and are read again when the theme changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `dark` is the trigger for re-reading the CSS variables
    const c = useMemo(() => readColours(gl.domElement), [gl, dark]);

    useEffect(() => {
        controls.current?.reset();
    }, [cameraResetKey]);

    const o = frames.map(origin);
    const tool = frames[6];
    const forearmMid = scale(add(o[2], o[4]), 0.5);
    const joints: { id: string; at: Vec3; axis: Vec3 }[] = [
        { id: 'j1', at: [0, 0, o[1][2] * 0.5], axis: axisZ(frames[0]) },
        { id: 'j2', at: o[1], axis: axisZ(frames[1]) },
        { id: 'j3', at: o[2], axis: axisZ(frames[2]) },
        { id: 'j4', at: forearmMid, axis: axisZ(frames[3]) },
        { id: 'j5', at: o[4], axis: axisZ(frames[4]) },
        { id: 'j6', at: add(o[5], scale(axisZ(frames[5]), distance(o[5], o[6]) * 0.6)), axis: axisZ(frames[5]) },
    ];
    const cloud = useMemo(() => (workspace ? new Float32Array(workspace.flat()) : null), [workspace]);
    const targetColour = targetReachable === null ? c.muted : targetReachable ? c.good : c.bad;

    return (
        <>
            <ambientLight intensity={dark ? 0.7 : 0.9} />
            <directionalLight position={[3, 5, 2]} intensity={1.1} />
            <gridHelper args={[3, 12, c.line, c.line]} />
            <group rotation={[-Math.PI / 2, 0, 0]}>
                {/* Base pedestal, then one cylinder per link between the calculated frame origins. */}
                <Segment from={[0, 0, 0]} to={o[1]} radius={0.09} colour={c.link} />
                <Segment from={o[1]} to={o[2]} radius={0.05} colour={c.link} />
                <Segment from={o[2]} to={o[4]} radius={0.04} colour={c.link} />
                <Segment from={o[4]} to={o[6]} radius={0.028} colour={c.link} />
                {joints.map((j) => (
                    <JointMarker key={j.id} at={j.at} axis={j.axis} colour={warningJointIds.includes(j.id) ? c.warning : c.joint} />
                ))}
                {/* Tool frame: X, Y and Z axes of the calculated tool transformation. */}
                <Segment from={o[6]} to={add(o[6], scale(axisX(tool), 0.12))} radius={0.006} colour={c.bad} />
                <Segment from={o[6]} to={add(o[6], scale(axisY(tool), 0.12))} radius={0.006} colour={c.good} />
                <Segment from={o[6]} to={add(o[6], scale(axisZ(tool), 0.14))} radius={0.006} colour={c.joint} />
                <mesh position={o[6]}>
                    <sphereGeometry args={[0.022, 16, 16]} />
                    <meshStandardMaterial color={c.tool} />
                </mesh>
                {target && (
                    <mesh position={target}>
                        <sphereGeometry args={[0.035, 20, 20]} />
                        <meshStandardMaterial color={targetColour} emissive={targetColour} emissiveIntensity={0.4} />
                    </mesh>
                )}
                {cloud && (
                    <points key={cloud.length}>
                        <bufferGeometry>
                            <bufferAttribute attach="attributes-position" args={[cloud, 3]} />
                        </bufferGeometry>
                        <pointsMaterial size={0.012} color={c.joint} transparent opacity={0.45} />
                    </points>
                )}
            </group>
            <OrbitControls ref={controls} makeDefault enablePan enableZoom enableRotate target={CAMERA_TARGET} />
        </>
    );
}

export default function RobotViewport(props: RobotViewportProps) {
    const [dark] = useDarkMode();
    return (
        <div className="w-full h-[360px] sm:h-[460px] xl:h-[560px] rounded-md bg-sunk overflow-hidden" role="img" aria-label="3D view of the robot arm. Drag to rotate, scroll or pinch to zoom, right-drag or two-finger drag to pan.">
            <Canvas camera={{ position: CAMERA_POSITION, fov: 45, near: 0.01, far: 100 }} dpr={[1, 2]}>
                <Scene {...props} dark={dark} />
            </Canvas>
        </div>
    );
}
