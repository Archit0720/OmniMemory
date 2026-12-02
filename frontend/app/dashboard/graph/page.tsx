'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
} from '@xyflow/react'

import {
  Brain,
  FileText,
  Image as ImageIcon,
  Loader2,
  Network,
  RefreshCw,
  Search,
  Share2,
  User,
  Building2,
  MapPin,
  Package,
} from 'lucide-react'

import { getMemoryGraph, rebuildMemoryGraph } from '@/lib/api'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

interface MemoryNodeData {
  kind?: string
  category?: string
  count?: number
  label: string
  memory_id: number
  summary?: string
  memory_type?: string
  source_type?: string
  status?: string
  products?: string[]
  people?: string[]
  organizations?: string[]
  locations?: string[]
  dates?: string[]
  topics?: string[]
  keywords?: string[]
}

interface FlowNodeData extends Record<string, unknown> {
  kind?: string
  category?: string
  count?: number
  label: ReactNode
  originalLabel: string
  memory_id: number
  summary?: string
  memory_type?: string
  source_type?: string
  status?: string
  products?: string[]
  people?: string[]
  organizations?: string[]
  locations?: string[]
  dates?: string[]
  topics?: string[]
  keywords?: string[]
}

interface GraphResponse {
  nodes: Array<{
    id: string
    position: {
      x: number
      y: number
    }
    data: MemoryNodeData
  }>

  edges: Array<{
    id: string
    source: string
    target: string
    label?: string
    animated?: boolean
    data?: {
      kind?: string
      confidence?: number
      shared_entities?: string
    }
  }>
}

interface EntityInfo {
  label: string
  category: string
  memories: string[]
}

const RELATION_STYLES: Record<
  string,
  { label: string; color: string }
> = {
  PERSON: { label: 'same person', color: '#8b5cf6' },
  ORGANIZATION: { label: 'same organization', color: '#0ea5e9' },
  PRODUCT: { label: 'same product', color: '#3b82f6' },
  LOCATION: { label: 'same place', color: '#10b981' },
  TOPIC: { label: 'shared topic', color: '#f59e0b' },
  KEYWORD: { label: 'shared keyword', color: '#94a3b8' },
  SIMILAR: { label: 'similar content', color: '#ec4899' },
  RELATED: { label: 'related', color: '#94a3b8' },
}

const ENTITY_STYLES: Record<
  string,
  { color: string; icon: typeof User }
> = {
  person: { color: '#8b5cf6', icon: User },
  organization: { color: '#0ea5e9', icon: Building2 },
  location: { color: '#10b981', icon: MapPin },
  product: { color: '#3b82f6', icon: Package },
}

// Small force-directed layout (repel all, pull linked nodes together).
function forceLayout(
  ids: string[],
  links: Array<[string, string, number]>
) {
  const count = ids.length
  const index = new Map(ids.map((id, i) => [id, i]))
  const radius = 160 + count * 24

  const points = ids.map((_, i) => {
    const angle = (2 * Math.PI * i) / Math.max(count, 1)
    return {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
    }
  })

  const steps = 320

  for (let step = 0; step < steps; step++) {
    const alpha = 1 - step / steps

    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = points[i].x - points[j].x
        const dy = points[i].y - points[j].y
        const dist2 = dx * dx + dy * dy + 0.01
        const dist = Math.sqrt(dist2)
        const force = Math.min(260000 / dist2, 40)

        points[i].vx += (dx / dist) * force
        points[i].vy += (dy / dist) * force
        points[j].vx -= (dx / dist) * force
        points[j].vy -= (dy / dist) * force
      }
    }

    for (const [source, target, weight] of links) {
      const a = index.get(source)
      const b = index.get(target)

      if (a === undefined || b === undefined) continue

      const dx = points[b].x - points[a].x
      const dy = points[b].y - points[a].y
      const dist = Math.sqrt(dx * dx + dy * dy) + 0.01
      const wanted = 300 - 110 * Math.min(weight, 1)
      const force = (dist - wanted) * 0.012 * (0.5 + weight)

      points[a].vx += (dx / dist) * force
      points[a].vy += (dy / dist) * force
      points[b].vx -= (dx / dist) * force
      points[b].vy -= (dy / dist) * force
    }

    for (const point of points) {
      point.vx -= point.x * 0.004
      point.vy -= point.y * 0.004
      point.x += point.vx * alpha * 0.6
      point.y += point.vy * alpha * 0.6
      point.vx *= 0.82
      point.vy *= 0.82
    }
  }

  return new Map(
    ids.map((id, i) => [
      id,
      { x: points[i].x, y: points[i].y },
    ])
  )
}

