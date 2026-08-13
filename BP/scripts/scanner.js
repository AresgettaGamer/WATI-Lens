function distance(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
  return Math.sqrt(dx*dx + dy*dy + dz*dz);
}

function blockHitDistance(player, hit) {
  if (!hit?.block || !hit.faceLocation) return Number.POSITIVE_INFINITY;
  const base = hit.block.location;
  const p = hit.faceLocation;
  return distance(player.getHeadLocation(), { x: base.x + p.x, y: base.y + p.y, z: base.z + p.z });
}

export function scanTarget(player, maxDistance = 7.5) {
  let entityHit;
  let blockHit;
  try { entityHit = player.getEntitiesFromViewDirection({ maxDistance })[0]; } catch {}
  try { blockHit = player.getBlockFromViewDirection({ maxDistance }); } catch {}

  const eDist = typeof entityHit?.distance === "number" ? entityHit.distance : Number.POSITIVE_INFINITY;
  const bDist = blockHitDistance(player, blockHit);

  if (entityHit?.entity?.isValid && eDist <= bDist) {
    const entity = entityHit.entity;
    const item = entity.getComponent("minecraft:item")?.itemStack;
    if (item) return Object.freeze({ kind: "item", typeId: item.typeId, entity, itemStack: item, distance: eDist });
    return Object.freeze({ kind: "entity", typeId: entity.typeId, entity, distance: eDist });
  }
  if (blockHit?.block?.isValid) {
    return Object.freeze({ kind: "block", typeId: blockHit.block.typeId, block: blockHit.block, distance: bDist });
  }
  return undefined;
}
