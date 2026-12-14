import {
  BoxGeometry,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from "@/lib/three";
import type { Spot } from "@/lib/types";
import {
  makeBrickTexture,
  makeClapboardBumpTexture,
  makeClapboardTexture,
  makeConcreteTexture,
  makeDoorTexture,
  makeRoofShingleBumpTexture,
  makeRoofShingleTexture,
  makeStandingSeamTexture,
  makeStuccoTexture,
  makeVerticalBoardBumpTexture,
  makeVerticalBoardTexture,
} from "@/lib/yard-preview-textures";

const FT = 1;
const FOUNDATION_H_FT = 0.5;
const SHED_FOUNDATION_H_FT = 0.32;
export const SHOP_ROOF_RISE_FT = 1.6;
export const SHED_ROOF_RISE_FT = 2.1;

export type StructurePalette = {
  paper: string;
  paperDeep: string;
  clay: string;
};

export type StructureMaterials = {
  siding: MeshStandardMaterial;
  shedSiding: MeshStandardMaterial;
  shopWall: MeshStandardMaterial;
  brick: MeshStandardMaterial;
  roofShingle: MeshStandardMaterial;
  roofMetal: MeshStandardMaterial;
  trim: MeshStandardMaterial;
  darkTrim: MeshStandardMaterial;
  glass: MeshStandardMaterial;
  door: MeshStandardMaterial;
  foundation: MeshStandardMaterial;
};

type MaterialParams = NonNullable<ConstructorParameters<typeof MeshStandardMaterial>[0]>;

function overlayMaterial(params: MaterialParams, overlay: boolean, overlayOpacity = 0.55): MeshStandardMaterial {
  return new MeshStandardMaterial({
    ...params,
    transparent: overlay,
    opacity: overlay ? overlayOpacity : (params.opacity ?? 1),
    depthWrite: !overlay,
  });
}

export function houseWallHeightFt(spot: Spot): number {
  if (spot.heightFt) return spot.heightFt;
  const span = Math.sqrt(spot.w * spot.h);
  return Math.min(16, Math.max(13, span * 0.28));
}

export function shopWallHeightFt(spot?: Spot): number {
  return spot?.heightFt ?? 9.5;
}

export function shedWallHeightFt(spot?: Spot): number {
  return spot?.heightFt ?? 6.5;
}

export function houseRoofRiseFt(spot: Spot, wallH: number): number {
  const foot = Math.max(spot.w, spot.h);
  return Math.min(7, Math.max(4.5, foot * 0.14 + wallH * 0.12));
}

export function createStructureMaterials(overlay: boolean, palette: StructurePalette): StructureMaterials {
  const sidingMap = makeClapboardTexture("#f1ece2", "#d3c9b8");
  const sidingBump = makeClapboardBumpTexture();
  const shedMap = makeVerticalBoardTexture("#e9e2d3", "#c8bda8");
  const shedBump = makeVerticalBoardBumpTexture();
  const shingleMap = makeRoofShingleTexture();
  const shingleBump = makeRoofShingleBumpTexture();
  const foundationColor = new Color(palette.clay).lerp(new Color(0xc7c9c7), 0.82);

  return {
    siding: overlayMaterial(
      {
        map: sidingMap,
        bumpMap: sidingBump,
        bumpScale: 0.05,
        color: new Color(0xffffff),
        roughness: 0.8,
        metalness: 0.02,
        envMapIntensity: 0.4,
        side: DoubleSide,
      },
      overlay,
    ),
    shedSiding: overlayMaterial(
      {
        map: shedMap,
        bumpMap: shedBump,
        bumpScale: 0.045,
        color: new Color(0xffffff),
        roughness: 0.82,
        metalness: 0.02,
        envMapIntensity: 0.34,
        side: DoubleSide,
      },
      overlay,
    ),
    shopWall: overlayMaterial(
      {
        map: makeStuccoTexture("#d9d3c7", "#b7b0a2"),
        color: new Color(0xffffff),
        roughness: 0.88,
        metalness: 0.01,
        envMapIntensity: 0.3,
      },
      overlay,
    ),
    brick: overlayMaterial(
      {
        map: makeBrickTexture("#b87860", "#dfd8cc"),
        color: new Color(0xffffff),
        roughness: 0.86,
        metalness: 0.02,
        envMapIntensity: 0.3,
      },
      overlay,
    ),
    roofShingle: overlayMaterial(
      {
        map: shingleMap,
        bumpMap: shingleBump,
        bumpScale: 0.06,
        color: new Color(0x7c8089),
        roughness: 0.84,
        metalness: 0.05,
        envMapIntensity: 0.34,
      },
      overlay,
    ),
    roofMetal: overlayMaterial(
      {
        map: makeStandingSeamTexture("#8f969d"),
        color: new Color(0xffffff),
        roughness: 0.46,
        metalness: 0.48,
        envMapIntensity: 0.68,
      },
      overlay,
    ),
    trim: overlayMaterial(
      {
        color: new Color(0xf7f4ee),
        roughness: 0.54,
        metalness: 0.02,
        envMapIntensity: 0.42,
      },
      overlay,
    ),
    darkTrim: overlayMaterial(
      {
        color: new Color(0x4b5056),
        roughness: 0.62,
        metalness: 0.08,
        envMapIntensity: 0.36,
      },
      overlay,
    ),
    glass: overlayMaterial(
      {
        color: new Color(0xa8c8dc),
        roughness: 0.1,
        metalness: 0.16,
        envMapIntensity: 1.05,
        opacity: 0.92,
      },
      overlay,
      0.42,
    ),
    door: overlayMaterial(
      {
        map: makeDoorTexture("#6b4a38"),
        color: new Color(0xffffff),
        roughness: 0.64,
        metalness: 0.03,
        envMapIntensity: 0.3,
      },
      overlay,
    ),
    foundation: overlayMaterial(
      {
        map: makeConcreteTexture(),
        color: foundationColor,
        roughness: 0.92,
        metalness: 0.03,
        envMapIntensity: 0.18,
      },
      overlay,
      0.5,
    ),
  };
}

function box(
  parent: Group,
  mat: MeshStandardMaterial,
  sx: number,
  sy: number,
  sz: number,
  x: number,
  y: number,
  z: number,
  name?: string,
  casts = true,
): Mesh {
  const mesh = new Mesh(new BoxGeometry(sx, sy, sz), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function addFoundation(parent: Group, w: number, d: number, materials: StructureMaterials, height = FOUNDATION_H_FT) {
  const mesh = box(parent, materials.foundation, w + 0.3, height, d + 0.3, 0, height / 2, 0, "foundation", false);
  mesh.receiveShadow = true;
}

function addCornerTrim(
  parent: Group,
  w: number,
  d: number,
  wallH: number,
  foundationH: number,
  materials: StructureMaterials,
) {
  const board = 0.22;
  for (const [x, z] of [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ] as const) {
    box(parent, materials.trim, board, wallH + 0.08, board, x, foundationH + wallH / 2, z, "corner-board");
  }
}

function addGableRoof(
  parent: Group,
  w: number,
  d: number,
  rise: number,
  eaveY: number,
  materials: StructureMaterials,
  overhang: number,
  gableMat: MeshStandardMaterial,
) {
  const run = d / 2 + overhang;
  const slope = Math.hypot(run, rise);
  const pitch = Math.atan2(rise, run);
  const planeW = w + overhang * 2;
  const midY = eaveY + rise / 2;

  for (const sign of [1, -1]) {
    const plane = box(parent, materials.roofShingle, planeW, 0.2, slope, 0, midY, sign * run / 2, "roof-plane");
    plane.rotation.x = sign * pitch;
  }

  box(parent, materials.trim, planeW + 0.2, 0.18, 0.3, 0, eaveY + rise + 0.08, 0, "ridge-cap");

  for (const sign of [1, -1]) {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute([0, eaveY, -run, 0, eaveY + rise, 0, 0, eaveY, run], 3),
    );
    geometry.setIndex(sign > 0 ? [0, 1, 2] : [2, 1, 0]);
    geometry.computeVertexNormals();
    const gable = new Mesh(geometry, gableMat);
    gable.position.x = sign * w / 2;
    gable.castShadow = true;
    gable.receiveShadow = true;
    parent.add(gable);

    for (const zSign of [1, -1]) {
      const rake = box(
        parent,
        materials.trim,
        0.16,
        0.16,
        slope,
        sign * (w / 2 + 0.02),
        midY,
        zSign * run / 2,
        "rake-board",
        false,
      );
      rake.rotation.x = zSign * pitch;
    }
  }
}

function addMonoRoof(
  parent: Group,
  w: number,
  d: number,
  rise: number,
  eaveY: number,
  materials: StructureMaterials,
  overhang: number,
) {
  const run = d / 2 + overhang;
  const slope = Math.hypot(run, rise);
  const pitch = Math.atan2(rise, run);
  const planeW = w + overhang * 2;
  const plane = box(parent, materials.roofMetal, planeW, 0.18, slope, 0, eaveY + rise / 2, 0, "roof-plane");
  plane.rotation.x = pitch;
  box(parent, materials.darkTrim, planeW + 0.2, 0.3, 0.22, 0, eaveY - 0.02, run, "south-eave");
  box(parent, materials.darkTrim, planeW + 0.2, 0.3, 0.22, 0, eaveY + rise + 0.04, -run, "north-eave", false);
}

function addWindow(
  parent: Group,
  materials: StructureMaterials,
  position: Vector3,
  width: number,
  height: number,
  rotationY = 0,
  muntins = true,
) {
  const group = new Group();
  group.position.copy(position);
  group.rotation.y = rotationY;
  parent.add(group);
  const t = 0.1;

  box(group, materials.darkTrim, width + 0.14, height + 0.14, 0.08, 0, 0, 0, "window-recess", false);
  box(group, materials.glass, width, height, 0.06, 0, 0, 0.06, "window-glass", false);
  box(group, materials.trim, width + 0.26, t, 0.12, 0, height / 2 + t / 2, 0.1, "window-head", false);
  box(group, materials.trim, width + 0.32, t, 0.14, 0, -height / 2 - t / 2, 0.1, "window-sill", false);
  box(group, materials.trim, t, height, 0.12, -width / 2 - t / 2, 0, 0.1, "window-jamb", false);
  box(group, materials.trim, t, height, 0.12, width / 2 + t / 2, 0, 0.1, "window-jamb", false);

  if (muntins) {
    box(group, materials.trim, 0.06, height, 0.1, 0, 0, 0.13, "window-muntin", false);
    box(group, materials.trim, width, 0.06, 0.1, 0, 0, 0.13, "window-muntin", false);
  }
}

function addDoor(
  parent: Group,
  materials: StructureMaterials,
  position: Vector3,
  width: number,
  height: number,
  rotationY = 0,
) {
  const group = new Group();
  group.position.copy(position);
  group.rotation.y = rotationY;
  parent.add(group);
  const t = 0.12;

  box(group, materials.darkTrim, width + 0.28, height + 0.28, 0.08, 0, 0, 0, "door-recess", false);
  box(group, materials.door, width, height, 0.1, 0, 0, 0.07, "door", false);
  box(group, materials.trim, width + 0.34, t, 0.13, 0, height / 2 + t / 2, 0.12, "door-head", false);
  box(group, materials.trim, t, height, 0.13, -width / 2 - t / 2, 0, 0.12, "door-jamb", false);
  box(group, materials.trim, t, height, 0.13, width / 2 + t / 2, 0, 0.12, "door-jamb", false);
  box(group, materials.darkTrim, 0.12, 0.12, 0.08, width * 0.3, 0, 0.15, "door-knob", false);
}

export function createHouseStructure(spot: Spot, materials: StructureMaterials): Group {
  const group = new Group();
  group.userData.spotKind = spot.kind;
  group.userData.spotId = spot.id;
  const w = spot.w * FT;
  const d = spot.h * FT;
  const wallH = houseWallHeightFt(spot);
  const roofRise = houseRoofRiseFt(spot, wallH);
  const wallTop = FOUNDATION_H_FT + wallH;
  const eaveY = wallTop + 0.12;

  addFoundation(group, w, d, materials);
  const wall = box(group, materials.siding, w, wallH, d, 0, FOUNDATION_H_FT + wallH / 2, 0, "house-wall");
  wall.receiveShadow = true;
  addCornerTrim(group, w, d, wallH, FOUNDATION_H_FT, materials);
  addGableRoof(group, w, d, roofRise, eaveY, materials, 0.8, materials.siding);

  const winW = Math.min(4.2, w * 0.15);
  const winH = Math.min(3.6, wallH * 0.24);
  const winY = wallTop - wallH * 0.42;
  const frontZ = d / 2 + 0.03;
  addWindow(group, materials, new Vector3(-w * 0.25, winY, frontZ), winW, winH);
  addWindow(group, materials, new Vector3(w * 0.25, winY, frontZ), winW, winH);
  addWindow(
    group,
    materials,
    new Vector3(w / 2 + 0.03, winY, -d * 0.14),
    Math.min(3.6, d * 0.18),
    winH * 0.9,
    Math.PI / 2,
  );

  const doorH = wallH * 0.42;
  addDoor(group, materials, new Vector3(0, FOUNDATION_H_FT + doorH / 2, frontZ), Math.min(3.4, w * 0.12), doorH);
  box(group, materials.trim, Math.min(4.2, w * 0.15), 0.16, 1, 0, FOUNDATION_H_FT + 0.08, d / 2 + 0.55, "stoop", false);
  return group;
}

export function createShopStructure(spot: Spot, materials: StructureMaterials): Group {
  const group = new Group();
  group.userData.spotKind = spot.kind;
  group.userData.spotId = spot.id;
  const w = spot.w * FT;
  const d = spot.h * FT;
  const wallH = shopWallHeightFt(spot);
  const wallTop = FOUNDATION_H_FT + wallH;
  const eaveY = wallTop + 0.12;

  addFoundation(group, w, d, materials);
  const wall = box(group, materials.shopWall, w, wallH, d, 0, FOUNDATION_H_FT + wallH / 2, 0, "shop-wall");
  wall.receiveShadow = true;
  box(group, materials.brick, w + 0.04, 2.4, d + 0.04, 0, FOUNDATION_H_FT + 1.2, 0, "shop-brick-base");
  addCornerTrim(group, w, d, wallH, FOUNDATION_H_FT, materials);
  addMonoRoof(group, w, d, SHOP_ROOF_RISE_FT, eaveY, materials, 0.6);

  const frontZ = d / 2 + 0.03;
  const winW = w * 0.19;
  const winH = wallH * 0.42;
  const winY = wallTop - wallH * 0.44;
  addWindow(group, materials, new Vector3(-w * 0.24, winY, frontZ), winW, winH, 0, false);
  addWindow(group, materials, new Vector3(w * 0.24, winY, frontZ), winW, winH, 0, false);

  const doorH = wallH * 0.52;
  addDoor(group, materials, new Vector3(0, FOUNDATION_H_FT + doorH / 2, frontZ), w * 0.1, doorH);
  box(group, materials.darkTrim, w * 0.78, 0.16, 1.5, 0, wallTop - wallH * 0.22, d / 2 + 0.75, "awning", false);
  box(group, materials.trim, w * 0.82, 1.1, 0.12, 0, wallTop - 0.72, d / 2 + 0.08, "sign-band", false);
  box(
    group,
    materials.darkTrim,
    w * 0.16,
    1,
    d * 0.2,
    w * 0.24,
    eaveY + SHOP_ROOF_RISE_FT / 2 + 0.5,
    -d * 0.12,
    "rooftop-unit",
  );
  return group;
}

export function createShedStructure(spot: Spot, materials: StructureMaterials): Group {
  const group = new Group();
  group.userData.spotKind = spot.kind;
  group.userData.spotId = spot.id;
  const w = spot.w * FT;
  const d = spot.h * FT;
  const wallH = shedWallHeightFt(spot);
  const wallTop = SHED_FOUNDATION_H_FT + wallH;
  const eaveY = wallTop + 0.1;

  addFoundation(group, w, d, materials, SHED_FOUNDATION_H_FT);
  const wall = box(group, materials.shedSiding, w, wallH, d, 0, SHED_FOUNDATION_H_FT + wallH / 2, 0, "shed-wall");
  wall.receiveShadow = true;
  addCornerTrim(group, w, d, wallH, SHED_FOUNDATION_H_FT, materials);
  addGableRoof(group, w, d, SHED_ROOF_RISE_FT, eaveY, materials, 0.55, materials.shedSiding);

  const frontZ = d / 2 + 0.03;
  const doorH = wallH * 0.62;
  addDoor(group, materials, new Vector3(-w * 0.16, SHED_FOUNDATION_H_FT + doorH / 2, frontZ), Math.min(3, w * 0.18), doorH);
  addWindow(
    group,
    materials,
    new Vector3(w * 0.24, SHED_FOUNDATION_H_FT + wallH * 0.55, frontZ),
    Math.min(2.8, w * 0.16),
    wallH * 0.2,
  );
  return group;
}
