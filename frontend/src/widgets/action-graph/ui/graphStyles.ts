import type { StylesheetJson } from 'cytoscape'
import type { GraphPalette } from './useGraphPalette'

/** Keeps citation lines, hub emphasis, pinned chain context, list hover and active cursor visually independent. */
export function createGraphStyles(palette: GraphPalette): StylesheetJson {
  return [
    {
      selector: 'node',
      style: {
        width: 38,
        height: 38,
        'background-color': palette.surface,
        'border-color': palette.blue,
        'border-width': 1.5,
        'overlay-opacity': 0,
      },
    },
    {
      selector: 'node.hub',
      style: {
        width: 44,
        height: 44,
        'border-color': palette.blue,
        'border-width': 2.25,
        'underlay-color': palette.blue,
        'underlay-opacity': 0.1,
        'underlay-padding': 4,
        'underlay-shape': 'ellipse',
      },
    },
    { selector: 'node.main', style: { 'background-color': palette.soft, 'border-color': palette.blue, 'border-width': 2 } },
    { selector: 'node.context', style: { 'background-color': palette.surface, 'border-color': palette.blue, 'border-width': 1.75 } },
    {
      selector: 'edge',
      style: {
        width: 1.8,
        'line-style': 'dashed',
        'line-dash-pattern': [5, 4],
        'line-color': palette.blue,
        'target-arrow-color': palette.blue,
        'target-arrow-shape': 'triangle',
        'arrow-scale': 1.25,
        'target-distance-from-node': 2,
        'curve-style': 'bezier',
        'control-point-step-size': 48,
        'overlay-opacity': 0,
      },
    },
    { selector: 'edge.main', style: { width: 2.4, 'line-color': palette.blue, 'target-arrow-color': palette.blue } },
    { selector: 'edge.context', style: { width: 1.8, 'line-color': palette.blue, 'target-arrow-color': palette.blue } },
    { selector: 'edge.incorporated', style: { 'curve-style': 'unbundled-bezier', 'control-point-distances': [45], 'control-point-weights': [0.5] } },
    { selector: 'node.outside', style: { opacity: 0.36 } },
    { selector: 'edge.outside', style: { opacity: 0.22 } },
    { selector: 'edge.related', style: { width: 2.6, 'line-color': palette.signal, 'target-arrow-color': palette.signal, 'arrow-scale': 1.3, opacity: 1 } },
    { selector: 'node.source', style: { 'border-width': 2.5, 'border-color': palette.blue, opacity: 1 } },
    { selector: 'node.downstream', style: { 'border-width': 2.25, 'border-color': palette.signal, opacity: 1 } },
    { selector: 'edge.inspected', style: { width: 3, 'arrow-scale': 1.35, opacity: 1 } },
    {
      selector: 'node.list-hovered',
      style: {
        'border-width': 3,
        'border-color': palette.signal,
        'underlay-color': palette.signal,
        'underlay-opacity': 0.18,
        'underlay-padding': 6,
        'underlay-shape': 'ellipse',
        opacity: 1,
      },
    },
    { selector: 'edge.active', style: { width: 3.6, 'line-color': palette.signal, 'target-arrow-color': palette.signal, opacity: 1, 'arrow-scale': 1.4 } },
    {
      selector: 'node.active',
      style: {
        'border-width': 3.5,
        'border-color': palette.signal,
        'underlay-color': palette.signal,
        'underlay-opacity': 0.22,
        'underlay-padding': 7,
        'underlay-shape': 'ellipse',
        opacity: 1,
      },
    },
  ]
}
