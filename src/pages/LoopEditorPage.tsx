import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  ArrowLeft,
  Play,
  Save,
  Trash2,
  Bot,
  Wrench,
  Wand2,
  GitBranch,
  RotateCcw,
  Variable,
  Settings,
} from 'lucide-react';
import { generateId } from '../lib/utils';

const nodeTypes = [
  { type: 'start', label: 'Start', icon: Play, color: '#22c55e' },
  { type: 'ai', label: 'AI', icon: Bot, color: '#3b82f6' },
  { type: 'tool', label: 'Tool', icon: Wrench, color: '#f59e0b' },
  { type: 'skill', label: 'Skill', icon: Wand2, color: '#8b5cf6' },
  { type: 'condition', label: 'Condition', icon: GitBranch, color: '#ec4899' },
  { type: 'loop', label: 'Loop', icon: RotateCcw, color: '#14b8a6' },
  { type: 'variable', label: 'Variable', icon: Variable, color: '#6366f1' },
  { type: 'end', label: 'End', icon: Settings, color: '#ef4444' },
];

const initialNodes: Node[] = [
  { id: 'start', type: 'start', position: { x: 100, y: 100 }, data: { label: 'Start' } },
  { id: 'ai-1', type: 'ai', position: { x: 300, y: 100 }, data: { label: 'AI Agent', model: 'deepseek-v4-flash' } },
  { id: 'end', type: 'end', position: { x: 500, y: 100 }, data: { label: 'End' } },
];

const initialEdges: Edge[] = [
  { id: 'e1', source: 'start', target: 'ai-1' },
  { id: 'e2', source: 'ai-1', target: 'end' },
];

export default function LoopEditorPage() {
  const navigate = useNavigate();
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);

  const onConnect = useCallback(
    (connection: Connection) => setEdges((eds) => addEdge(connection, eds)),
    [setEdges]
  );

  const addNode = (type: string) => {
    const id = `${type}-${Date.now()}`;
    const newNode: Node = {
      id,
      type,
      position: { x: 200 + Math.random() * 200, y: 200 + Math.random() * 200 },
      data: { label: type.charAt(0).toUpperCase() + type.slice(1) },
    };
    setNodes((nds) => [...nds, newNode]);
  };

  const deleteNode = (id: string) => {
    setNodes((nds) => nds.filter((n) => n.id !== id));
    setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id));
    if (selectedNode?.id === id) setSelectedNode(null);
  };

  const saveLoop = async () => {
    const loop = {
      id: generateId(),
      name: 'Untitled Loop',
      description: '',
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.type || 'default',
        position: n.position,
        data: n.data,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle || undefined,
        label: typeof e.label === 'string' ? e.label : undefined,
      })),
      variables: {},
    };
    await window.electronAPI.loop.save(loop);
  };

  const executeLoop = async () => {
    setIsExecuting(true);
    try {
      // In a real implementation, save first then execute
      await saveLoop();
      // Execute would need the saved loop id
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-background pt-8">
      {/* Header */}
      <div className="h-12 flex items-center px-4 border-b border-border gap-4">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <h1 className="text-sm font-semibold">Loop Builder</h1>
        <div className="flex-1" />
        <button
          onClick={saveLoop}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-secondary text-secondary-foreground rounded hover:bg-secondary/80 transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          Save
        </button>
        <button
          onClick={executeLoop}
          disabled={isExecuting}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          {isExecuting ? 'Running...' : 'Run'}
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Node Palette */}
        <div className="w-52 border-r border-border p-3 space-y-2 overflow-y-auto">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Nodes</div>
          {nodeTypes.map((nodeType) => (
            <button
              key={nodeType.type}
              onClick={() => addNode(nodeType.type)}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded hover:bg-accent/50 transition-colors"
            >
              <div
                className="w-6 h-6 rounded flex items-center justify-center"
                style={{ backgroundColor: `${nodeType.color}20` }}
              >
                <nodeType.icon className="w-3.5 h-3.5" style={{ color: nodeType.color }} />
              </div>
              {nodeType.label}
            </button>
          ))}
        </div>

        {/* Canvas */}
        <div className="flex-1 relative">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelectedNode(node)}
            fitView
            className="bg-background"
          >
            <Background color="#30363d" gap={16} size={1} />
            <Controls />
            <MiniMap
              className="bg-card border border-border rounded"
              maskColor="rgba(0,0,0,0.5)"
              nodeColor={(node) => {
                const nt = nodeTypes.find((t) => t.type === node.type);
                return nt?.color || '#666';
              }}
            />
          </ReactFlow>
        </div>

        {/* Properties Panel */}
        <div className="w-64 border-l border-border p-4 overflow-y-auto">
          {selectedNode ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Node Properties</h3>
                <button
                  onClick={() => deleteNode(selectedNode.id)}
                  className="p-1 rounded hover:bg-destructive/20 text-destructive transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Type</label>
                <div className="text-sm">{selectedNode.type}</div>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">ID</label>
                <div className="text-sm font-mono text-xs">{selectedNode.id}</div>
              </div>
              {selectedNode.type === 'ai' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Model</label>
                    <select
                      value={String(selectedNode.data.model || 'deepseek-v4-flash')}
                      onChange={(e) => {
                        setNodes((nds) =>
                          nds.map((n) =>
                            n.id === selectedNode.id ? { ...n, data: { ...n.data, model: e.target.value } } : n
                          )
                        );
                      }}
                      className="w-full bg-background border border-border rounded px-2 py-1 text-sm"
                    >
                      <option value="deepseek-v4-flash">DeepSeek V4 Flash</option>
                      <option value="deepseek-v4-pro">DeepSeek V4 Pro</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1">System Prompt</label>
                    <textarea
                      value={String(selectedNode.data.systemPrompt || '')}
                      onChange={(e) => {
                        setNodes((nds) =>
                          nds.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, data: { ...n.data, systemPrompt: e.target.value } }
                              : n
                          )
                        );
                      }}
                      rows={4}
                      className="w-full bg-background border border-border rounded px-2 py-1 text-sm"
                    />
                  </div>
                </>
              )}
              {selectedNode.type === 'tool' && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Tool Name</label>
                  <input
                    type="text"
                    value={String(selectedNode.data.toolName || '')}
                    onChange={(e) => {
                      setNodes((nds) =>
                        nds.map((n) =>
                          n.id === selectedNode.id ? { ...n, data: { ...n.data, toolName: e.target.value } } : n
                        )
                      );
                    }}
                    className="w-full bg-background border border-border rounded px-2 py-1 text-sm"
                  />
                </div>
              )}
              {selectedNode.type === 'condition' && (
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Expression</label>
                  <input
                    type="text"
                    value={String(selectedNode.data.expression || '')}
                    onChange={(e) => {
                      setNodes((nds) =>
                        nds.map((n) =>
                          n.id === selectedNode.id ? { ...n, data: { ...n.data, expression: e.target.value } } : n
                        )
                      );
                    }}
                    placeholder="ctx.result === 'success'"
                    className="w-full bg-background border border-border rounded px-2 py-1 text-sm"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground text-center mt-8">
              Select a node to edit its properties
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
