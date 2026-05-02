/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { Key, Copy, Check, Download, Info, Settings2, Code2, Eye, RotateCcw, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { CSG } from 'three-csg-ts';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

type Series = '500' | '600' | '1200' | 'YALE' | 'YALE500' | 'YALE600' | 'CUSTOM';
type BaseModel = 'parametric' | 'custom';
type KeywayType = 'standard' | 'paracentric' | 'complex' | 'yale' | 'none';

interface SystemData {
  depths: number[];
  shoulderToFirst: number;
  pitch: number;
  bladeHeight: number;
  bladeThickness: number;
  bladeLength: number;
  pins: number;
  name: string;
  keywayType: KeywayType;
  paracentricGrooves?: number;
  paracentricDepth?: number;
}

const SYSTEMS: Record<Series, SystemData> = {
  '500': {
    name: 'Ruko 500',
    depths: [8.85, 8.37, 7.90, 7.42, 6.95, 6.47, 6.00, 5.52, 5.05, 4.57],
    shoulderToFirst: 6.0,
    pitch: 4.0,
    bladeHeight: 8.85,
    bladeThickness: 2.15,
    bladeLength: 30.0,
    pins: 5,
    keywayType: 'standard',
  },
  '600': {
    name: 'Ruko 600',
    depths: [8.85, 8.37, 7.90, 7.42, 6.95, 6.47, 6.00, 5.52, 5.05, 4.57],
    shoulderToFirst: 6.0,
    pitch: 4.0,
    bladeHeight: 8.85,
    bladeThickness: 2.15,
    bladeLength: 34.0,
    pins: 6,
    keywayType: 'standard',
  },
  '1200': {
    name: 'Ruko 1200 (d12)',
    depths: [8.0, 7.5, 7.0, 6.5, 6.0, 5.5],
    shoulderToFirst: 5.5,
    pitch: 3.8,
    bladeHeight: 8.85,
    bladeThickness: 2.15,
    bladeLength: 32.5,
    pins: 6,
    keywayType: 'complex',
  },
  'YALE': {
    name: 'Yale System',
    depths: [8.40, 7.92, 7.44, 6.96, 6.48, 6.00, 5.52, 5.04, 4.56, 4.08],
    shoulderToFirst: 8.2,
    pitch: 4.4,
    bladeHeight: 8.0,
    bladeThickness: 2.0,
    bladeLength: 26.0,
    pins: 5,
    keywayType: 'yale',
  },
  'YALE500': {
    name: 'Yale 500',
    depths: [8.40, 7.92, 7.44, 6.96, 6.48, 6.00, 5.52, 5.04, 4.56, 4.08],
    shoulderToFirst: 8.2,
    pitch: 4.4,
    bladeHeight: 8.0,
    bladeThickness: 2.0,
    bladeLength: 30.0,
    pins: 5,
    keywayType: 'yale',
  },
  'YALE600': {
    name: 'Yale 600',
    depths: [8.40, 7.92, 7.44, 6.96, 6.48, 6.00, 5.52, 5.04, 4.56, 4.08],
    shoulderToFirst: 8.2,
    pitch: 4.4,
    bladeHeight: 8.0,
    bladeThickness: 2.0,
    bladeLength: 34.0,
    pins: 6,
    keywayType: 'yale',
  },
  'CUSTOM': {
    name: 'Custom System',
    depths: [8.85, 8.37, 7.90, 7.42, 6.95, 6.47, 6.00, 5.52, 5.05, 4.57],
    shoulderToFirst: 6.0,
    pitch: 4.0,
    bladeHeight: 8.85,
    bladeThickness: 2.15,
    bladeLength: 30.0,
    pins: 5,
    keywayType: 'standard',
    paracentricGrooves: 3,
    paracentricDepth: 1.5,
  },
};

function KeyModel({ 
  series, 
  keyCode, 
  system, 
  customGeometry, 
  useUploaded,
  transform,
  keywayOverride
}: { 
  series: Series, 
  keyCode: string, 
  system: SystemData, 
  customGeometry: THREE.BufferGeometry | null, 
  useUploaded: boolean,
  transform: { x: number, y: number, z: number, rx: number, ry: number, rz: number, scale: number },
  keywayOverride?: KeywayType
}) {
  const geometries = useMemo(() => {
    try {
      if (!system || system.bladeLength <= 1 || system.bladeHeight <= 1) {
        return { 
          blade: new THREE.BoxGeometry(1, 1, 1),
          head: null
        };
      }
      const isD12 = series === '1200';
      const keyway = keywayOverride || system.keywayType;
      let bladeMesh: THREE.Mesh;

      if (useUploaded && customGeometry) {
        const tempGeo = customGeometry.clone();
        const s = Number(transform.scale) || 1;
        tempGeo.scale(s, s, s);
        tempGeo.rotateX(THREE.MathUtils.degToRad(Number(transform.rx) || 0));
        tempGeo.rotateY(THREE.MathUtils.degToRad(Number(transform.ry) || 0));
        tempGeo.rotateZ(THREE.MathUtils.degToRad(Number(transform.rz) || 0));
        tempGeo.translate(Number(transform.x) || 0, Number(transform.y) || 0, Number(transform.z) || 0);
        bladeMesh = new THREE.Mesh(tempGeo);
      } else {
        const shape = new THREE.Shape();
        const getProfileHeight = (x: number) => {
          let minHeight = system.bladeHeight;
          const digits = keyCode.split('').map(Number);
          digits.forEach((digit, i) => {
            if (isNaN(digit)) return;
            const depthIdx = isD12 ? Math.max(0, Math.min(5, digit - 1)) : Math.max(0, Math.min(9, digit));
            const depthVal = system.depths[depthIdx];
            if (depthVal === undefined) return;
            const xCut = system.shoulderToFirst + i * system.pitch;
            let hCut = 100;
            if (x >= xCut - 10 && x <= xCut + 10) {
              if (isD12) {
                const mL = 1 / Math.tan(THREE.MathUtils.degToRad(15));
                const mR = 1 / Math.tan(THREE.MathUtils.degToRad(35));
                if (x < xCut) hCut = depthVal + (xCut - x) * mL;
                else hCut = depthVal + (x - xCut) * mR;
              } else {
                hCut = depthVal + Math.abs(x - xCut);
              }
            }
            minHeight = Math.min(minHeight, hCut);
          });
          const lastPinPos = system.shoulderToFirst + (system.pins - 1) * system.pitch;
          const tipStart = lastPinPos + 1;
          if (x > tipStart) {
            const chamferH = system.bladeHeight - (x - tipStart);
            minHeight = Math.min(minHeight, chamferH);
          }
          return Math.max(0, minHeight);
        };

        shape.moveTo(0, 0);
        shape.lineTo(system.bladeLength, 0);
        shape.lineTo(system.bladeLength, getProfileHeight(system.bladeLength));
        for (let x = system.bladeLength; x >= 0; x -= 0.2) {
          shape.lineTo(x, getProfileHeight(x));
        }
        shape.lineTo(0, system.bladeHeight);
        shape.closePath();
        bladeMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: system.bladeThickness, bevelEnabled: false }));
      }

      bladeMesh.updateMatrix();
      bladeMesh.updateMatrixWorld(true);

      // Side Grooves
      if (!useUploaded) {
        try {
          let bladeCSG = CSG.fromMesh(bladeMesh);
          const keyway = keywayOverride || system.keywayType;

          if (keyway === 'complex') {
            const g1 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 0.8, 1.2));
            g1.position.set(system.bladeLength / 2, 3.5, system.bladeThickness);
            g1.updateMatrix();
            g1.updateMatrixWorld(true);
            const g2 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 0.8, 1.2));
            g2.position.set(system.bladeLength / 2, 6.0, system.bladeThickness);
            g2.updateMatrix();
            g2.updateMatrixWorld(true);
            const g3 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.0, 1.0));
            g3.position.set(system.bladeLength / 2, 4.8, 0);
            g3.updateMatrix();
            g3.updateMatrixWorld(true);
            bladeCSG = bladeCSG.subtract(CSG.fromMesh(g1)).subtract(CSG.fromMesh(g2)).subtract(CSG.fromMesh(g3));
          } else if (keyway === 'yale') {
            const g1 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.5, 0.8));
            g1.position.set(system.bladeLength / 2, 2.5, system.bladeThickness);
            g1.updateMatrix();
            g1.updateMatrixWorld(true);
            const g2 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.5, 0.8));
            g2.position.set(system.bladeLength / 2, 5.5, 0);
            g2.updateMatrix();
            g2.updateMatrixWorld(true);
            bladeCSG = bladeCSG.subtract(CSG.fromMesh(g1)).subtract(CSG.fromMesh(g2));
          } else if (keyway === 'paracentric') {
            const grooveCount = system.paracentricGrooves || 3;
            const grooveDepth = system.paracentricDepth || 1.5;
            const grooveWidth = 1.2;
            
            for (let i = 0; i < grooveCount; i++) {
              const yPos = 2.5 + (i * (system.bladeHeight - 4) / (grooveCount - 1 || 1));
              const side = i % 2 === 0 ? 1 : -1;
              const zPos = side === 1 ? system.bladeThickness : 0;
              
              const g = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, grooveWidth, grooveDepth));
              g.position.set(system.bladeLength / 2, yPos, zPos);
              g.updateMatrix();
              g.updateMatrixWorld(true);
              bladeCSG = bladeCSG.subtract(CSG.fromMesh(g));
            }
          } else if (keyway === 'standard') {
            const g1 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.2, 0.8));
            g1.position.set(system.bladeLength / 2, 4.5, system.bladeThickness);
            g1.updateMatrix();
            g1.updateMatrixWorld(true);
            const g2 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.0, 0.6));
            g2.position.set(system.bladeLength / 2, 2.5, 0);
            g2.updateMatrix();
            g2.updateMatrixWorld(true);
            bladeCSG = bladeCSG.subtract(CSG.fromMesh(g1)).subtract(CSG.fromMesh(g2));
          }
          
          if (keyway !== 'none') {
            const newMesh = CSG.toMesh(bladeCSG, bladeMesh.matrix);
            bladeMesh = newMesh;
            bladeMesh.updateMatrix();
            bladeMesh.updateMatrixWorld(true);
          }
        } catch (e) { console.warn("Grooves failed", e); }
      }

      // Bitting cuts for uploaded
      if (useUploaded && customGeometry) {
        try {
          let bladeCSG = CSG.fromMesh(bladeMesh);
          const digits = keyCode.split('').map(Number);
          digits.forEach((digit, i) => {
            if (isNaN(digit)) return;
            const depthIdx = isD12 ? Math.max(0, Math.min(5, digit - 1)) : Math.max(0, Math.min(9, digit));
            const depthVal = system.depths[depthIdx];
            if (depthVal === undefined) return;
            const x = system.shoulderToFirst + i * system.pitch;
            const cutterShape = new THREE.Shape();
            const h = 20;
            if (isD12) {
              cutterShape.moveTo(0, 0);
              cutterShape.lineTo(-h * Math.tan(THREE.MathUtils.degToRad(15)), h);
              cutterShape.lineTo(h * Math.tan(THREE.MathUtils.degToRad(35)), h);
            } else {
              const xSide = h * Math.tan(THREE.MathUtils.degToRad(45));
              cutterShape.moveTo(0, 0);
              cutterShape.lineTo(-xSide, h);
              cutterShape.lineTo(xSide, h);
            }
            cutterShape.closePath();
            const cutterGeo = new THREE.ExtrudeGeometry(cutterShape, { depth: 20, bevelEnabled: false });
            cutterGeo.translate(0, 0, -10);
            const cutter = new THREE.Mesh(cutterGeo);
            cutter.position.set(x, depthVal, 0);
            cutter.updateMatrix();
            cutter.updateMatrixWorld(true);
            bladeCSG = bladeCSG.subtract(CSG.fromMesh(cutter));
          });
          const newMesh = CSG.toMesh(bladeCSG, new THREE.Matrix4());
          if (newMesh.geometry.attributes.position && newMesh.geometry.attributes.position.count > 0) {
            bladeMesh = newMesh;
            bladeMesh.updateMatrix();
            bladeMesh.updateMatrixWorld(true);
          }
        } catch (e) { console.warn("Bitting failed", e); }
      }

      // Head
      let headGeometry: THREE.BufferGeometry | null = null;
      if (!useUploaded) {
        const headShape = new THREE.Shape();
        headShape.moveTo(0, -12.5);
        headShape.lineTo(-15, -12.5);
        headShape.lineTo(-15, 12.5);
        headShape.lineTo(0, 12.5);
        headShape.absarc(0, 0, 12.5, Math.PI / 2, -Math.PI / 2, true);
        headGeometry = new THREE.ExtrudeGeometry(headShape, { 
          depth: system.bladeThickness, 
          bevelEnabled: true, 
          bevelThickness: 0.5, 
          bevelSize: 0.5 
        });
      }

      // Final checks & normals
      bladeMesh.geometry.computeVertexNormals();
      return { 
        blade: bladeMesh.geometry,
        head: !useUploaded ? headGeometry : null
      };
    } catch (e) {
      console.error("KeyModel error", e);
      return { 
        blade: new THREE.BoxGeometry(system.bladeLength, system.bladeHeight, system.bladeThickness),
        head: null
      };
    }
  }, [series, keyCode, system, customGeometry, useUploaded, transform, keywayOverride]);

  return (
    <group>
      <group position={[0, 0, -system.bladeThickness/2]}>
        <mesh geometry={geometries.blade} castShadow receiveShadow>
          <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
        </mesh>
        {geometries.head && (
          <mesh 
            geometry={geometries.head} 
            position={[-10, system.bladeHeight / 2, 0]} 
            castShadow receiveShadow
          >
            <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
          </mesh>
        )}
      </group>
    </group>
  );
}

