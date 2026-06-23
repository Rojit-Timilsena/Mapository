"use client";

import { useCallback, useMemo, useEffect } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Node,
  Edge,
  useNodesState,
  useEdgesState,
  Position,
  Handle,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { layoutGraph } from "@/lib/layout";
import type { FileNode, FileEdge } from "@/lib/types";

// ── Custom File Card Node ──
function FileCardNode({
  data,
}: {
  data: {
    label: string;
    nodeType: string;
    importCount: number;
    isEntry: boolean;
    isHot?: boolean;
    heatLevel?: number;
  };
}) {
  const isEntry = data.nodeType === "entry";

  return (
    <div
      className={`
        group relative px-4 py-3 rounded-xl border min-w-[180px] max-w-[220px]
        transition-all duration-300 cursor-pointer select-none
        ${isEntry
          ? "bg-[#1e2d4a] text-white border-[#2d4170] shadow-[0_4px_20px_rgba(30,45,74,0.25)]"
          : "bg-white text-[#1a1a1a] border-[#e8e5df] shadow-[0_1px_4px_rgba(0,0,0,0.04)]"
        }
        ${data.isHot && !isEntry ? "ring-1 ring-[#1e2d4a]/10" : ""}
        hover:shadow-[0_8px_30px_rgba(0,0,0,0.1)] hover:-translate-y-0.5
        hover:border-[#c5c1b8]
      `}
      style={
        data.heatLevel !== undefined && !isEntry
          ? {
              backgroundColor: `hsl(42, 20%, ${100 - Math.min(data.heatLevel * 15, 15)}%)`,
              borderColor: `hsl(42, 10%, ${88 - Math.min(data.heatLevel * 15, 15)}%)`,
            }
          : undefined
      }
    >
      {/* Target handle (left) */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2 !h-2 !border-0 !transition-colors"
        style={{ background: isEntry ? "#fff" : "#c5c1b8" }}
      />
      {/* Source handle (right) */}
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2 !h-2 !border-0 !transition-colors"
        style={{ background: isEntry ? "#fff" : "#c5c1b8" }}
      />

      {/* File name */}
      <div className="flex items-center gap-2 mb-1">
        <span
          className={`text-[13px] font-semibold font-mono truncate ${
            isEntry ? "text-white" : "text-[#1a1a1a]"
          }`}
        >
          {data.label}
        </span>
        {!isEntry && data.nodeType !== "other" && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#f5f3ed] text-[#5c5b57] font-mono uppercase flex-shrink-0 tracking-wide">
            {data.nodeType}
          </span>
        )}
        {isEntry && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white/[0.12] text-white/65 font-mono uppercase flex-shrink-0 tracking-wide">
            entry
          </span>
        )}
      </div>

      {/* Import count */}
      {data.importCount > 0 && (
        <div
          className={`text-[11px] font-mono ${
            isEntry ? "text-white/45" : "text-[#9b9994]"
          }`}
        >
          {data.importCount} import{data.importCount !== 1 ? "s" : ""}
        </div>
      )}
    </div>
  );
}

const nodeTypes = { fileCard: FileCardNode };

interface GraphCanvasProps {
  nodes: FileNode[];
  edges: FileEdge[];
  onNodeClick: (nodeId: string) => void;
  entryPoint?: string;
  heatData?: Record<string, number>;
  direction?: "LR" | "TB";
}

export default function GraphCanvas({
  nodes: fileNodes,
  edges: fileEdges,
  onNodeClick,
  entryPoint,
  heatData,
  direction = "LR",
}: GraphCanvasProps) {
  const maxHeat = useMemo(() => {
    if (!heatData) return 0;
    const vals = Object.values(heatData);
    return vals.length > 0 ? Math.max(...vals) : 0;
  }, [heatData]);

  const { initialNodes, initialEdges } = useMemo(() => {
    const edgeList: [string, string][] = fileEdges.map((e) => [e.source, e.target]);
    const positions = layoutGraph(
      fileNodes.map((n) => n.id),
      edgeList,
      direction
    );

    const xyNodes: Node[] = fileNodes.map((fn) => {
      const pos = positions[fn.id] || { x: 0, y: 0 };
      const heatLevel =
        heatData && maxHeat > 0 ? (heatData[fn.id] ?? 0) / maxHeat : undefined;

      return {
        id: fn.id,
        type: "fileCard",
        position: { x: pos.x, y: pos.y },
        data: {
          label: fn.label,
          nodeType: fn.type,
          importCount: fn.imports.length,
          isEntry: fn.type === "entry" || fn.id === entryPoint,
          isHot: heatLevel !== undefined && heatLevel > 0.3,
          heatLevel,
        },
      };
    });

    const xyEdges: Edge[] = fileEdges.map((e, i) => ({
      id: `e-${i}-${e.source}-${e.target}`,
      source: e.source,
      target: e.target,
      type: "smoothstep",
      animated: false,
      style: { stroke: "#c5c1b8", strokeWidth: 1.25 },
    }));

    return { initialNodes: xyNodes, initialEdges: xyEdges };
  }, [fileNodes, fileEdges, direction, entryPoint, heatData, maxHeat]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(initialNodes);
    setEdges(initialEdges);
  }, [initialNodes, initialEdges, setNodes, setEdges]);

  const onNodeClickHandler = useCallback(
    (_: React.MouseEvent, node: Node) => {
      onNodeClick(node.id);
    },
    [onNodeClick]
  );

  return (
    <div className="w-full h-full dot-grid animate-fade-in">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClickHandler}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        minZoom={0.1}
        maxZoom={2}
        defaultEdgeOptions={{
          type: "smoothstep",
          style: { stroke: "#c5c1b8", strokeWidth: 1.25 },
        }}
        proOptions={{ hideAttribution: true }}
        connectionLineStyle={{ stroke: "#1e2d4a", strokeWidth: 1.5 }}
      >
        <Background color="#d9d5cc" gap={24} size={1} />
        <Controls
          className="!bg-white !border-[#e8e5df] !rounded-xl !overflow-hidden !shadow-[0_2px_12px_rgba(0,0,0,0.06)]"
          position="bottom-right"
        />
        <MiniMap
          position="bottom-right"
          className="!rounded-xl !border-[#e8e5df] !shadow-[0_2px_12px_rgba(0,0,0,0.06)]"
          nodeColor={(n) => {
            if (n.data?.nodeType === "entry") return "#1e2d4a";
            return "#ffffff";
          }}
          maskColor="rgba(250, 249, 246, 0.75)"
        />
      </ReactFlow>
    </div>
  );
}
