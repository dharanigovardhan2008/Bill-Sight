import * as THREE from 'three';
import { DeviceCategory } from './types';

export interface ProceduralDeviceRig {
  root: THREE.Group;
  hasContinuousAnimation: boolean;
  setPowerState: (isOn: boolean) => void;
  tick: (dt: number, elapsed: number, isOn: boolean) => void;
}

function makeMat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial(params);
}

function groundGroupToOrigin(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!box.isEmpty()) {
    const center = box.getCenter(new THREE.Vector3());
    group.position.x -= center.x;
    group.position.z -= center.z;
    group.position.y -= box.min.y;
  }
}

export function buildDevice3DModel(category: DeviceCategory, initialIsOn: boolean): ProceduralDeviceRig {
  const root = new THREE.Group();
  const statusLeds: THREE.MeshStandardMaterial[] = [];
  const warmGlowMats: THREE.MeshStandardMaterial[] = [];
  const screenGlowMats: THREE.MeshStandardMaterial[] = [];

  let rotor: THREE.Object3D | null = null;
  let drum: THREE.Object3D | null = null;
  let acVane: THREE.Object3D | null = null;
  let hasContinuousAnimation = false;

  // Shared realistic PBR palette
  const matteWhite = makeMat({ color: 0xf4f7fb, roughness: 0.42, metalness: 0.05 });
  const warmIvory = makeMat({ color: 0xedf1f7, roughness: 0.38, metalness: 0.06 });
  const brushedAlloy = makeMat({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.82 });
  const darkSlate = makeMat({ color: 0x1e293b, roughness: 0.55, metalness: 0.18 });
  const charcoalRubber = makeMat({ color: 0x0f172a, roughness: 0.85, metalness: 0.04 });
  const chromeMetal = makeMat({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.92 });
  const brassMetal = makeMat({ color: 0xd9a74a, roughness: 0.26, metalness: 0.88 });
  const smokedGlass = makeMat({
    color: 0x1e293b,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
  });

  const makeLed = (onColor = 0x22c55e) => {
    const mat = makeMat({
      color: 0x475569,
      emissive: onColor,
      emissiveIntensity: initialIsOn ? 1.8 : 0.0,
      roughness: 0.25,
      metalness: 0.1,
    });
    statusLeds.push(mat);
    return mat;
  };

  if (category === 'ac') {
    hasContinuousAnimation = true;
    // Wall-mounted / studio stand presentation for Split AC indoor unit
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.64, 0.52), matteWhite);
    body.position.set(0, 0.55, 0);
    body.castShadow = true;
    root.add(body);

    // Curved front fascia lip
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.46, 0.06), warmIvory);
    fascia.position.set(0, 0.6, 0.26);
    fascia.rotation.x = -0.05;
    root.add(fascia);

    // Top intake vent slats
    for (let i = -5; i <= 5; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.34), darkSlate);
      slat.position.set(i * 0.18, 0.88, 0);
      root.add(slat);
    }

    // Brushed alloy accent trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.035, 0.07), brushedAlloy);
    trim.position.set(0, 0.38, 0.26);
    root.add(trim);

    // Recessed outlet bay
    const outletBay = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.12, 0.12), charcoalRubber);
    outletBay.position.set(0, 0.29, 0.21);
    root.add(outletBay);

    // Motorized swing louver vane
    acVane = new THREE.Group();
    acVane.position.set(0, 0.28, 0.26);
    const vaneMesh = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.025, 0.1), matteWhite);
    vaneMesh.position.set(0, 0, 0.03);
    acVane.add(vaneMesh);
    root.add(acVane);

    // Digital temp LED strip
    const displayBg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.02), charcoalRubber);
    displayBg.position.set(0.68, 0.58, 0.29);
    root.add(displayBg);

    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.02), makeLed(0x38bdf8));
    ledStrip.position.set(0.68, 0.58, 0.298);
    root.add(ledStrip);

    // Subtle transparent acrylic tabletop stand pillars so it sits grounded cleanly
    const standLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.34), brushedAlloy);
    standLeft.position.set(-0.78, 0.12, 0);
    const standRight = standLeft.clone();
    standRight.position.x = 0.78;
    root.add(standLeft, standRight);
  } else if (category === 'refrigerator') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.08, 0.96), brushedAlloy);
    body.position.set(0, 1.09, -0.02);
    body.castShadow = true;
    root.add(body);

    const upperDoor = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.62, 0.08), chromeMetal);
    upperDoor.position.set(0, 1.78, 0.48);
    root.add(upperDoor);

    const lowerDoor = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.38, 0.08), chromeMetal);
    lowerDoor.position.set(0, 0.75, 0.48);
    root.add(lowerDoor);

    // Vertical handles
    const handleGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.46, 16);
    const topHandle = new THREE.Mesh(handleGeo, darkSlate);
    topHandle.position.set(-0.38, 1.78, 0.56);
    const bottomHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.9, 16), darkSlate);
    bottomHandle.position.set(-0.38, 0.94, 0.56);
    root.add(topHandle, bottomHandle);

    // Digital dispenser / chiller indicator panel
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.02), charcoalRubber);
    panel.position.set(0.24, 1.24, 0.52);
    root.add(panel);

    const chillLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.02), makeLed(0x38bdf8));
    chillLed.position.set(0.24, 1.28, 0.528);
    root.add(chillLed);

    // 4 feet
    for (const sx of [-0.42, 0.42]) {
      for (const sz of [-0.38, 0.38]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.06, 14), charcoalRubber);
        foot.position.set(sx, 0.03, sz);
        root.add(foot);
      }
    }
  } else if (category === 'tv') {
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.045, 0.44), brushedAlloy);
    basePlate.position.set(0, 0.0225, 0.02);
    basePlate.castShadow = true;
    root.add(basePlate);

    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.08), darkSlate);
    neck.position.set(0, 0.22, -0.06);
    root.add(neck);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.14, 1.24, 0.06), darkSlate);
    chassis.position.set(0, 0.96, 0);
    chassis.castShadow = true;
    root.add(chassis);

    const screenMat = makeMat({
      color: 0x0b1220,
      emissive: 0x1d4ed8,
      emissiveIntensity: initialIsOn ? 0.55 : 0.0,
      roughness: 0.12,
      metalness: 0.2,
    });
    screenGlowMats.push(screenMat);

    const screen = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.14, 0.02), screenMat);
    screen.position.set(0, 0.96, 0.032);
    root.add(screen);

    // Minimal ambient UI horizon highlight strip on active TV
    const screenBarMat = makeMat({
      color: 0x60a5fa,
      emissive: 0x38bdf8,
      emissiveIntensity: initialIsOn ? 1.1 : 0.0,
      roughness: 0.2,
    });
    screenGlowMats.push(screenBarMat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.01), screenBarMat);
    bar.position.set(0, 0.72, 0.045);
    root.add(bar);

    const statusDot = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 12), makeLed(0x22c55e));
    statusDot.position.set(0, 0.36, 0.036);
    root.add(statusDot);
  } else if (category === 'table_fan') {
    hasContinuousAnimation = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.1, 32), matteWhite);
    base.position.set(0, 0.05, 0);
    base.castShadow = true;
    root.add(base);

    const ledButton = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20), makeLed(0x22c55e));
    ledButton.position.set(0, 0.105, 0.36);
    root.add(ledButton);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.92, 20), brushedAlloy);
    stem.position.set(0, 0.52, -0.1);
    stem.rotation.x = 0.14;
    root.add(stem);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.05, 0.02);
    headGroup.rotation.x = -0.12;
    root.add(headGroup);

    const motorPod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.42, 24), darkSlate);
    motorPod.rotation.x = Math.PI / 2;
    motorPod.position.set(0, 0, -0.18);
    headGroup.add(motorPod);

    // Outer guard ring
    const guardRim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.026, 14, 42), chromeMetal);
    headGroup.add(guardRim);

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.014, 10, 32), brushedAlloy);
    innerRing.position.z = 0.08;
    headGroup.add(innerRing);

    // Center hub + 5 blades
    rotor = new THREE.Group();
    rotor.position.set(0, 0, 0.02);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 20), brushedAlloy);
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);

    const bladeMat = makeMat({
      color: 0x60a5fa,
      roughness: 0.25,
      metalness: 0.12,
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 5; i++) {
      const bladeHolder = new THREE.Group();
      bladeHolder.rotation.z = (i * Math.PI * 2) / 5;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.44, 0.018), bladeMat);
      blade.position.set(0, 0.3, 0);
      blade.rotation.y = 0.36;
      bladeHolder.add(blade);
      rotor.add(bladeHolder);
    }
    headGroup.add(rotor);
  } else if (category === 'led_bulb') {
    // Desk test-socket pedestal + smart LED bulb
    const socketBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.18, 28), darkSlate);
    socketBase.position.set(0, 0.09, 0);
    socketBase.castShadow = true;
    root.add(socketBase);

    const screwCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.24, 24), brassMetal);
    screwCollar.position.set(0, 0.3, 0);
    root.add(screwCollar);

    const heatsink = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.28, 28), matteWhite);
    heatsink.position.set(0, 0.56, 0);
    root.add(heatsink);

    // Inner glowing core filament
    const filamentMat = makeMat({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: initialIsOn ? 2.4 : 0.0,
      roughness: 0.2,
    });
    warmGlowMats.push(filamentMat);
    const filament = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 12, 24), filamentMat);
    filament.position.set(0, 1.02, 0);
    root.add(filament);

    const domeMat = makeMat({
      color: 0xffffff,
      emissive: 0xfef3c7,
      emissiveIntensity: initialIsOn ? 0.65 : 0.0,
      roughness: 0.28,
      metalness: 0.02,
      transparent: true,
      opacity: 0.9,
    });
    warmGlowMats.push(domeMat);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 32, 24), domeMat);
    dome.scale.set(1, 1.12, 1);
    dome.position.set(0, 1.04, 0);
    root.add(dome);
  } else if (category === 'laptop') {
    const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 1.12), brushedAlloy);
    baseDeck.position.set(0, 0.04, 0.06);
    baseDeck.castShadow = true;
    root.add(baseDeck);

    const keyboard = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.015, 0.52), charcoalRubber);
    keyboard.position.set(0, 0.072, -0.08);
    root.add(keyboard);

    const trackpad = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.012, 0.34), warmIvory);
    trackpad.position.set(0, 0.072, 0.38);
    root.add(trackpad);

    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.32, 16), darkSlate);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(0, 0.08, -0.49);
    root.add(hinge);

    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0.08, -0.49);
    lidGroup.rotation.x = -0.28;
    root.add(lidGroup);

    const lidBack = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.06, 0.035), brushedAlloy);
    lidBack.position.set(0, 0.53, 0);
    lidGroup.add(lidBack);

    const displayMat = makeMat({
      color: 0x0f172a,
      emissive: 0x0284c7,
      emissiveIntensity: initialIsOn ? 0.65 : 0.0,
      roughness: 0.14,
      metalness: 0.1,
    });
    screenGlowMats.push(displayMat);
    const display = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.95, 0.015), displayMat);
    display.position.set(0, 0.53, 0.02);
    lidGroup.add(display);

    const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), makeLed(0x22c55e));
    camLed.position.set(0, 1.02, 0.025);
    lidGroup.add(camLed);
  } else if (category === 'air_purifier') {
    hasContinuousAnimation = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.72, 32), matteWhite);
    base.position.set(0, 0.36, 0);
    base.castShadow = true;
    root.add(base);

    // 360-degree intake vertical ribs
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI * 2) / 16;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.52, 0.04), darkSlate);
      rib.position.set(Math.sin(ang) * 0.54, 0.34, Math.cos(ang) * 0.54);
      rib.rotation.y = ang;
      root.add(rib);
    }

    const upperBody = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.54, 0.72, 32), warmIvory);
    upperBody.position.set(0, 1.08, 0);
    root.add(upperBody);

    const midBand = new THREE.Mesh(new THREE.CylinderGeometry(0.545, 0.545, 0.06, 32), brushedAlloy);
    midBand.position.set(0, 0.72, 0);
    root.add(midBand);

    // Glowing AQI LED ring
    const aqiRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.022, 12, 36), makeLed(0x22c55e));
    aqiRing.rotation.x = Math.PI / 2;
    aqiRing.position.set(0, 1.445, 0);
    root.add(aqiRing);

    // Spinning turbine under top grille
    rotor = new THREE.Group();
    rotor.position.set(0, 1.43, 0);
    const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 18), darkSlate);
    rotor.add(fanHub);
    for (let i = 0; i < 6; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.34), brushedAlloy);
      const a = (i * Math.PI * 2) / 6;
      fin.position.set(Math.sin(a) * 0.22, 0, Math.cos(a) * 0.22);
      fin.rotation.y = a;
      fin.rotation.x = 0.28;
      rotor.add(fin);
    }
    root.add(rotor);
  } else if (category === 'wifi_router') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.22, 0.88), matteWhite);
    body.position.set(0, 0.15, 0.06);
    body.castShadow = true;
    root.add(body);

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.72), darkSlate);
    topPlate.position.set(0, 0.27, 0.06);
    root.add(topPlate);

    // Front Wi-Fi 6 status bar
    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.025, 0.02), makeLed(0x22c55e));
    statusBar.position.set(0, 0.15, 0.505);
    root.add(statusBar);

    // 4 articulated antennas
    const xs = [-0.62, -0.24, 0.24, 0.62];
    xs.forEach((x, idx) => {
      const antGroup = new THREE.Group();
      antGroup.position.set(x, 0.22, -0.36);
      antGroup.rotation.z = idx < 2 ? 0.14 : -0.14;
      antGroup.rotation.x = -0.08;
      const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 14), brushedAlloy);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.88, 0.032), darkSlate);
      blade.position.y = 0.45;
      antGroup.add(joint, blade);
      root.add(antGroup);
    });

    for (const sx of [-0.64, 0.64]) {
      for (const sz of [-0.28, 0.36]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), charcoalRubber);
        foot.position.set(sx, 0.02, sz);
        root.add(foot);
      }
    }
  } else if (category === 'water_heater') {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 1.32, 32), warmIvory);
    tank.position.set(0, 0.94, 0);
    tank.castShadow = true;
    root.add(tank);

    const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.56, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), brushedAlloy);
    topCap.scale.set(1, 0.35, 1);
    topCap.position.set(0, 1.6, 0);
    root.add(topCap);

    const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 0.14, 32), darkSlate);
    bottomCap.position.set(0, 0.22, 0);
    root.add(bottomCap);

    // Front control bezel & dial
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.06), darkSlate);
    panel.position.set(0, 0.62, 0.54);
    root.add(panel);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 24), brushedAlloy);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 0.52, 0.58);
    root.add(dial);

    const heatRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 12, 24), makeLed(0xf97316));
    heatRing.position.set(0, 0.72, 0.575);
    root.add(heatRing);

    // Copper / cold-hot pipe stubs
    const coldPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 16), makeMat({ color: 0x2563eb, roughness: 0.4, metalness: 0.5 }));
    coldPipe.position.set(-0.2, 0.09, 0.12);
    const hotPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 16), makeMat({ color: 0xdc2626, roughness: 0.4, metalness: 0.5 }));
    hotPipe.position.set(0.2, 0.09, 0.12);
    root.add(coldPipe, hotPipe);
  } else if (category === 'microwave') {
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.96, 1.08), matteWhite);
    cabinet.position.set(0, 0.52, 0);
    cabinet.castShadow = true;
    root.add(cabinet);

    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.84, 0.06), darkSlate);
    doorFrame.position.set(-0.2, 0.52, 0.54);
    root.add(doorFrame);

    // Inner amber cavity glow when running
    const cavityMat = makeMat({
      color: 0x334155,
      emissive: 0xf59e0b,
      emissiveIntensity: initialIsOn ? 0.95 : 0.0,
      roughness: 0.4,
    });
    warmGlowMats.push(cavityMat);
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.62, 0.02), cavityMat);
    cavity.position.set(-0.2, 0.52, 0.555);
    root.add(cavity);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.64, 0.025), smokedGlass);
    glass.position.set(-0.2, 0.52, 0.572);
    root.add(glass);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.68, 0.08), chromeMetal);
    handle.position.set(0.36, 0.52, 0.61);
    root.add(handle);

    const touchPanel = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.84, 0.04), charcoalRubber);
    touchPanel.position.set(0.66, 0.52, 0.54);
    root.add(touchPanel);

    const clockLed = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.02), makeLed(0x38bdf8));
    clockLed.position.set(0.66, 0.78, 0.562);
    root.add(clockLed);

    for (const sx of [-0.74, 0.74]) {
      for (const sz of [-0.42, 0.42]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), charcoalRubber);
        foot.position.set(sx, 0.025, sz);
        root.add(foot);
      }
    }
  } else if (category === 'washing_machine') {
    hasContinuousAnimation = true;
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.56, 1.18), matteWhite);
    cabinet.position.set(0, 0.82, 0);
    cabinet.castShadow = true;
    root.add(cabinet);

    const controlStrip = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.06), warmIvory);
    controlStrip.position.set(0, 1.46, 0.59);
    root.add(controlStrip);

    const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.03), brushedAlloy);
    drawer.position.set(-0.38, 1.46, 0.62);
    root.add(drawer);

    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 24), chromeMetal);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 1.46, 0.63);
    root.add(dial);

    const cycleLed = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.02), makeLed(0x22c55e));
    cycleLed.position.set(0.38, 1.46, 0.625);
    root.add(cycleLed);

    // Chrome door bezel
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 18, 42), chromeMetal);
    outerRing.position.set(0, 0.72, 0.61);
    root.add(outerRing);

    // Rotating perforated inner drum
    drum = new THREE.Group();
    drum.position.set(0, 0.72, 0.55);
    const backDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.16, 28), brushedAlloy);
    backDrum.rotation.x = Math.PI / 2;
    drum.add(backDrum);
    for (let i = 0; i < 3; i++) {
      const baffle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.18), darkSlate);
      const a = (i * Math.PI * 2) / 3;
      baffle.position.set(Math.sin(a) * 0.22, Math.cos(a) * 0.22, 0.03);
      baffle.rotation.z = -a;
      drum.add(baffle);
    }
    root.add(drum);

    const porthole = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 32), smokedGlass);
    porthole.rotation.x = Math.PI / 2;
    porthole.position.set(0, 0.72, 0.63);
    root.add(porthole);

    for (const sx of [-0.52, 0.52]) {
      for (const sz of [-0.48, 0.48]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.05, 12), charcoalRubber);
        foot.position.set(sx, 0.025, sz);
        root.add(foot);
      }
    }
  } else {
    // 'other': BillSight Smart Energy Wi-Fi Plug (3-pin Indian Type-D/M geometry)
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.44, 36), matteWhite);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(0, 0.62, 0);
    housing.castShadow = true;
    root.add(housing);

    const facePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.04, 36), warmIvory);
    facePlate.rotation.x = Math.PI / 2;
    facePlate.position.set(0, 0.62, 0.22);
    root.add(facePlate);

    // 3-pin socket recesses (Top Earth, Bottom L/N)
    const pinPositions: Array<[number, number, number]> = [
      [0, 0.82, 0.24],
      [-0.19, 0.49, 0.24],
      [0.19, 0.49, 0.24],
    ];
    for (const [px, py, pz] of pinPositions) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 18), charcoalRubber);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(px, py, pz);
      root.add(hole);
    }

    // Rear brass Indian Type-D prongs
    const rearPositions: Array<[number, number, number]> = [
      [0, 0.82, -0.34],
      [-0.19, 0.49, -0.32],
      [0.19, 0.49, -0.32],
    ];
    rearPositions.forEach(([px, py, pz], idx) => {
      const r = idx === 0 ? 0.048 : 0.038;
      const len = idx === 0 ? 0.34 : 0.28;
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), brassMetal);
      prong.rotation.x = Math.PI / 2;
      prong.position.set(px, py, pz);
      root.add(prong);
    });

    // Illuminated power button ring on front/top rim
    const powerRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 12, 24), makeLed(0x22c55e));
    powerRing.position.set(0, 0.62, 0.245);
    root.add(powerRing);

    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.44), brushedAlloy);
    cradle.position.set(0, 0.07, 0);
    root.add(cradle);
  }

  groundGroupToOrigin(root);

  const setPowerState = (isOn: boolean) => {
    for (const mat of statusLeds) {
      mat.emissiveIntensity = isOn ? 1.85 : 0.0;
    }
    for (const mat of warmGlowMats) {
      mat.emissiveIntensity = isOn ? 1.45 : 0.0;
    }
    for (const mat of screenGlowMats) {
      mat.emissiveIntensity = isOn ? 0.68 : 0.0;
    }
    if (acVane) {
      acVane.rotation.x = isOn ? 0.55 : 0.0;
    }
  };

  setPowerState(initialIsOn);

  const tick = (dt: number, elapsed: number, isOn: boolean) => {
    if (!isOn) return;
    if (rotor) {
      if (category === 'air_purifier') {
        rotor.rotation.y += dt * 7.5;
      } else {
        rotor.rotation.z -= dt * 11.0;
      }
    }
    if (drum) {
      drum.rotation.z -= dt * 3.8;
    }
    if (acVane) {
      acVane.rotation.x = 0.48 + Math.sin(elapsed * 1.4) * 0.22;
    }
  };

  return {
    root,
    hasContinuousAnimation,
    setPowerState,
    tick,
  };
}