export default function App() {
  const [series, setSeries] = useState<Series>('500');
  const [customSystem, setCustomSystem] = useState<SystemData>(SYSTEMS['CUSTOM']);
  const [keywayOverride, setKeywayOverride] = useState<KeywayType | null>(null);
  const [keyCode, setKeyCode] = useState('12345');
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'code' | 'preview'>('preview');
  const [baseModel, setBaseModel] = useState<BaseModel>('parametric');
  const [presetModel, setPresetModel] = useState<string | null>(null);
  const [customGeometry, setCustomGeometry] = useState<THREE.BufferGeometry | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stlUrl, setStlUrl] = useState('');

  const [customTransform, setCustomTransform] = useState({
    x: -28,
    y: -9.5,
    z: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    scale: 1
  });

  const system = series === 'CUSTOM' ? customSystem : SYSTEMS[series];

  const processGeometry = (geometry: THREE.BufferGeometry) => {
    try {
      // 1. Center the geometry
      geometry.computeBoundingBox();
      if (!geometry.boundingBox) {
        console.warn('Geometry has no bounding box');
        return geometry;
      }

      const center = new THREE.Vector3();
      geometry.boundingBox.getCenter(center);
      geometry.translate(-center.x, -center.y, -center.z);
      
      // 2. Align to positive quadrant (blade starts at 0,0,0)
      geometry.computeBoundingBox();
      if (geometry.boundingBox) {
        geometry.translate(-geometry.boundingBox.min.x, -geometry.boundingBox.min.y, -geometry.boundingBox.min.z);
      }
      
      geometry.computeVertexNormals();
      return geometry;
    } catch (err) {
      console.error('Error processing geometry:', err);
      return geometry;
    }
  };

  const handleUrlLoad = async () => {
    if (!stlUrl) return;
    
    let fileId = '';
    if (stlUrl.includes('drive.google.com')) {
      const match = stlUrl.match(/\/d\/(.+?)\//) || stlUrl.match(/id=(.+?)(&|$)/);
      if (match && match[1]) {
        fileId = match[1];
      }
    }

    if (!fileId && !stlUrl.startsWith('http')) {
      setError('Invalid URL. Please provide a direct link or a Google Drive sharing link.');
      return;
    }

    const finalUrl = fileId 
      ? `https://drive.google.com/uc?export=download&id=${fileId}`
      : stlUrl;

    setUploading(true);
    setError(null);
    console.log('Attempting to fetch STL:', finalUrl);

    // Try multiple proxies if needed
    const proxies = [
      (url: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
      (url: string) => `https://corsproxy.io/?${encodeURIComponent(url)}`
    ];

    let success = false;
    for (const proxyFn of proxies) {
      if (success) break;
      
      const proxiedUrl = proxyFn(finalUrl);
      console.log('Trying proxy:', proxiedUrl);

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout

        const response = await fetch(proxiedUrl, { signal: controller.signal });
        clearTimeout(timeoutId);

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength < 100) throw new Error('File too small or invalid response');

        const loader = new STLLoader();
        let geometry = loader.parse(buffer);
        
        console.log('STL parsed successfully from proxy');
        geometry = processGeometry(geometry);

        setCustomGeometry(geometry);
        setBaseModel('custom');
        setPresetModel(null);
        setUploading(false);
        success = true;
      } catch (err) {
        console.warn('Proxy failed, trying next...', err);
      }
    }

    if (!success) {
      setError('Could not load the file. Please ensure the link is public and try again, or download the file and upload it manually.');
      setUploading(false);
    }
  };

  useEffect(() => {
    console.log('App mounted - checking for reset issues');
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    console.log('File detected:', file.name, file.size);

    if (!file.name.toLowerCase().endsWith('.stl')) {
      setError('Please upload a valid .stl file (not a .zip)');
      return;
    }

    setUploading(true);
    setError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        console.log('File read complete, parsing STL...');
        const contents = event.target?.result;
        if (contents) {
          const loader = new STLLoader();
          let geometry = loader.parse(contents as ArrayBuffer);
          console.log('STL parsed successfully');
          geometry = processGeometry(geometry);
          setCustomGeometry(geometry);
          setBaseModel('custom');
          setPresetModel(null);
        }
      } catch (err) {
        setError('Failed to parse STL file. It might be too large or corrupted.');
        console.error('STL Parse Error:', err);
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      setError('Error reading file from disk');
      setUploading(false);
    };
    reader.readAsArrayBuffer(file);
    
    // Reset the input value so the same file can be uploaded again if needed
    e.target.value = '';
  };

  const handleResetCustom = () => {
    setCustomGeometry(null);
    setBaseModel('parametric');
    setPresetModel(null);
    setError(null);
  };

  const isValidCode = useMemo(() => {
    if (keyCode.length !== system.pins) return false;
    const digits = keyCode.split('').map(Number);
    if (series === '1200') {
      return digits.every(d => d >= 1 && d <= 6);
    }
    return digits.every(d => d >= 0 && d <= 9);
  }, [keyCode, series, system.pins]);

  const loadExample = () => {
    if (series === '1200') setKeyCode('123456');
    else if (series === '500') setKeyCode('24071');
    else if (series.startsWith('YALE')) {
      if (series === 'YALE600') setKeyCode('235621');
      else setKeyCode('23562');
    }
    else if (series === 'CUSTOM') {
      const code = Array.from({ length: customSystem.pins }, () => Math.floor(Math.random() * customSystem.depths.length)).join('');
      setKeyCode(code);
    }
    else setKeyCode('240715');
  };

  const randomizeCode = () => {
    const maxDigit = system.depths.length - (series === '1200' ? 0 : 1);
    const minDigit = series === '1200' ? 1 : 0;
    const code = Array.from({ length: system.pins }, () => 
      Math.floor(Math.random() * (maxDigit - minDigit + 1)) + minDigit
    ).join('');
    setKeyCode(code);
  };

  const generateOpenSCAD = () => {
    const isD12 = series === '1200';
    return `// Ruko Key Generator - ${system.name}
// Code: ${keyCode}
// Generated on: ${new Date().toLocaleString()}

/* [Parameters] */
series = "${series}";
key_code = "${keyCode}";
pins = ${system.pins};

/* [System Data] */
depths = ${JSON.stringify(system.depths)};
shoulder_to_1st = ${system.shoulderToFirst};
pitch = ${system.pitch};
blade_height = ${system.bladeHeight};
blade_thickness = ${system.bladeThickness};
blade_length = ${system.bladeLength};

$fn = 50;

module key_head() {
    difference() {
        hull() {
            translate([0, 0, 0]) cylinder(h=blade_thickness, d=25);
            translate([-15, -10, 0]) cube([15, 20, blade_thickness]);
        }
        translate([-5, 0, -1]) cylinder(h=blade_thickness+2, d=5);
        translate([-12, 4, blade_thickness-0.5]) linear_extrude(1) text("${series}", size=3, font="Arial:style=Bold");
        translate([-12, -4, blade_thickness-0.5]) linear_extrude(1) text("${keyCode}", size=3, font="Arial:style=Bold");
    }
}

module key_blade() {
    difference() {
        cube([blade_length, blade_height, blade_thickness]);
        
        // Side A Grooves (Z+)
        if (series == "1200") {
            translate([-1, 3.5, blade_thickness - 0.7]) cube([blade_length+2, 0.8, 1.2]);
            translate([-1, 6.0, blade_thickness - 0.7]) cube([blade_length+2, 0.8, 1.2]);
        } else {
            translate([-1, 4.5, blade_thickness - 0.4]) cube([blade_length+2, 1.2, 0.8]);
        }
        
        // Side B Grooves (Z-)
        if (series == "1200") {
            translate([-1, 4.8, -0.5]) cube([blade_length+2, 1.0, 1.0]);
        } else {
            translate([-1, 2.5, -0.2]) cube([blade_length+2, 1.0, 0.6]);
        }
        
        last_pin_pos = shoulder_to_1st + (pins-1) * pitch;
        tip_start = last_pin_pos + 1;
        translate([tip_start, blade_height, -1]) rotate([0, 0, -45]) cube([10, 10, blade_thickness+2]);
    }
}

module bitting_cut(depth_val) {
    if (series == "1200") {
        render() union() {
            rotate([0, 0, 15]) translate([-5, 0, -1]) cube([5, 10, blade_thickness+2]);
            rotate([0, 0, -35]) translate([0, 0, -1]) cube([5, 10, blade_thickness+2]);
            translate([-0.5, 0, -1]) cube([1, 10, blade_thickness+2]);
        }
    } else {
        rotate([0, 0, 45]) translate([-5, 0, -1]) cube([5, 10, blade_thickness+2]);
        rotate([0, 0, -45]) translate([0, 0, -1]) cube([5, 10, blade_thickness+2]);
    }
}

union() {
    translate([-10, blade_height/2, 0]) key_head();
    difference() {
        key_blade();
        for (i = [0 : pins - 1]) {
            code_digit = floor(ord(key_code[i]) - ord("0"));
            depth_idx = ${isD12 ? 'code_digit - 1' : 'code_digit'};
            translate([shoulder_to_1st + i * pitch, depths[depth_idx], 0]) bitting_cut(depths[depth_idx]);
        }
    }
}
`;
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(generateOpenSCAD());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadSTL = () => {
    const exporter = new STLExporter();
    const isD12 = series === '1200';
    
    let bladeMesh: any;

    if (baseModel === 'custom' && customGeometry) {
      const tempGeo = customGeometry.clone();
      tempGeo.scale(customTransform.scale, customTransform.scale, customTransform.scale);
      tempGeo.rotateX(THREE.MathUtils.degToRad(customTransform.rx));
      tempGeo.rotateY(THREE.MathUtils.degToRad(customTransform.ry));
      tempGeo.rotateZ(THREE.MathUtils.degToRad(customTransform.rz));
      tempGeo.translate(customTransform.x, customTransform.y, customTransform.z);
      bladeMesh = new THREE.Mesh(tempGeo);
    } else {
      // 1. Create the Blade Profile Shape
      const shape = new THREE.Shape();
      const getProfileHeight = (x: number) => {
        let minHeight = system.bladeHeight;
        const digits = keyCode.split('').map(Number);
        digits.forEach((digit, i) => {
          if (isNaN(digit)) return;
          const depthIdx = isD12 ? Math.max(0, Math.min(5, digit - 1)) : Math.max(0, Math.min(9, digit));
          const depthVal = system.depths[depthIdx];
          const xCut = system.shoulderToFirst + i * system.pitch;
          let hCut = 100;
          if (x >= xCut - 10 && x <= xCut + 10) {
            if (isD12) {
              const mL = 1 / Math.tan(THREE.MathUtils.degToRad(15));
              const mR = 1 / Math.tan(THREE.MathUtils.degToRad(35));
              if (x < xCut) hCut = depthVal + (xCut - x) * mL;
              else hCut = depthVal + (x - xCut) * mR;
            } else {
              hCut = depthVal + Math.abs(x - xCut);
            }
          }
          minHeight = Math.min(minHeight, hCut);
        });
        const lastPinPos = system.shoulderToFirst + (system.pins - 1) * system.pitch;
        const tipStart = lastPinPos + 1;
        if (x > tipStart) {
          const chamferH = system.bladeHeight - (x - tipStart);
          minHeight = Math.min(minHeight, chamferH);
        }
        return Math.max(0, minHeight);
      };

      shape.moveTo(0, 0);
      shape.lineTo(system.bladeLength, 0);
      shape.lineTo(system.bladeLength, getProfileHeight(system.bladeLength));
      for (let x = system.bladeLength; x >= 0; x -= 0.2) {
        shape.lineTo(x, getProfileHeight(x));
      }
      shape.lineTo(0, system.bladeHeight);
      shape.closePath();

      const extrudeSettings = { depth: system.bladeThickness, bevelEnabled: false };
      bladeMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, extrudeSettings));
    }

    bladeMesh.updateMatrix();

    // 2. Add Side Grooves (Only for parametric)
    if (baseModel === 'parametric') {
      let bladeCSG = CSG.fromMesh(bladeMesh);
      const keyway = keywayOverride || system.keywayType;

      if (keyway === 'complex') {
        const grooveA1 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 0.8, 1.2));
        grooveA1.position.set(system.bladeLength / 2, 3.5, system.bladeThickness);
        grooveA1.updateMatrix();
        const grooveA2 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 0.8, 1.2));
        grooveA2.position.set(system.bladeLength / 2, 6.0, system.bladeThickness);
        grooveA2.updateMatrix();
        const grooveB1 = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.0, 1.0));
        grooveB1.position.set(system.bladeLength / 2, 4.8, 0);
        grooveB1.updateMatrix();
        bladeCSG = bladeCSG.subtract(CSG.fromMesh(grooveA1)).subtract(CSG.fromMesh(grooveA2)).subtract(CSG.fromMesh(grooveB1));
      } else if (keyway === 'paracentric') {
        const grooveCount = system.paracentricGrooves || 3;
        const grooveDepth = system.paracentricDepth || 1.5;
        for (let i = 0; i < grooveCount; i++) {
          const yPos = 2.5 + (i * (system.bladeHeight - 4) / (grooveCount - 1 || 1));
          const side = i % 2 === 0 ? 1 : -1;
          const zPos = side === 1 ? system.bladeThickness : 0;
          const g = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.2, grooveDepth));
          g.position.set(system.bladeLength / 2, yPos, zPos);
          g.updateMatrix();
          bladeCSG = bladeCSG.subtract(CSG.fromMesh(g));
        }
      } else if (keyway === 'yale') {
        const grooveA = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.5, 0.8));
        grooveA.position.set(system.bladeLength / 2, 2.5, system.bladeThickness);
        grooveA.updateMatrix();
        const grooveB = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.5, 0.8));
        grooveB.position.set(system.bladeLength / 2, 5.5, 0);
        grooveB.updateMatrix();
        bladeCSG = bladeCSG.subtract(CSG.fromMesh(grooveA)).subtract(CSG.fromMesh(grooveB));
      } else if (keyway === 'standard') {
        const grooveA = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.2, 0.8));
        grooveA.position.set(system.bladeLength / 2, 4.5, system.bladeThickness);
        grooveA.updateMatrix();
        const grooveB = new THREE.Mesh(new THREE.BoxGeometry(system.bladeLength + 2, 1.0, 0.6));
        grooveB.position.set(system.bladeLength / 2, 2.5, 0);
        grooveB.updateMatrix();
        bladeCSG = bladeCSG.subtract(CSG.fromMesh(grooveA)).subtract(CSG.fromMesh(grooveB));
      }
      
      if (keyway !== 'none') {
        bladeMesh = CSG.toMesh(bladeCSG, bladeMesh.matrix);
      }
    }

    // 3. Apply Cuts to Custom Mesh
    if (baseModel === 'custom' && customGeometry) {
      let bladeCSG = CSG.fromMesh(bladeMesh);
      const digits = keyCode.split('').map(Number);
      digits.forEach((digit, i) => {
        if (isNaN(digit)) return;
        const depthIdx = isD12 ? Math.max(0, Math.min(5, digit - 1)) : Math.max(0, Math.min(9, digit));
        const depthVal = system.depths[depthIdx];
        const x = system.shoulderToFirst + i * system.pitch;
        const y = depthVal;

        const cutterShape = new THREE.Shape();
        const h = 20;
        if (isD12) {
          const xL = -h * Math.tan(THREE.MathUtils.degToRad(15));
          const xR = h * Math.tan(THREE.MathUtils.degToRad(35));
          cutterShape.moveTo(0, 0);
          cutterShape.lineTo(xL, h);
          cutterShape.lineTo(xR, h);
          cutterShape.closePath();
        } else {
          const xSide = h * Math.tan(THREE.MathUtils.degToRad(45));
          cutterShape.moveTo(0, 0);
          cutterShape.lineTo(-xSide, h);
          cutterShape.lineTo(xSide, h);
          cutterShape.closePath();
        }
        const cutterGeo = new THREE.ExtrudeGeometry(cutterShape, { depth: 20, bevelEnabled: false });
        cutterGeo.translate(0, 0, -10);
        const cutterMesh = new THREE.Mesh(cutterGeo);
        cutterMesh.position.set(x, y, 0);
        cutterMesh.updateMatrix();
        bladeCSG = bladeCSG.subtract(CSG.fromMesh(cutterMesh));
      });
      bladeMesh = CSG.toMesh(bladeCSG, new THREE.Matrix4());
      bladeMesh.geometry.computeVertexNormals();
    }

    // 4. Create Head (Only for parametric)
    if (baseModel === 'parametric') {
      const headShape = new THREE.Shape();
      headShape.moveTo(0, -12.5);
      headShape.lineTo(-15, -12.5);
      headShape.lineTo(-15, 12.5);
      headShape.lineTo(0, 12.5);
      headShape.absarc(0, 0, 12.5, Math.PI / 2, -Math.PI / 2, true);
      const headMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(headShape, { depth: system.bladeThickness, bevelEnabled: false }));
      headMesh.position.set(-10, system.bladeHeight / 2, 0);
      headMesh.updateMatrix();
      const finalCSG = CSG.fromMesh(bladeMesh).union(CSG.fromMesh(headMesh));
      bladeMesh = CSG.toMesh(finalCSG, new THREE.Matrix4());
    }
    
    const result = exporter.parse(bladeMesh);
    const blob = new Blob([result], { type: 'application/octet-stream' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `ruko_${series}_${keyCode}_custom.stl`;
    link.click();
  };

  return (
    <div className="min-h-screen bg-[#151619] text-white font-sans selection:bg-blue-500/30">
      <header className="bg-[#1c1d21] border-b border-white/5 sticky top-0 z-10 shadow-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="bg-blue-600 p-2 rounded-lg shadow-lg shadow-blue-600/20">
              <Key size={24} className="text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-none mb-1">Ruko CAD Generator</h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-white/40 font-mono">Precision Engineering Tool</p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="hidden md:flex flex-col items-end">
              <span className="text-[10px] uppercase tracking-widest text-white/30 font-mono">System Status</span>
              <span className="text-xs font-mono text-green-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" /> Ready
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Sidebar Controls */}
          <div className="lg:col-span-4 space-y-6">
            <section className="bg-[#1c1d21] p-6 rounded-2xl border border-white/5 shadow-2xl">
              <div className="flex items-center gap-2 mb-8">
                <Settings2 size={18} className="text-blue-500" />
                <h2 className="font-semibold text-sm uppercase tracking-widest text-white/70">Configuration</h2>
              </div>

              <div className="space-y-8">
                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-white/40 font-mono mb-3">Base Blank Source</label>
                  <div className="grid grid-cols-3 gap-2 mb-4">
                    <button
                      onClick={() => { setBaseModel('parametric'); setPresetModel(null); }}
                      className={`py-2 px-2 rounded-xl text-[9px] font-bold transition-all border ${
                        baseModel === 'parametric'
                          ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/20' 
                          : 'bg-white/5 border-white/5 text-white/60 hover:bg-white/10'
                      }`}
                    >
                      Parametric
                    </button>
                    <button
                      onClick={() => { setBaseModel('custom'); setPresetModel(null); }}
                      disabled={!customGeometry}
                      className={`py-2 px-2 rounded-xl text-[9px] font-bold transition-all border ${
                        baseModel === 'custom'
                          ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/20' 
                          : customGeometry ? 'bg-white/5 border-white/5 text-white/60 hover:bg-white/10' : 'opacity-20 cursor-not-allowed'
                      }`}
                    >
                      Uploaded
                    </button>
                  </div>
                  
                    <div className="space-y-3">
                      <div className="relative flex gap-2">
                        <input
                          type="file"
                          accept=".stl"
                          onChange={handleFileUpload}
                          className="hidden"
                          id="stl-upload"
                        />
                        <label
                          htmlFor="stl-upload"
                          className="flex items-center justify-center gap-2 flex-1 py-3 bg-white/5 border border-dashed border-white/10 rounded-xl text-[10px] font-bold uppercase tracking-widest text-white/40 hover:bg-white/10 hover:text-white cursor-pointer transition-all"
                        >
                          {uploading ? (
                            <span className="flex items-center gap-2">
                              <div className="w-3 h-3 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                              Processing...
                            </span>
                          ) : customGeometry ? 'Change STL' : 'Upload STL'}
                        </label>
                        {customGeometry && (
                          <button
                            onClick={handleResetCustom}
                            className="px-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 hover:bg-red-500/20 transition-all"
                            title="Clear Uploaded STL"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={stlUrl}
                          onChange={(e) => setStlUrl(e.target.value)}
                          placeholder="Or paste Google Drive link..."
                          className="flex-grow bg-black/40 px-3 py-2 rounded-lg border border-white/10 focus:border-blue-500/50 outline-none transition-all font-mono text-[10px] text-blue-400 placeholder:text-white/10"
                        />
                        <button
                          onClick={handleUrlLoad}
                          disabled={!stlUrl || uploading}
                          className="px-3 bg-blue-600/20 border border-blue-500/30 rounded-lg text-blue-400 text-[10px] font-bold uppercase hover:bg-blue-600/30 disabled:opacity-20 disabled:cursor-not-allowed transition-all"
                        >
                          Load
                        </button>
                      </div>
                    </div>
                    {error && (
                      <div className="p-2 bg-red-500/10 border border-red-500/20 rounded-lg text-[10px] text-red-400 font-medium">
                        {error}
                      </div>
                    )}
                  </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-white/40 font-mono mb-3">Key System Series</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['500', '600', '1200', 'YALE', 'YALE500', 'YALE600', 'CUSTOM'] as Series[]).map((s) => (
                      <button
                        key={s}
                        onClick={() => { setSeries(s); setKeyCode(''); setKeywayOverride(null); }}
                        className={`py-2.5 px-2 rounded-xl text-[10px] font-bold transition-all border ${
                          series === s 
                            ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/20' 
                            : 'bg-white/5 border-white/5 text-white/60 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-widest text-white/40 font-mono mb-3">Keyway Profile Override</label>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      onClick={() => setKeywayOverride(null)}
                      className={`py-1.5 px-1 rounded-lg text-[8px] font-bold transition-all border ${
                        keywayOverride === null 
                          ? 'bg-blue-600 border-blue-500 text-white' 
                          : 'bg-white/5 border-white/5 text-white/40 hover:bg-white/10'
                      }`}
                    >
                      DEFAULT
                    </button>
                    {(['standard', 'paracentric', 'complex', 'yale', 'none'] as KeywayType[]).map((k) => (
                      <button
                        key={k}
                        onClick={() => setKeywayOverride(k)}
                        className={`py-1.5 px-1 rounded-lg text-[8px] font-bold transition-all border ${
                          keywayOverride === k 
                            ? 'bg-blue-600 border-blue-500 text-white' 
                            : 'bg-white/5 border-white/5 text-white/40 hover:bg-white/10'
                        }`}
                      >
                        {k.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                {series === 'CUSTOM' && (
                  <div className="bg-blue-600/5 border border-blue-500/20 p-4 rounded-xl space-y-4">
                    <h3 className="text-[10px] uppercase tracking-widest text-blue-400 font-bold mb-2">Custom System Parameters</h3>
                    
                    <div>
                      <label className="block text-[9px] uppercase text-white/40 mb-2">Keyway Profile</label>
                      <div className="grid grid-cols-3 gap-1">
                        {(['standard', 'paracentric', 'complex', 'yale', 'none'] as KeywayType[]).map((k) => (
                          <button
                            key={k}
                            onClick={() => setCustomSystem({...customSystem, keywayType: k})}
                            className={`py-1.5 px-1 rounded-lg text-[8px] font-bold transition-all border ${
                              customSystem.keywayType === k 
                                ? 'bg-blue-600 border-blue-500 text-white' 
                                : 'bg-white/5 border-white/5 text-white/40 hover:bg-white/10'
                            }`}
                          >
                            {k.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>

                    {customSystem.keywayType === 'paracentric' && (
                      <div className="bg-blue-600/10 border border-blue-500/20 p-3 rounded-lg space-y-3">
                        <div className="flex items-center gap-2 text-[9px] uppercase text-blue-400 font-bold">
                          <Settings2 size={12} /> Paracentric Config
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[8px] uppercase text-white/40 mb-1">Groove Count</label>
                            <input 
                              type="number" min="1" max="6" 
                              value={customSystem.paracentricGrooves || 3}
                              onChange={(e) => setCustomSystem({...customSystem, paracentricGrooves: parseInt(e.target.value) || 1})}
                              className="w-full bg-black/40 border border-blue-500/20 rounded px-2 py-1 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[8px] uppercase text-white/40 mb-1">Depth (mm)</label>
                            <input 
                              type="number" step="0.1" min="0.5" max="2.5"
                              value={customSystem.paracentricDepth || 1.5}
                              onChange={(e) => setCustomSystem({...customSystem, paracentricDepth: parseFloat(e.target.value) || 0.5})}
                              className="w-full bg-black/40 border border-blue-500/20 rounded px-2 py-1 text-xs text-white"
                            />
                          </div>
                        </div>
                        <div className="flex items-start gap-2 p-2 bg-blue-500/5 rounded border border-blue-500/10">
                          <Info size={12} className="text-blue-400 mt-0.5 shrink-0" />
                          <p className="text-[8px] text-blue-300/70 leading-relaxed italic">
                            Paracentric grooves are designed to overlap the center line, creating a zigzag profile that blocks direct access to the pins.
                          </p>
                        </div>

                        {/* Visual Cross-section Preview */}
                        <div className="p-3 bg-black/60 rounded-lg border border-white/5 flex flex-col items-center">
                          <label className="text-[8px] uppercase text-white/20 mb-2 self-start">Cross-section Preview</label>
                          <svg width="60" height="80" viewBox="0 0 60 80" className="drop-shadow-2xl">
                            {/* Key Blade Base */}
                            <rect x="20" y="10" width="20" height="60" fill="#1e293b" rx="2" />
                            {/* Center Line */}
                            <line x1="30" y1="10" x2="30" y2="70" stroke="rgba(59, 130, 246, 0.3)" strokeDasharray="2 2" />
                            
                            {/* Dynamic Grooves */}
                            {Array.from({ length: customSystem.paracentricGrooves || 3 }).map((_, i) => {
                              const y = 20 + (i * 40 / ((customSystem.paracentricGrooves || 3) - 1 || 1));
                              const side = i % 2 === 0 ? 1 : -1;
                              const depth = (customSystem.paracentricDepth || 1.5) * 8; // Scale for visual
                              return (
                                <rect 
                                  key={i}
                                  x={side === 1 ? 40 - depth : 20} 
                                  y={y} 
                                  width={depth} 
                                  height="4" 
                                  fill="#3b82f6"
                                  className="animate-pulse"
                                  style={{ animationDelay: `${i * 0.2}s` }}
                                />
                              );
                            })}
                          </svg>
                          <span className="text-[7px] text-white/30 mt-2 uppercase tracking-tighter">Zigzag Profile Indicator</span>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[9px] uppercase text-white/40 mb-1">Pins</label>
                        <input 
                          type="number" min="1" max="10" 
                          value={customSystem.pins || ''}
                          onChange={(e) => setCustomSystem({...customSystem, pins: parseInt(e.target.value) || 0})}
                          className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] uppercase text-white/40 mb-1">Pitch (mm)</label>
                        <input 
                          type="number" step="0.1"
                          value={customSystem.pitch || ''}
                          onChange={(e) => setCustomSystem({...customSystem, pitch: parseFloat(e.target.value) || 0})}
                          className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] uppercase text-white/40 mb-1">Shoulder (mm)</label>
                        <input 
                          type="number" step="0.1"
                          value={customSystem.shoulderToFirst || ''}
                          onChange={(e) => setCustomSystem({...customSystem, shoulderToFirst: parseFloat(e.target.value) || 0})}
                          className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] uppercase text-white/40 mb-1">Length (mm)</label>
                        <input 
                          type="number" step="1"
                          value={customSystem.bladeLength || ''}
                          onChange={(e) => setCustomSystem({...customSystem, bladeLength: parseFloat(e.target.value) || 0})}
                          className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[9px] uppercase text-white/40 mb-1">Depths (mm, comma separated)</label>
                      <input 
                        type="text"
                        value={customSystem.depths.join(', ')}
                        onChange={(e) => {
                          const val = e.target.value.split(',').map(v => parseFloat(v.trim())).filter(v => !isNaN(v));
                          setCustomSystem({...customSystem, depths: val});
                        }}
                        className="w-full bg-black/40 border border-white/10 rounded px-2 py-1 text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex justify-between items-end mb-3">
                    <label className="block text-[10px] uppercase tracking-widest text-white/40 font-mono">Key Code (Bitting)</label>
                    <span className="text-[10px] font-mono text-white/20">{keyCode.length} / {system.pins}</span>
                  </div>
                  <div className="relative group">
                    <input
                      type="text"
                      value={keyCode}
                      onChange={(e) => setKeyCode(e.target.value.replace(/\D/g, '').slice(0, system.pins))}
                      placeholder={`e.g. ${series === '1200' ? '123456' : '240715'}`}
                      className="w-full bg-black/40 px-5 py-4 rounded-xl border border-white/10 focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-mono text-xl tracking-[0.3em] text-blue-400 placeholder:text-white/5"
                    />
                    <button
                      onClick={() => setKeyCode('')}
                      className="absolute right-4 top-1/2 -translate-y-1/2 p-2 text-white/20 hover:text-white transition-colors"
                      title="Clear"
                    >
                      <RotateCcw size={16} />
                    </button>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <button
                      onClick={loadExample}
                      className="flex-grow py-2 bg-white/5 text-white/60 rounded-lg hover:bg-white/10 hover:text-white transition-all text-[10px] font-bold uppercase tracking-widest border border-white/5"
                    >
                      Load Example
                    </button>
                    <button
                      onClick={randomizeCode}
                      className="flex-grow py-2 bg-blue-600/20 text-blue-400 rounded-lg hover:bg-blue-600/30 transition-all text-[10px] font-bold uppercase tracking-widest border border-blue-500/20"
                    >
                      Randomize
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {baseModel === 'custom' && (
              <section className="bg-black/40 p-6 rounded-2xl border border-white/5">
                <h3 className="text-[10px] uppercase tracking-widest text-white/40 font-mono mb-6 flex items-center gap-2">
                  <Settings2 size={14} /> Custom Model Alignment
                </h3>
                <div className="space-y-6">
                  <div>
                    <div className="flex justify-between mb-2">
                      <label className="text-[9px] uppercase text-white/40 font-mono">Shoulder Offset (X)</label>
                      <span className="text-[9px] text-blue-400 font-mono">{customTransform.x}mm</span>
                    </div>
                    <input 
                      type="range" min="-50" max="50" step="0.5"
                      value={customTransform.x}
                      onChange={(e) => setCustomTransform(prev => ({ ...prev, x: parseFloat(e.target.value) }))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-2">
                      <label className="text-[9px] uppercase text-white/40 font-mono">Vertical Offset (Y)</label>
                      <span className="text-[9px] text-blue-400 font-mono">{customTransform.y}mm</span>
                    </div>
                    <input 
                      type="range" min="-20" max="20" step="0.5"
                      value={customTransform.y}
                      onChange={(e) => setCustomTransform(prev => ({ ...prev, y: parseFloat(e.target.value) }))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[9px] uppercase text-white/40 font-mono mb-2">Rotate Z</label>
                      <input 
                        type="text"
                        inputMode="decimal"
                        value={customTransform.rz}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '' || val === '-') {
                            setCustomTransform(prev => ({ ...prev, rz: val as any }));
                          } else {
                            const num = parseFloat(val);
                            if (!isNaN(num)) setCustomTransform(prev => ({ ...prev, rz: num }));
                          }
                        }}
                        className="w-full bg-black/40 border border-white/10 rounded p-2 text-[10px] text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] uppercase text-white/40 font-mono mb-2">Scale</label>
                      <input 
                        type="text"
                        inputMode="decimal"
                        value={customTransform.scale}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '' || val === '.') {
                            setCustomTransform(prev => ({ ...prev, scale: val as any }));
                          } else {
                            const num = parseFloat(val);
                            if (!isNaN(num)) setCustomTransform(prev => ({ ...prev, scale: num }));
                          }
                        }}
                        className="w-full bg-black/40 border border-white/10 rounded p-2 text-[10px] text-white"
                      />
                    </div>
                  </div>
                  <button 
                    onClick={() => setCustomTransform({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1 })}
                    className="w-full py-2 bg-white/5 text-white/40 rounded text-[9px] uppercase tracking-widest hover:bg-white/10 transition-all"
                  >
                    Reset Alignment
                  </button>
                  <p className="text-[9px] text-white/20 font-mono leading-relaxed italic">
                    Tip: Adjust "Shoulder Offset" until the cuts align with the blade. If your model includes the head, try a negative value (e.g. -20).
                  </p>
                </div>
              </section>
            )}

            <section className="bg-black/40 p-6 rounded-2xl border border-white/5">
              <h3 className="text-[10px] uppercase tracking-widest text-white/40 font-mono mb-6 flex items-center gap-2">
                <Info size={14} /> Technical Specifications
              </h3>
              <div className="space-y-4 font-mono text-[11px]">
                <div className="flex justify-between items-center py-2 border-b border-white/5">
                  <span className="text-white/40">Shoulder to 1st</span>
                  <span className="text-blue-400">{system.shoulderToFirst} mm</span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-white/5">
                  <span className="text-white/40">Pitch (Spacing)</span>
                  <span className="text-blue-400">{system.pitch} mm</span>
                </div>
                <div className="flex justify-between items-center py-2">
                  <span className="text-white/40">Cuts Geometry</span>
                  <span className="text-blue-400 uppercase">{series === '1200' ? 'Asymmetric' : 'Symmetric'}</span>
                </div>
              </div>
            </section>
          </div>

          {/* Main Viewport */}
          <div className="lg:col-span-8 flex flex-col h-full min-h-[600px]">
            <div className="bg-[#1c1d21] rounded-2xl border border-white/5 shadow-2xl flex flex-col flex-grow overflow-hidden">
              <div className="px-6 py-4 border-b border-white/5 flex items-center justify-between bg-black/20">
                <div className="flex bg-black/40 p-1 rounded-xl border border-white/5">
                  <button
                    onClick={() => setViewMode('preview')}
                    className={`flex items-center gap-2 px-5 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${
                      viewMode === 'preview' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-white/40 hover:text-white'
                    }`}
                  >
                    <Eye size={14} /> Preview
                  </button>
                  <button
                    onClick={() => setViewMode('code')}
                    className={`flex items-center gap-2 px-5 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${
                      viewMode === 'code' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' : 'text-white/40 hover:text-white'
                    }`}
                  >
                    <Code2 size={14} /> OpenSCAD
                  </button>
                </div>
                <div className="flex gap-3">
                  {viewMode === 'code' ? (
                    <button
                      onClick={handleCopy}
                      disabled={!isValidCode}
                      className={`flex items-center gap-2 px-5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all border ${
                        isValidCode 
                          ? 'bg-white/5 border-white/10 text-white hover:bg-white/10' 
                          : 'opacity-20 cursor-not-allowed'
                      }`}
                    >
                      {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  ) : (
                    <button
                      onClick={handleDownloadSTL}
                      disabled={!isValidCode}
                      className={`flex items-center gap-2 px-5 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${
                        isValidCode 
                          ? 'bg-blue-600 text-white hover:bg-blue-500 shadow-lg shadow-blue-600/20' 
                          : 'bg-white/5 text-white/20 cursor-not-allowed'
                      }`}
                    >
                      <Download size={14} /> Export STL
                    </button>
                  )}
                </div>
              </div>

              <div className="relative flex-grow bg-black overflow-hidden">
                <AnimatePresence mode="wait">
                  {viewMode === 'code' ? (
                    isValidCode ? (
                      <motion.div
                        key="code"
                        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
                        className="h-full"
                      >
                        <pre className="p-8 text-xs font-mono text-blue-400/80 leading-relaxed overflow-auto h-full scrollbar-thin scrollbar-thumb-white/10">
                          {generateOpenSCAD()}
                        </pre>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="placeholder-code"
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                        className="absolute inset-0 flex flex-col items-center justify-center text-white/20 p-8 text-center"
                      >
                        <Code2 size={48} className="mb-6 opacity-10" />
                        <p className="max-w-xs text-xs uppercase tracking-[0.2em] font-mono leading-loose">
                          Awaiting valid {system.pins}-digit sequence for compiler initialization
                        </p>
                      </motion.div>
                    )
                  ) : (
                    <motion.div
                      key="preview"
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      className="w-full h-full"
                    >
                      <Canvas shadows={{ type: THREE.PCFShadowMap }} camera={{ position: [40, 30, 40], fov: 40 }}>
                        <OrbitControls makeDefault minDistance={20} maxDistance={100} />
                        <Environment preset="night" />
                        <ambientLight intensity={0.5} />
                        <pointLight position={[20, 20, 20]} intensity={1.5} castShadow />
                        <spotLight position={[-20, 40, 20]} angle={0.3} penumbra={1} intensity={2} castShadow />

                        <group position={[-system.bladeLength / 2, -system.bladeHeight / 2, 0]}>
                          <KeyModel 
                            series={series} 
                            keyCode={keyCode} 
                            system={system} 
                            customGeometry={customGeometry}
                            useUploaded={baseModel === 'custom'}
                            transform={customTransform}
                            keywayOverride={keywayOverride || undefined}
                          />
                        </group>
                        
                        <ContactShadows position={[0, -12, 0]} opacity={0.6} scale={80} blur={2.5} far={20} color="#000000" />
                        <gridHelper args={[200, 40, '#222222', '#111111']} position={[0, -12.1, 0]} />
                      </Canvas>
                      
                      {/* Viewport Overlay */}
                      <div className="absolute bottom-6 left-6 pointer-events-none">
                        <div className="bg-black/60 backdrop-blur-md border border-white/5 p-4 rounded-xl">
                          <div className="flex items-center gap-3 mb-2">
                            <span className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                            <span className="text-[10px] font-mono uppercase tracking-widest text-white/60">Active Viewport</span>
                          </div>
                          <div className="text-[11px] font-mono text-white/30">
                            {series} SERIES // {keyCode || 'BLANK'}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl mx-auto px-6 py-12 flex flex-col md:flex-row items-center justify-between gap-6 border-t border-white/5 mt-12">
        <div className="flex items-center gap-2 text-white/20">
          <Key size={16} />
          <span className="text-[10px] uppercase tracking-[0.3em] font-mono">Ruko CAD Engine v2.0</span>
        </div>
        <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">
          Professional Grade Parametric Logic // © 2026
        </p>
      </footer>
    </div>
  );
}