interface EdgeInspectorData {
  confidence?: number
  shared_entities?: string
  label?: string
}

function getNodeStyle(memoryType?: string) {
  const normalized = String(memoryType || '').toLowerCase()

  let color = '#94a3b8'

  if (normalized.includes('receipt')) color = '#3b82f6'
  else if (normalized.includes('warranty')) color = '#a855f7'
  else if (
    normalized.includes('lecture') ||
    normalized.includes('notes')
  )
    color = '#10b981'
  else if (normalized.includes('personal')) color = '#f59e0b'

  return {
    border: `1px solid ${color}80`,
    borderLeft: `4px solid ${color}`,
    background: 'var(--card)',
    boxShadow: `0 10px 30px ${color}22`,
  }
}

function getSourceIcon(sourceType?: string) {
  return String(sourceType || '').toLowerCase() === 'image'
    ? ImageIcon
    : FileText
}

export default function KnowledgeGraphPage() {
  const [nodes, setNodes, onNodesChange] =
    useNodesState<Node<FlowNodeData>>([])

  const [edges, setEdges, onEdgesChange] =
    useEdgesState<Edge>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [showEntities, setShowEntities] = useState(true)
  const [rebuilding, setRebuilding] = useState(false)

  const [entityInfo, setEntityInfo] =
    useState<EntityInfo | null>(null)

  const [selectedNode, setSelectedNode] =
    useState<MemoryNodeData | null>(null)

  const [edgeInfo, setEdgeInfo] =
    useState<EdgeInspectorData | null>(null)

  const loadGraph = useCallback(async () => {
    const token = localStorage.getItem('token')

    if (!token) {
      setError(
        'Your session has expired. Please log in again.'
      )
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setError('')
      setSelectedNode(null)
      setEdgeInfo(null)
      setEntityInfo(null)

      const response: GraphResponse =
        await getMemoryGraph(token)

      const layout = forceLayout(
        response.nodes.map((node) => node.id),
        response.edges.map((edge) => [
          edge.source,
          edge.target,
          Number(edge.data?.confidence ?? 0.5),
        ])
      )

      const mappedNodes: Node<FlowNodeData>[] =
        response.nodes.map((node) => {
          const position =
            layout.get(node.id) || node.position

          if (node.data.kind === 'entity') {
            const entityStyle =
              ENTITY_STYLES[node.data.category || ''] ||
              ENTITY_STYLES.person
            const EntityIcon = entityStyle.icon

            return {
              id: node.id,
              position,
              data: {
                ...node.data,
                memory_id: -1,
                originalLabel: node.data.label,
                label: (
                  <div className="flex items-center gap-2">
                    <EntityIcon
                      className="size-3.5"
                      style={{ color: entityStyle.color }}
                    />
                    <span className="text-xs font-medium text-foreground">
                      {node.data.label}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      x{node.data.count}
                    </span>
                  </div>
                ),
              },
              style: {
                width: 'auto',
                borderRadius: 999,
                padding: '6px 14px',
                background: 'var(--card)',
                border: `1px solid ${entityStyle.color}`,
                boxShadow: `0 6px 18px ${entityStyle.color}33`,
              },
            }
          }

          const Icon = getSourceIcon(
            node.data.source_type
          )

          return {
            id: node.id,
            position,

            data: {
              ...node.data,

              originalLabel:
                node.data.label || 'Untitled memory',

              label: (
                <div className="w-[220px]">
                  <div className="flex items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground/5">
                      <Icon className="size-4 text-primary" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {node.data.label ||
                          'Untitled memory'}
                      </p>

                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
                        {node.data.summary ||
                          'No summary available'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded-full bg-foreground/5 px-2.5 py-1 text-[10px] text-muted-foreground">
                      {node.data.memory_type ||
                        'Memory'}
                    </span>

                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] ${
                        node.data.status === 'READY'
                          ? 'bg-emerald-500/10 text-emerald-300'
                          : 'bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {node.data.status || 'UNKNOWN'}
                    </span>
                  </div>
                </div>
              ),
            },

            style: {
              width: 250,
              borderRadius: 18,
              padding: 16,
              color: 'var(--foreground)',
              ...getNodeStyle(
                node.data.memory_type
              ),
            },
          }
        })

      const mappedEdges: Edge[] =
        response.edges.map((edge) => {
          const isEntity = edge.data?.kind === 'entity'

          const relation =
            RELATION_STYLES[edge.label || 'RELATED'] ||
            RELATION_STYLES.RELATED

          const confidence = Number(
            edge.data?.confidence ?? 0.5
          )

          return {
            id: edge.id,
            source: edge.source,
            target: edge.target,
            label: isEntity ? undefined : relation.label,
            animated: false,
            type: 'straight',

            style: isEntity
              ? {
                  strokeWidth: 1,
                  strokeDasharray: '4 4',
                  stroke: 'var(--muted-foreground)',
                  opacity: 0.6,
                }
              : {
                  strokeWidth: 1.5 + confidence * 3,
                  stroke: relation.color,
                },

            labelStyle: {
              fontSize: 11,
              fontWeight: 600,
              fill: 'var(--foreground)',
            },

            labelBgStyle: {
              fill: 'var(--card)',
              fillOpacity: 0.9,
            },

            data: {
              ...edge.data,
              relationType: edge.label || 'RELATED',
            },
          }
        })

      setNodes(mappedNodes)
      setEdges(mappedEdges)
    } catch (graphError) {
      console.error(graphError)
      setError(
        'Failed to load your memory graph.'
      )
    } finally {
      setLoading(false)
    }
  }, [setEdges, setNodes])

  useEffect(() => {
    loadGraph()
  }, [loadGraph])

  async function handleRebuild() {
    const token = localStorage.getItem('token')

    if (!token) return

    try {
      setRebuilding(true)
      await rebuildMemoryGraph(token)
      await loadGraph()
    } catch (rebuildError) {
      console.error(rebuildError)
      setError('Failed to rebuild links.')
    } finally {
      setRebuilding(false)
    }
  }

  const memoryCount = useMemo(
    () =>
      nodes.filter((node) => node.data.kind !== 'entity')
        .length,
    [nodes]
  )

  const relationCount = useMemo(
    () =>
      edges.filter((edge) => edge.data?.kind !== 'entity')
        .length,
    [edges]
  )

  const visibleNodeIds = useMemo(() => {
    const query = search.trim().toLowerCase()

    if (!query) {
      return new Set(
        nodes.map((node) => node.id)
      )
    }

    return new Set(
      nodes
        .filter((node) => {
          const data = node.data

          const searchable = [
            data.originalLabel,
            data.memory_id,
            data.summary,
            data.memory_type,
            data.source_type,
            ...(data.products || []),
            ...(data.people || []),
            ...(data.organizations || []),
            ...(data.locations || []),
            ...(data.dates || []),
            ...(data.topics || []),
            ...(data.keywords || []),
          ]
            .join(' ')
            .toLowerCase()

          return searchable.includes(query)
        })
        .map((node) => node.id)
    )
  }, [nodes, search])

  const filteredNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        hidden:
          !visibleNodeIds.has(node.id) ||
          (!showEntities && node.data.kind === 'entity'),
      })),
    [nodes, visibleNodeIds, showEntities]
  )

  const filteredEdges = useMemo(
    () =>
      edges.map((edge) => ({
        ...edge,

        hidden:
          !visibleNodeIds.has(edge.source) ||
          !visibleNodeIds.has(edge.target) ||
          (!showEntities && edge.data?.kind === 'entity'),
      })),
    [edges, visibleNodeIds, showEntities]
  )

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Animated background */}

      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div className="absolute inset-0 bg-background" />

        <div className="omni-float-one absolute -left-40 top-10 size-[480px] rounded-full bg-blue-500/20 blur-[130px]" />

        <div className="omni-float-two absolute right-[-160px] top-[18%] size-[440px] rounded-full bg-violet-500/20 blur-[130px]" />

        <div className="omni-float-three absolute bottom-[-160px] left-[40%] size-[420px] rounded-full bg-cyan-500/15 blur-[120px]" />

        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      </div>

      <main className="relative z-10 mx-auto max-w-[1500px] px-4 py-8 lg:px-8">
        {/* Page header */}

        <section className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <Badge
              variant="secondary"
              className="rounded-full border border-primary/15 bg-primary/5 px-3 py-1"
            >
              <Network className="mr-1.5 size-3.5 text-primary" />
              Connected intelligence
            </Badge>

            <h1 className="mt-5 text-4xl font-semibold tracking-tight sm:text-5xl">
              Knowledge Graph
            </h1>

            <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">
              Explore how your memories, purchases,
              documents and extracted entities connect.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

              <input
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Filter graph..."
                className="h-11 w-full rounded-xl border border-border/70 bg-background/70 pl-10 pr-4 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary/50 focus:ring-4 focus:ring-primary/10 sm:w-72"
              />
            </div>

            <Button
              variant="outline"
              className="h-11 rounded-xl"
              onClick={loadGraph}
              disabled={loading}
            >
              <RefreshCw
                className={`mr-2 size-4 ${
                  loading ? 'animate-spin' : ''
                }`}
              />

              Refresh
            </Button>

            <Button
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => setShowEntities((v) => !v)}
            >
              <Share2 className="mr-2 size-4" />

              {showEntities ? 'Hide entities' : 'Show entities'}
            </Button>

            <Button
              variant="outline"
              className="h-11 rounded-xl"
              onClick={handleRebuild}
              disabled={loading || rebuilding}
              title="Recompute all links, including similarity between memories"
            >
              <Brain
                className={`mr-2 size-4 ${
                  rebuilding ? 'animate-pulse' : ''
                }`}
              />

              Rebuild links
            </Button>
          </div>
        </section>

        {error && (
          <div className="mb-5 rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-[1fr_330px]">
          {/* Graph */}

          <Card className="relative overflow-hidden border-border/60 bg-card/60 shadow-2xl backdrop-blur-xl">
            <CardHeader className="relative border-b border-border/60">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Brain className="size-5 text-primary" />
                    Memory network
                  </CardTitle>

                  <CardDescription className="mt-2">
                    Drag, zoom and click any node or
                    connection.
                  </CardDescription>
                </div>

                <div className="flex gap-2">
                  <Badge
                    variant="secondary"
                    className="rounded-full"
                  >
                    {memoryCount} memories
                  </Badge>

                  <Badge
                    variant="outline"
                    className="rounded-full"
                  >
                    {relationCount} links
                  </Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent className="relative h-[720px] p-0">
              {loading ? (
                <div className="flex h-full flex-col items-center justify-center">
                  <Loader2 className="size-8 animate-spin text-primary" />

                  <p className="mt-4 font-medium">
                    Building your knowledge graph...
                  </p>

                  <p className="mt-2 text-sm text-muted-foreground">
                    Loading memories and relationships.
                  </p>
                </div>
              ) : nodes.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <span className="flex size-16 items-center justify-center rounded-3xl bg-primary/10">
                    <Network className="size-7 text-primary" />
                  </span>

                  <p className="mt-5 text-lg font-semibold">
                    No memories to visualize
                  </p>

                  <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                    Upload a few memories first.
                    Related memories will appear here
                    automatically.
                  </p>
                </div>
              ) : (
                <ReactFlow
                  nodes={filteredNodes}
                  edges={filteredEdges}
                  onNodesChange={onNodesChange}
                  onEdgesChange={onEdgesChange}
                  onNodeClick={(_, node) => {
                    const flowNode =
                      node as Node<FlowNodeData>

                    if (flowNode.data.kind === 'entity') {
                      const titles = edges
                        .filter(
                          (edge) => edge.target === node.id
                        )
                        .map(
                          (edge) =>
                            nodes.find(
                              (item) =>
                                item.id === edge.source
                            )?.data.originalLabel
                        )
                        .filter(Boolean) as string[]

                      setEntityInfo({
                        label: String(
                          flowNode.data.originalLabel
                        ),
                        category: String(
                          flowNode.data.category || ''
                        ),
                        memories: titles,
                      })
                      setSelectedNode(null)
                      setEdgeInfo(null)
                      return
                    }

                    setSelectedNode(
                      responseDataFromNode(flowNode)
                    )

                    setEdgeInfo(null)
                    setEntityInfo(null)
                  }}
                  onEdgeClick={(_, edge) => {
                    setEdgeInfo({
                      confidence: Number(
                        edge.data?.confidence || 0
                      ),

                      shared_entities: String(
                        edge.data?.shared_entities || ''
                      ),

                      label:
                        RELATION_STYLES[
                          String(
                            edge.data?.relationType ||
                              'RELATED'
                          )
                        ]?.label || 'related',
                    })

                    setSelectedNode(null)
                    setEntityInfo(null)
                  }}
                  fitView
                  fitViewOptions={{
                    padding: 0.2,
                  }}
                  minZoom={0.25}
                  maxZoom={1.8}
                  proOptions={{
                    hideAttribution: true,
                  }}
                >
                  <Background
                    gap={28}
                    size={1}
                  />

                  <MiniMap
                    pannable
                    zoomable
                    nodeColor={(node) => {
                      if (node.data?.kind === 'entity') {
                        return (
                          ENTITY_STYLES[
                            String(node.data?.category)
                          ]?.color || '#94a3b8'
                        )
                      }

                      const memoryType = String(
                        node.data?.memory_type || ''
                      ).toLowerCase()

                      if (
                        memoryType.includes('receipt')
                      ) {
                        return '#3b82f6'
                      }

                      if (
                        memoryType.includes('warranty')
                      ) {
                        return '#a855f7'
                      }

                      if (
                        memoryType.includes('lecture')
                      ) {
                        return '#10b981'
                      }

                      return '#94a3b8'
                    }}
                  />

                  <Controls />
                </ReactFlow>
              )}
            </CardContent>
          </Card>

          {/* Inspector */}

          <aside className="space-y-5">
            <Card className="border-border/60 bg-card/60 shadow-xl backdrop-blur-xl">
              <CardHeader>
                <CardTitle className="text-lg">
                  Graph inspector
                </CardTitle>

                <CardDescription>
                  Select a memory or relationship.
                </CardDescription>
              </CardHeader>

              <CardContent>
                {!selectedNode && !edgeInfo && !entityInfo && (
                  <div className="rounded-2xl border border-dashed border-border/60 bg-background/40 p-6 text-center">
                    <Network className="mx-auto size-7 text-primary" />

                    <p className="mt-4 font-medium">
                      Nothing selected
                    </p>

                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      Click a node to inspect its metadata
                      or click a connection to view
                      relationship details.
                    </p>
                  </div>
                )}

                {selectedNode && (
                  <div className="space-y-5">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                        Memory
                      </p>

                      <h2 className="mt-2 text-xl font-semibold">
                        {selectedNode.label}
                      </h2>

                      <p className="mt-3 text-sm leading-6 text-muted-foreground">
                        {selectedNode.summary ||
                          'No summary available.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Badge
                        variant="secondary"
                        className="rounded-full"
                      >
                        {selectedNode.memory_type ||
                          'Memory'}
                      </Badge>

                      <Badge
                        variant="outline"
                        className="rounded-full"
                      >
                        {selectedNode.source_type ||
                          'text'}
                      </Badge>
                    </div>

                    <MetadataSection
                      title="Products"
                      items={selectedNode.products}
                    />

                    <MetadataSection
                      title="Organizations"
                      items={
                        selectedNode.organizations
                      }
                    />

                    <MetadataSection
                      title="People"
                      items={selectedNode.people}
                    />

                    <MetadataSection
                      title="Locations"
                      items={selectedNode.locations}
                    />

                    <MetadataSection
                      title="Dates"
                      items={selectedNode.dates}
                    />

                    <MetadataSection
                      title="Topics"
                      items={selectedNode.topics}
                    />

                    <MetadataSection
                      title="Keywords"
                      items={selectedNode.keywords}
                    />
                  </div>
                )}

                {entityInfo && (
                  <div className="space-y-5">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                        {entityInfo.category}
                      </p>

                      <h2 className="mt-2 text-xl font-semibold">
                        {entityInfo.label}
                      </h2>

                      <p className="mt-3 text-sm leading-6 text-muted-foreground">
                        Mentioned in{' '}
                        {entityInfo.memories.length}{' '}
                        memories.
                      </p>
                    </div>

                    <MetadataSection
                      title="Memories"
                      items={entityInfo.memories}
                    />
                  </div>
                )}

                {edgeInfo && (
                  <div className="space-y-5">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                        Relationship
                      </p>

                      <h2 className="mt-2 text-xl font-semibold">
                        {edgeInfo.label || 'RELATED'}
                      </h2>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">
                          Confidence
                        </span>

                        <span className="font-semibold">
                          {(
                            Number(
                              edgeInfo.confidence || 0
                            ) * 100
                          ).toFixed(0)}
                          %
                        </span>
                      </div>

                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: `${Math.max(
                              0,
                              Math.min(
                                Number(
                                  edgeInfo.confidence ||
                                    0
                                ) * 100,
                                100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <MetadataSection
                      title="Shared entities"
                      items={String(
                        edgeInfo.shared_entities || ''
                      )
                        .split(',')
                        .map((item) => item.trim())
                        .filter(Boolean)}
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-border/60 bg-card/60 shadow-xl backdrop-blur-xl">
              <CardContent className="p-5">
                <p className="font-medium">
                  Graph legend
                </p>

                <div className="mt-4 space-y-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Memory type (left edge)
                  </p>

                  <LegendItem label="Receipt" className="bg-blue-500" />
                  <LegendItem label="Warranty" className="bg-violet-500" />
                  <LegendItem label="Lecture notes" className="bg-emerald-500" />
                  <LegendItem label="Other memory" className="bg-slate-400" />

                  <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Link colours
                  </p>

                  <LegendItem label="Same person" className="bg-[#8b5cf6]" />
                  <LegendItem label="Same organization" className="bg-[#0ea5e9]" />
                  <LegendItem label="Same place" className="bg-[#10b981]" />
                  <LegendItem label="Shared topic" className="bg-[#f59e0b]" />
                  <LegendItem label="Similar content" className="bg-[#ec4899]" />

                  <p className="pt-2 text-xs leading-5 text-muted-foreground">
                    Rounded labels are people, organizations,
                    places or products that appear in two or
                    more memories. Thicker links mean a stronger
                    match.
                  </p>
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
      </main>
    </div>
  )
}

function responseDataFromNode(
  node: Node<FlowNodeData>
): MemoryNodeData {
  const data = node.data

  return {
    memory_id: data.memory_id,
    label:
      data.originalLabel || 'Untitled memory',
    summary: data.summary,
    memory_type: data.memory_type,
    source_type: data.source_type,
    status: data.status,
    products: data.products,
    people: data.people,
    organizations: data.organizations,
    locations: data.locations,
    dates: data.dates,
    topics: data.topics,
    keywords: data.keywords,
  }
}

function MetadataSection({
  title,
  items,
}: {
  title: string
  items?: string[]
}) {
  if (!items || items.length === 0) {
    return null
  }

  const uniqueItems = Array.from(
    new Set(items)
  )

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>

      <div className="mt-2 flex flex-wrap gap-2">
        {uniqueItems.map((item) => (
          <Badge
            key={item}
            variant="outline"
            className="rounded-full"
          >
            {item}
          </Badge>
        ))}
      </div>
    </div>
  )
}

function LegendItem({
  label,
  className,
}: {
  label: string
  className: string
}) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={`size-2.5 rounded-full ${className}`}
      />

      <span className="text-muted-foreground">
        {label}
      </span>
    </div>
  )
}