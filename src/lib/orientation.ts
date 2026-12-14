import type { Lot, NorthDeg, Spot } from "@/lib/types";

export function northDegOf(lot: Pick<Lot, "northDeg">): NorthDeg {
  return lot.northDeg ?? 0;
}

export function northVector(lot: Pick<Lot, "northDeg">): { x: number; y: number } {
  const rad = (northDegOf(lot) * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

export function eastVector(lot: Pick<Lot, "northDeg">): { x: number; y: number } {
  const rad = (northDegOf(lot) * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
}

export function southEdgeName(lot: Pick<Lot, "northDeg">): string {
  switch (northDegOf(lot)) {
    case 90:
      return "east";
    case 180:
      return "north";
    case 270:
      return "west";
    default:
      return "south";
  }
}

function frame(lot: Lot, house: Spot, x: number, y: number) {
  const north = northVector(lot);
  const east = eastVector(lot);
  const cx = house.x + house.w / 2;
  const cy = house.y + house.h / 2;
  const dx = x - cx;
  const dy = y - cy;
  const swapped = northDegOf(lot) === 90 || northDegOf(lot) === 270;
  return {
    eastOff: dx * east.x + dy * east.y,
    northOff: dx * north.x + dy * north.y,
    halfEast: (swapped ? house.h : house.w) / 2,
    halfNorth: (swapped ? house.w : house.h) / 2,
  };
}

export function isNorthOfHouse(lot: Lot, house: Spot, x: number, y: number, withinFt?: number): boolean {
  const f = frame(lot, house, x, y);
  if (Math.abs(f.eastOff) > f.halfEast) return false;
  const beyond = f.northOff - f.halfNorth;
  if (beyond <= 0) return false;
  return withinFt == null || beyond <= withinFt;
}

export function isSouthOfHouse(lot: Lot, house: Spot, x: number, y: number): boolean {
  const f = frame(lot, house, x, y);
  return Math.abs(f.eastOff) <= f.halfEast && f.northOff < -f.halfNorth;
}

export function houseFrameEastOff(lot: Lot, house: Spot, x: number, y: number): number {
  return Math.abs(frame(lot, house, x, y).eastOff);
}

export function houseHalfEast(lot: Lot, house: Spot): number {
  const swapped = northDegOf(lot) === 90 || northDegOf(lot) === 270;
  return (swapped ? house.h : house.w) / 2;
}
