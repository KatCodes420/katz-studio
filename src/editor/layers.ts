import type { CanvasShape } from "./types";

export interface LayerShapeEntry {
  type: "shape";
  shape: CanvasShape;
}

export interface LayerGroupEntry {
  type: "group";
  groupId: string;
  groupName: string;
  members: CanvasShape[];
}

export type LayerStackEntry = LayerShapeEntry | LayerGroupEntry;

function withoutLayerGroupMetadata(shape: CanvasShape): CanvasShape {
  return Object.fromEntries(
    Object.entries(shape).filter(
      ([key]) => key !== "layerGroupId" && key !== "layerGroupName"
    )
  ) as CanvasShape;
}

export function createLayerGroup(
  shapes: CanvasShape[],
  shapeIds: string[],
  groupId: string,
  groupName: string
): CanvasShape[] {
  const selectedIds = new Set(shapeIds);
  const existingSelected = shapes.filter((shape) =>
    selectedIds.has(shape.id)
  );

  if (existingSelected.length < 2 || !groupId.trim()) {
    return shapes;
  }

  // Re-grouping a member dissolves its previous group first.
  // This deliberately avoids nested groups in this first version.
  const replacedGroupIds = new Set(
    existingSelected
      .map((shape) => shape.layerGroupId)
      .filter((id): id is string => Boolean(id))
  );

  return shapes.map((shape) => {
    let next = shape;

    if (
      shape.layerGroupId &&
      replacedGroupIds.has(shape.layerGroupId)
    ) {
      next = withoutLayerGroupMetadata(shape);
    }

    if (selectedIds.has(shape.id)) {
      return {
        ...next,
        layerGroupId: groupId,
        layerGroupName: groupName.trim() || "Group",
      };
    }

    return next;
  });
}

export function ungroupLayerGroups(
  shapes: CanvasShape[],
  groupIds: string[]
): CanvasShape[] {
  const ids = new Set(groupIds);
  if (ids.size === 0) return shapes;

  return shapes.map((shape) => {
    if (!shape.layerGroupId || !ids.has(shape.layerGroupId)) {
      return shape;
    }

    return withoutLayerGroupMetadata(shape);
  });
}

export function setLayerGroupVisibility(
  shapes: CanvasShape[],
  groupId: string,
  visible: boolean
): CanvasShape[] {
  return shapes.map((shape) =>
    shape.layerGroupId === groupId
      ? { ...shape, visible }
      : shape
  );
}

export function setLayerGroupLocked(
  shapes: CanvasShape[],
  groupId: string,
  locked: boolean
): CanvasShape[] {
  return shapes.map((shape) =>
    shape.layerGroupId === groupId
      ? { ...shape, locked }
      : shape
  );
}

export function getLayerStackEntries(
  shapes: CanvasShape[]
): LayerStackEntry[] {
  const reversed = [...shapes].reverse();
  const renderedGroups = new Set<string>();
  const entries: LayerStackEntry[] = [];

  for (const shape of reversed) {
    if (!shape.layerGroupId) {
      entries.push({ type: "shape", shape });
      continue;
    }

    if (renderedGroups.has(shape.layerGroupId)) {
      continue;
    }

    renderedGroups.add(shape.layerGroupId);

    entries.push({
      type: "group",
      groupId: shape.layerGroupId,
      groupName: shape.layerGroupName || "Group",
      members: reversed.filter(
        (member) => member.layerGroupId === shape.layerGroupId
      ),
    });
  }

  return entries;
}
