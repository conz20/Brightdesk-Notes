'use strict';

(function initialiseNotesDiagrams(root) {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAX_DIAGRAM_SOURCE_CHARS = 4000;
  const MAX_FLOWCHART_NODES = 20;
  const MAX_FLOWCHART_EDGES = 40;
  const MAX_FLOWCHART_EDGE_LABEL = 60;
  const MAX_SEQUENCE_PARTICIPANTS = 8;
  const MAX_SEQUENCE_MESSAGES = 24;
  const MAX_MINDMAP_NODES = 20;
  const MAX_MINDMAP_DEPTH = 5;
  const MAX_CLASS_DIAGRAM_CLASSES = 10;
  const MAX_CLASS_MEMBERS = 8;
  const MAX_CLASS_DIAGRAM_RELATIONSHIPS = 20;
  const MAX_ER_DIAGRAM_ENTITIES = 12;
  const MAX_ER_ENTITY_ATTRIBUTES = 8;
  const MAX_ER_DIAGRAM_RELATIONSHIPS = 20;
  const MAX_STATE_DIAGRAM_STATES = 15;
  const MAX_STATE_DIAGRAM_TRANSITIONS = 25;
  const MAX_GANTT_TASKS = 12;
  const MAX_GANTT_SECTIONS = 6;
  const MAX_GANTT_DURATION_DAYS = 366;
  const MAX_CHART_POINTS = 12;
  const MAX_CHART_VALUE = 1_000_000_000;
  const MAX_DIAGRAM_LINE_LENGTH = 120;
  const PALETTE = Object.freeze([
    '#287fa5', '#5d6fcf', '#3c9474', '#b47a35', '#a45e8c',
    '#667085', '#d16a55', '#4c8c9b', '#8b6bc7', '#6a9c58',
    '#c18a47', '#5476a8'
  ]);
  let nextSvgId = 1;

  function requiredSource(source) {
    if (typeof source !== 'string' || !source.trim()) {
      throw new Error('Diagram source is required.');
    }
    if (source.length > MAX_DIAGRAM_SOURCE_CHARS) {
      throw new Error(`Diagram source is too long. Use ${MAX_DIAGRAM_SOURCE_CHARS} characters or fewer.`);
    }
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(source)) {
      throw new Error('Diagram source contains unsupported control characters.');
    }
    return source.replace(/\r\n?/g, '\n').trim();
  }

  function parseNodeToken(token) {
    const rawToken = String(token || '').trim();
    const manualMatch = rawToken.match(/^([A-Za-z][A-Za-z0-9_]{0,11})\[\/([^\[\]\r\n]{1,80})\\\]$/);
    const match = rawToken.match(/^([A-Za-z][A-Za-z0-9_]{0,11})(?:\[\|([^|\[\]\r\n]{1,80})\|\]|\[\(([^()\r\n]{1,80})\)\]|\[\[([^\[\]\r\n]{1,80})\]\]|\[\/([^\[\]\r\n]{1,80})\/\]|\[([^\[\]\r\n]{1,80})\]|\{([^{}\r\n]{1,80})\}|\(\(([^()\r\n]{1,80})\)\))?$/);
    const match = rawToken.match(/^([A-Za-z][A-Za-z0-9_]{0,11})(?:\[\|([^|\[\]\r\n]{1,80})\|\]|\[\(([^()\r\n]{1,80})\)\]|\[\[([^\[\]\r\n]{1,80})\]\]|\[\/([^\[\]\r\n]{1,80})\/\]|\[([^\[\]\r\n]{1,80})\]|\{([^{}\r\n]{1,80})\}|\(\(([^()\r\n]{1,80})\)\))?$/);
    const id = manualMatch ? manualMatch[1] : match[1];
    const explicitLabel = Boolean(manualMatch) || match[2] !== undefined || match[3] !== undefined || match[4] !== undefined || match[5] !== undefined || match[6] !== undefined || match[7] !== undefined || match[8] !== undefined || match[9] !== undefined;
    const explicitLabel = Boolean(manualMatch) || match?.[2] !== undefined || match?.[3] !== undefined || match?.[4] !== undefined || match?.[5] !== undefined || match?.[6] !== undefined || match?.[7] !== undefined || match?.[8] !== undefined;
    const isDelay = match[7] !== undefined && /^Delay\s*:/i.test(match[7]);
    const isDelay = match?.[7] !== undefined && /^Delay\s*:/i.test(match[7]);
    const label = (manualMatch ? manualMatch[2] : isDelay ? match[7].replace(/^Delay\s*:\s*/i, '') : (match?.[2] ?? match?.[3] ?? match?.[4] ?? match?.[5] ?? match?.[6] ?? match?.[7] ?? match?.[8] ?? id)).trim();
      : (match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6] ?? match[7] ?? match[8] ?? match[9] ?? id)).trim();
    if (!label || label.length > 80) throw new Error('Flowchart node labels must contain 1 to 80 characters.');
    return {
      id,
      label,
      explicitLabel,
      explicitShape,
      shape: match[2] !== undefined ? 'subroutine' : match[3] !== undefined ? 'database' : match[4] !== undefined ? 'document' : match[5] !== undefined ? 'io' : match[7] !== undefined ? (isDelay ? 'delay' : 'decision') : match[8] !== undefined ? 'terminator' : match[9] !== undefined ? 'manual' : 'box'
      shape: manualMatch ? 'manual' : match[2] !== undefined ? 'subroutine' : match[3] !== undefined ? 'database' : match[4] !== undefined ? 'document' : match[5] !== undefined ? 'io' : match[7] !== undefined ? (isDelay ? 'delay' : 'decision') : match[8] !== undefined ? 'terminator' : 'box'
  }

  function assertAcyclic(nodes, edges) {
    const outgoing = new Map(nodes.map(node => [node.id, []]));
    edges.forEach(edge => outgoing.get(edge.from).push(edge.to));
    const visiting = new Set();
    const visited = new Set();

    function visit(id) {
      if (visiting.has(id)) throw new Error('Flowcharts cannot contain cycles in this version.');
      if (visited.has(id)) return;
      visiting.add(id);
      (outgoing.get(id) || []).forEach(visit);
      visiting.delete(id);
      visited.add(id);
    }

    nodes.forEach(node => visit(node.id));
  }

  function parseFlowchart(lines, header) {
    const direction = header[1].toUpperCase();
    const nodes = new Map();
    const explicitLabels = new Set();
    const explicitShapes = new Map();
    const edges = [];
    const edgeByKey = new Map();

    function registerNode(token) {
      const parsed = parseNodeToken(token);
      const existing = nodes.get(parsed.id);
      if (!existing) {
        const node = { id: parsed.id, label: parsed.label };
        if (parsed.shape !== 'box') node.shape = parsed.shape;
        nodes.set(parsed.id, node);
        if (parsed.explicitLabel) explicitLabels.add(parsed.id);
        if (parsed.explicitShape) explicitShapes.set(parsed.id, parsed.shape);
      } else {
        if (parsed.explicitLabel) {
          if (explicitLabels.has(parsed.id) && existing.label !== parsed.label) {
            throw new Error(`Flowchart node "${parsed.id}" has a conflicting label.`);
          }
          existing.label = parsed.label;
          explicitLabels.add(parsed.id);
        }
        if (parsed.explicitShape) {
          const previousShape = explicitShapes.get(parsed.id);
          if (previousShape && previousShape !== parsed.shape) {
            throw new Error(`Flowchart node "${parsed.id}" has a conflicting shape.`);
          }
          if (parsed.shape !== 'box') existing.shape = parsed.shape;
          else delete existing.shape;
          explicitShapes.set(parsed.id, parsed.shape);
        }
      }
      if (nodes.size > MAX_FLOWCHART_NODES) {
        throw new Error(`Flowcharts are limited to ${MAX_FLOWCHART_NODES} nodes.`);
      }
      return parsed.id;
    }

    lines.slice(1).forEach((line, index) => {
      const value = line.trim();
      if (!value || value.startsWith('%%')) return;
      if (value.length > MAX_DIAGRAM_LINE_LENGTH) {
        throw new Error(`Flowchart line ${index + 2} is too long.`);
      }
      const arrows = value.split('-->');
      if (arrows.length === 1) {
        registerNode(value);
        return;
      }
      if (arrows.length !== 2) throw new Error('Each flowchart line must contain one simple --> connection.');

      const from = registerNode(arrows[0]);
      const target = arrows[1].trim().match(/^([A-Za-z][A-Za-z0-9_]{0,11}(?:\[\|[^|\[\]\r\n]{1,80}\|\]|\[\([^\(\)\r\n]{1,80}\)\]|\[\[[^\[\]\r\n]{1,80}\]\]|[\/][^\[\]\r\n]{1,80}[\/]|\[[^\[\]\r\n]{1,80}\]|\{[^{}\r\n]{1,80}\}|\(\([^()\r\n]{1,80}\)\))?)(?:\s+:\s+(.+))?$/) || arrows[1].trim().match(/^([A-Za-z][A-Za-z0-9_]{0,11}\[\/[^\[\]\r\n]{1,80}\\\])(?:\s+:\s+(.+))?$/);
      if (!target) {
        throw new Error('Invalid flowchart connection. Use a valid node ID, ID[Label], ID[|Subroutine|], ID[/Input/output/], ID[[Document]], ID[(Database)], ID{Decision} or ID((Start/end)) or ID[/Manual operation\\], optionally followed by : connection label.');
      }
      const to = registerNode(target[1]);
      const edgeLabel = target[2] === undefined ? '' : target[2].trim();
      if (target[2] !== undefined && (!edgeLabel || edgeLabel.length > MAX_FLOWCHART_EDGE_LABEL || /[\u0000-\u001f\u007f]/.test(edgeLabel))) {
        throw new Error('Flowchart connection labels must contain 1 to ' + MAX_FLOWCHART_EDGE_LABEL + ' safe characters.');
      }

      const key = from + '\u0000' + to;
      const existingEdge = edgeByKey.get(key);
      if (existingEdge) {
        if (edgeLabel && existingEdge.label && existingEdge.label !== edgeLabel) {
          throw new Error('A flowchart connection cannot have conflicting labels.');
        }
        if (edgeLabel) existingEdge.label = edgeLabel;
      } else {
        const edge = { from, to };
        if (edgeLabel) edge.label = edgeLabel;
        edges.push(edge);
        edgeByKey.set(key, edge);
      }
      if (edges.length > MAX_FLOWCHART_EDGES) {
        throw new Error('Flowcharts are limited to ' + MAX_FLOWCHART_EDGES + ' connections.');
      }
    });

    if (nodes.size < 2 || edges.length < 1) {
      throw new Error('A flowchart needs at least two nodes and one connection.');
    }
    assertAcyclic([...nodes.values()], edges);
    return { type: 'flowchart', direction, nodes: [...nodes.values()], edges };
  }

  function parseSequenceDiagram(lines) {
    const participants = [];
    const participantSet = new Set();
    const messages = [];

    lines.slice(1).forEach((line, index) => {
      const value = line.trim();
      if (!value || value.startsWith('%%')) return;
      if (value.length > MAX_DIAGRAM_LINE_LENGTH) {
        throw new Error(`Sequence diagram line ${index + 2} is too long.`);
      }
      const match = value.match(/^([A-Za-z][A-Za-z0-9 _-]{0,30}?)\s*(-->>|->>|-->|->)\s*([A-Za-z][A-Za-z0-9 _-]{0,30}?)\s*:\s*(.{1,100})$/);
      if (!match) throw new Error('Invalid sequence message. Use Sender->>Receiver: Message.');
      const from = match[1].trim();
      const to = match[3].trim();
      const label = match[4].trim();
      if (!from || !to || !label || label.length > 100) {
        throw new Error('Sequence participants and messages must contain valid plain text.');
      }
      [from, to].forEach(name => {
        if (!participantSet.has(name)) {
          participantSet.add(name);
          participants.push(name);
          if (participants.length > MAX_SEQUENCE_PARTICIPANTS) {
            throw new Error(`Sequence diagrams are limited to ${MAX_SEQUENCE_PARTICIPANTS} participants.`);
          }
        }
      });
      messages.push({
        from,
        to,
        label,
        dashed: match[2].startsWith('--'),
        arrow: match[2].endsWith('>>')
      });
      if (messages.length > MAX_SEQUENCE_MESSAGES) {
        throw new Error(`Sequence diagrams are limited to ${MAX_SEQUENCE_MESSAGES} messages.`);
      }
    });

    if (!messages.length) throw new Error('A sequence diagram needs at least one message.');
    return { type: 'sequence', participants, messages };
  }

  function parseStateDiagram(lines) {
    const states = new Map();
    const transitions = [];
    const transitionKeys = new Set();

    function registerState(id, label = id, declared = false) {
      const existing = states.get(id);
      if (existing) {
        if (declared && existing.declared) {
          throw new Error('State "' + id + '" is declared more than once.');
        }
        if (declared) {
          existing.label = label;
          existing.declared = true;
        }
        return id;
      }
      states.set(id, { id, label, kind: 'normal', declared });
      const count = [...states.values()].filter(state => state.kind === 'normal').length;
      if (count > MAX_STATE_DIAGRAM_STATES) {
        throw new Error('State diagrams are limited to ' + MAX_STATE_DIAGRAM_STATES + ' states.');
      }
      return id;
    }

    function registerPseudo(kind) {
      const id = kind === 'initial' ? '__start' : '__final';
      if (!states.has(id)) states.set(id, { id, label: '[*]', kind, declared: true });
      return id;
    }

    lines.slice(1).forEach((line, index) => {
      const value = line.trim();
      if (!value || value.startsWith('%%')) return;
      if (value.length > MAX_DIAGRAM_LINE_LENGTH) {
        throw new Error('State diagram line ' + (index + 2) + ' is too long.');
      }

      const named = value.match(/^state\s+"([^"\r\n]{1,60})"\s+as\s+([A-Za-z][A-Za-z0-9_]{0,11})$/);
      if (named) {
        registerState(named[2], named[1].trim(), true);
        return;
      }

      const simple = value.match(/^state\s+([A-Za-z][A-Za-z0-9_]{0,11})$/);
      if (simple) {
        registerState(simple[1], simple[1], true);
        return;
      }

      const relation = value.match(/^(\[\*\]|[A-Za-z][A-Za-z0-9_]{0,11})\s*-->\s*(\[\*\]|[A-Za-z][A-Za-z0-9_]{0,11})(?:\s*:\s*(.{1,80}))?$/);
      if (!relation) {
        throw new Error('Invalid state transition. Use A --> B : label or [*] --> A.');
      }
      const from = relation[1] === '[*]' ? registerPseudo('initial') : registerState(relation[1]);
      const to = relation[2] === '[*]' ? registerPseudo('final') : registerState(relation[2]);
      if (from === to) throw new Error('A state transition must connect two different states.');
      const label = (relation[3] || '').trim();
      const key = [from, to, label].join('\u0000');
      if (transitionKeys.has(key)) throw new Error('State transition is duplicated.');
      transitionKeys.add(key);
      transitions.push({ from, to, label });
      if (transitions.length > MAX_STATE_DIAGRAM_TRANSITIONS) {
        throw new Error('State diagrams are limited to ' + MAX_STATE_DIAGRAM_TRANSITIONS + ' transitions.');
      }
    });

    const normalStates = [...states.values()].filter(state => state.kind === 'normal');
    if (!normalStates.length || !transitions.length) {
      throw new Error('A state diagram needs at least one state and one transition.');
    }
    return { type: 'state', states: [...states.values()], transitions };
  }

  function parseErDiagram(lines) {
    const entities = new Map();
    const relationships = [];
    const relationshipKeys = new Set();
    const cardinalities = new Set(['||', 'o|', '|{', 'o{']);

    lines.slice(1).forEach((line, index) => {
      const value = line.trim();
      if (!value || value.startsWith('%%')) return;
      if (value.length > MAX_DIAGRAM_LINE_LENGTH) {
        throw new Error('ER diagram line ' + (index + 2) + ' is too long.');
      }

      const declaration = value.match(/^entity\s+([A-Za-z][A-Za-z0-9_]{0,23})$/);
      if (declaration) {
        const id = declaration[1];
        if (entities.has(id)) throw new Error('ER entity "' + id + '" is declared more than once.');
        entities.set(id, { id, attributes: [] });
        if (entities.size > MAX_ER_DIAGRAM_ENTITIES) {
          throw new Error('ER diagrams are limited to ' + MAX_ER_DIAGRAM_ENTITIES + ' entities.');
        }
        return;
      }

      const relation = value.match(/^([A-Za-z][A-Za-z0-9_]{0,23})\s+(\|\||o\||\|\{|o\{)--(\|\||o\||\|\{|o\{)\s+([A-Za-z][A-Za-z0-9_]{0,23})(?:\s*:\s*(.{1,60}))?$/);
      if (relation) {
        const from = relation[1];
        const fromCardinality = relation[2];
        const toCardinality = relation[3];
        const to = relation[4];
        const label = (relation[5] || '').trim();
        if (!cardinalities.has(fromCardinality) || !cardinalities.has(toCardinality)) {
          throw new Error('ER diagram relationship cardinalities are invalid.');
        }
        if (!entities.has(from) || !entities.has(to)) {
          throw new Error('ER diagram relationships must connect declared entities.');
        }
        if (from === to) throw new Error('ER diagram relationships must connect two different entities.');
        const key = [from, fromCardinality, toCardinality, to, label].join('\u0000');
        if (relationshipKeys.has(key)) throw new Error('ER diagram relationship is duplicated.');
        relationshipKeys.add(key);
        relationships.push({ from, to, fromCardinality, toCardinality, label });
        if (relationships.length > MAX_ER_DIAGRAM_RELATIONSHIPS) {
          throw new Error('ER diagrams are limited to ' + MAX_ER_DIAGRAM_RELATIONSHIPS + ' relationships.');
        }
        return;
      }

      const attribute = value.match(/^([A-Za-z][A-Za-z0-9_]{0,23})\s*:\s*(.{1,60})$/);
      if (attribute) {
        const entity = entities.get(attribute[1]);
        if (!entity) throw new Error('ER attributes must belong to a declared entity.');
        const label = attribute[2].trim();
        if (!label || label.length > 60) throw new Error('ER attributes must contain 1 to 60 characters.');
        if (entity.attributes.some(item => item.toLocaleLowerCase() === label.toLocaleLowerCase())) {
          throw new Error('ER entity attributes must be unique.');
        }
        entity.attributes.push(label);
        if (entity.attributes.length > MAX_ER_ENTITY_ATTRIBUTES) {
          throw new Error('ER diagrams are limited to ' + MAX_ER_ENTITY_ATTRIBUTES + ' attributes per entity.');
        }
        return;
      }

      throw new Error('Invalid ER diagram line. Use entity Name, Name : attribute type, or A ||--o{ B : relationship.');
    });

    if (entities.size < 2) throw new Error('An ER diagram needs at least two declared entities.');
    return { type: 'er', entities: [...entities.values()], relationships };
  }

  function parseClassDiagram(lines) {
    const classes = new Map();
    const relationships = [];

    lines.slice(1).forEach((line, index) => {
      const value = line.trim();
      if (!value || value.startsWith('%%')) return;
      if (value.length > MAX_DIAGRAM_LINE_LENGTH) {
        throw new Error('Class diagram line ' + (index + 2) + ' is too long.');
      }

      const declaration = value.match(/^class\s+([A-Za-z][A-Za-z0-9_]{0,23})$/);
      if (declaration) {
        const id = declaration[1];
        if (classes.has(id)) throw new Error('Class "' + id + '" is declared more than once.');
        classes.set(id, { id, members: [] });
        if (classes.size > MAX_CLASS_DIAGRAM_CLASSES) {
          throw new Error('Class diagrams are limited to ' + MAX_CLASS_DIAGRAM_CLASSES + ' classes.');
        }
        return;
      }

      const member = value.match(/^([A-Za-z][A-Za-z0-9_]{0,23})\s*:\s*(.{1,80})$/);
      if (member) {
        const id = member[1];
        const klass = classes.get(id);
        if (!klass) throw new Error('Class "' + id + '" must be declared before its members.');
        const label = member[2].trim();
        if (!label || label.length > 80) throw new Error('Class members must contain 1 to 80 characters.');
        klass.members.push(label);
        if (klass.members.length > MAX_CLASS_MEMBERS) {
          throw new Error('Class diagrams are limited to ' + MAX_CLASS_MEMBERS + ' members per class.');
        }
        return;
      }

      const relation = value.match(/^([A-Za-z][A-Za-z0-9_]{0,23})\s*(-->|\.\.>|--)\s*([A-Za-z][A-Za-z0-9_]{0,23})(?:\s*:\s*(.{1,60}))?$/);
      if (relation) {
        const from = relation[1], to = relation[3];
        if (!classes.has(from) || !classes.has(to)) {
          throw new Error('Class diagram relationships must connect declared classes.');
        }
        const kind = relation[2] === '..>' ? 'dependency' : relation[2] === '--' ? 'link' : 'association';
        const label = (relation[4] || '').trim();
        relationships.push({ from, to, kind, label });
        if (relationships.length > MAX_CLASS_DIAGRAM_RELATIONSHIPS) {
          throw new Error('Class diagrams are limited to ' + MAX_CLASS_DIAGRAM_RELATIONSHIPS + ' relationships.');
        }
        return;
      }

      throw new Error('Invalid class diagram line. Use class Name, Name : member, or A --> B : relationship.');
    });

    if (classes.size < 2) throw new Error('A class diagram needs at least two declared classes.');
    return { type: 'class', classes: [...classes.values()], relationships };
  }

  function parseMindmap(lines) {
    let rootNode = null;
    let previousDepth = 0;
    let nodeCount = 0;
    let maxDepth = 0;
    const stack = [];

    lines.slice(1).forEach((line, index) => {
      if (!line.trim()) return;
      if (line.includes('\t')) throw new Error('Mind maps must use spaces for indentation, not tabs.');
      const indentation = (line.match(/^ */) || [''])[0].length;
      if (indentation % 2 !== 0) throw new Error('Mind map indentation must use two spaces per level.');
      const depth = indentation / 2;
      const label = line.slice(indentation).trim();
      if (!label || label.length > 60) throw new Error('Mind map labels must contain 1 to 60 characters.');
      if (!rootNode && depth !== 0) throw new Error('A mind map needs a root node at the first level.');
      if (rootNode && depth === 0) throw new Error('A mind map can contain only one root node.');
      if (rootNode && depth > previousDepth + 1) throw new Error('Mind map indentation cannot skip a parent level.');
      if (depth > MAX_MINDMAP_DEPTH) throw new Error(`Mind maps are limited to depth ${MAX_MINDMAP_DEPTH}.`);

      const node = { label, children: [] };
      nodeCount += 1;
      if (nodeCount > MAX_MINDMAP_NODES) {
        throw new Error(`Mind maps are limited to ${MAX_MINDMAP_NODES} nodes.`);
      }
      maxDepth = Math.max(maxDepth, depth);
      if (depth === 0) {
        rootNode = node;
        stack.length = 0;
        stack[0] = node;
      } else {
        const parent = stack[depth - 1];
        if (!parent) throw new Error('Mind map indentation does not have a parent node.');
        parent.children.push(node);
        stack.length = depth;
        stack[depth] = node;
      }
      previousDepth = depth;
    });

    if (!rootNode) throw new Error('A mind map needs a root node.');
    if (nodeCount < 2) throw new Error('A mind map needs at least two nodes.');
    return { type: 'mindmap', root: rootNode, nodeCount, maxDepth };
  }

  function parseGanttDiagram(lines, header) {
    const title = (header[1] || '').trim();
    if (title.length > 80 || /[\u0000-\u001f\u007f]/.test(title)) {
      throw new Error('Gantt titles must be 80 characters or fewer and contain no control characters.');
    }

    const sections = [];
    const sectionKeys = new Set();
    const tasks = [];
    const taskKeys = new Set();
    let currentSection = null;

    function addSection(name) {
      const label = name.trim();
      if (!label || label.length > 50 || /[\u0000-\u001f\u007f]/.test(label)) {
        throw new Error('Gantt section names must contain 1 to 50 safe characters.');
      }
      const key = label.toLocaleLowerCase();
      if (sectionKeys.has(key)) throw new Error('Gantt section "' + label + '" is duplicated.');
      sections.push(label);
      sectionKeys.add(key);
      if (sections.length > MAX_GANTT_SECTIONS) {
        throw new Error('Gantt diagrams are limited to ' + MAX_GANTT_SECTIONS + ' sections.');
      }
      currentSection = label;
    }

    function parseDate(value, role) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error('Gantt ' + role + ' must be a valid calendar date in YYYY-MM-DD format.');
      }
      const date = new Date(value + 'T00:00:00.000Z');
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new Error('Gantt ' + role + ' must be a valid calendar date.');
      }
      return date.getTime();
    }

    lines.slice(1).forEach((line, index) => {
      const value = line.trim();
      if (!value || value.startsWith('#') || value.startsWith('%%')) return;
      if (value.length > MAX_DIAGRAM_LINE_LENGTH) {
        throw new Error('Gantt line ' + (index + 2) + ' is too long.');
      }
      const section = value.match(/^section\s+(.{1,50})$/i);
      if (section) {
        addSection(section[1]);
        return;
      }
      const task = value.match(/^([^:,]{1,50})\s*:\s*(\d{4}-\d{2}-\d{2})\s*,\s*(\d{4}-\d{2}-\d{2})$/);
      if (!task) {
        throw new Error('Gantt tasks must use Task name: YYYY-MM-DD, YYYY-MM-DD.');
      }
      const name = task[1].trim();
      if (!name || name.length > 50 || /[\u0000-\u001f\u007f]/.test(name)) {
        throw new Error('Gantt task names must contain 1 to 50 safe characters.');
      }
      const key = name.toLocaleLowerCase();
      if (taskKeys.has(key)) throw new Error('Gantt task "' + name + '" is duplicated.');
      taskKeys.add(key);
      const startDate = task[2];
      const endDate = task[3];
      const startMs = parseDate(startDate, 'start date');
      const endMs = parseDate(endDate, 'end date');
      if (endMs < startMs) throw new Error('Gantt task end date must not be before its start date.');
      const durationDays = (endMs - startMs) / 86400000;
      if (durationDays > MAX_GANTT_DURATION_DAYS) {
        throw new Error('Gantt task durations must not exceed ' + MAX_GANTT_DURATION_DAYS + ' days.');
      }
      if (!currentSection) {
        if (!sectionKeys.has('tasks')) addSection('Tasks');
        else currentSection = sections.find(item => item.toLocaleLowerCase() === 'tasks');
      }
      tasks.push({ name, section: currentSection, startDate, endDate, startMs, endMs });
      if (tasks.length > MAX_GANTT_TASKS) {
        throw new Error('Gantt diagrams are limited to ' + MAX_GANTT_TASKS + ' tasks.');
      }
    });

    if (!tasks.length) throw new Error('A Gantt diagram needs at least one dated task.');
    return { type: 'gantt', title, sections, tasks };
  }

  function parseChart(lines, header) {
    const type = header[1].toLowerCase();
    const title = (header[2] || '').trim();
    if (title.length > 80 || /[\u0000-\u001f\u007f]/.test(title)) {
      throw new Error('Chart titles must be 80 characters or fewer and contain no control characters.');
    }

    const data = [];
    const labels = new Set();
    lines.slice(1).forEach((line, index) => {
      const value = line.trim();
      if (!value || value.startsWith('#')) return;
      if (value.length > MAX_DIAGRAM_LINE_LENGTH) {
        throw new Error(`Chart data line ${index + 2} is too long.`);
      }
      let match = value.match(/^"([^"\r\n]{1,50})"\s*:\s*(\d+(?:\.\d{1,3})?)$/);
      if (!match) match = value.match(/^([^:"\r\n]{1,50})\s*:\s*(\d+(?:\.\d{1,3})?)$/);
      if (!match) throw new Error('Chart rows must use Label: number or "Label": number.');
      const label = match[1].trim();
      const labelKey = label.toLocaleLowerCase();
      const numberText = match[2];
      const number = Number(numberText);
      if (!label || label.length > 50) throw new Error('Chart labels must contain 1 to 50 characters.');
      if (labels.has(labelKey)) throw new Error(`Chart label "${label}" is duplicated.`);
      if (!Number.isFinite(number) || number > MAX_CHART_VALUE) {
        throw new Error(`Chart values must be between zero and ${MAX_CHART_VALUE}.`);
      }
      if (type === 'pie' && number <= 0) {
        throw new Error('Pie chart values must be greater than zero.');
      }
      labels.add(labelKey);
      data.push({ label, value: number });
      if (data.length > MAX_CHART_POINTS) {
        throw new Error(`Charts are limited to ${MAX_CHART_POINTS} data points.`);
      }
    });

    if (data.length < 2) throw new Error('Charts need at least two data points.');
    if (type === 'pie' && data.reduce((sum, point) => sum + point.value, 0) <= 0) {
      throw new Error('Pie chart values must add up to more than zero.');
    }
    return { type, title, data };
  }

  function parseDiagramSource(source) {
    const normalised = requiredSource(source);
    const lines = normalised.split('\n');
    const header = lines[0].trim().match(/^(?:flowchart|graph)\s+(LR|TD)$/i);
    if (header) return parseFlowchart(lines, header);
    if (lines[0].trim().toLowerCase() === 'sequencediagram') return parseSequenceDiagram(lines);
    if (lines[0].trim().toLowerCase() === 'mindmap') return parseMindmap(lines);
    if (lines[0].trim().toLowerCase() === 'classdiagram') return parseClassDiagram(lines);
    if (lines[0].trim().toLowerCase() === 'erdiagram') return parseErDiagram(lines);
    if (/^statediagram(?:-v2)?$/i.test(lines[0].trim())) return parseStateDiagram(lines);
    const ganttHeader = lines[0].trim().match(/^gantt\s*:\s*(.*)$/i);
    if (ganttHeader) return parseGanttDiagram(lines, ganttHeader);

    const chartHeader = lines[0].trim().match(/^(bar|line|pie)(?:\s*:\s*(.{1,80}))?$/i);
    if (chartHeader) return parseChart(lines, chartHeader);
    throw new Error('Unsupported diagram type. Start with flowchart LR, flowchart TD, sequenceDiagram, mindmap, classDiagram, erDiagram, stateDiagram-v2, gantt:, bar:, line: or pie:.');
  }

  function svgElement(documentRef, name, attributes = {}, parent = null, text = undefined) {
    const node = documentRef.createElementNS(SVG_NS, name);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, String(value)));
    if (text !== undefined) node.textContent = String(text);
    if (parent) parent.appendChild(node);
    return node;
  }

  function addSvgTitle(svg, title, description, documentRef) {
    const id = `brightdesk-notes-diagram-${nextSvgId++}`;
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-labelledby', `${id}-title ${id}-description`);
    svgElement(documentRef, 'title', { id: `${id}-title` }, svg, title || 'Brightdesk Notes diagram');
    svgElement(documentRef, 'desc', { id: `${id}-description` }, svg, description);
  }

  function wrapLabel(value, width = 18) {
    const words = String(value).split(/\s+/);
    const lines = [];
    let current = '';
    words.forEach(originalWord => {
      let word = originalWord;
      while (word.length > width) {
        if (current) { lines.push(current); current = ''; }
        lines.push(word.slice(0, width));
        word = word.slice(width);
      }
      if (!current) current = word;
      else if ((current + ' ' + word).length <= width) current += ' ' + word;
      else { lines.push(current); current = word; }
    });
    if (current) lines.push(current);
    return lines.length > 3 ? [...lines.slice(0, 2), lines.slice(2).join(' ').slice(0, width - 1) + '…'] : lines;
  }

  function renderFlowchart(documentRef, svg, model) {
    const horizontal = model.direction === 'LR';
    const spacing = 205;
    const width = horizontal ? 175 + (model.nodes.length - 1) * spacing : 330;
    const height = horizontal ? 180 : 105 + (model.nodes.length - 1) * spacing;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));

    const defs = svgElement(documentRef, 'defs', {}, svg);
    const marker = svgElement(documentRef, 'marker', {
      id: `notes-arrow-${nextSvgId++}`, markerWidth: 9, markerHeight: 7,
      refX: 8, refY: 3.5, orient: 'auto', markerUnits: 'strokeWidth'
    }, defs);
    const markerId = marker.getAttribute('id');
    svgElement(documentRef, 'path', { d: 'M0,0 L9,3.5 L0,7 z', fill: '#667085' }, marker);

    const positions = new Map();
    model.nodes.forEach((node, index) => {
      positions.set(node.id, horizontal
        ? { x: 88 + index * spacing, y: 86 }
        : { x: 165, y: 58 + index * spacing });
    });

    model.edges.forEach(edge => {
      const from = positions.get(edge.from), to = positions.get(edge.to);
      const directionX = to.x >= from.x ? 1 : -1;
      const directionY = to.y >= from.y ? 1 : -1;
      const fromRadiusX = from.shape === 'decision' ? 78 : from.shape === 'terminator' ? 70 : from.shape === 'io' ? 52 : 64;
      const toRadiusX = to.shape === 'decision' ? 78 : to.shape === 'terminator' ? 70 : to.shape === 'io' ? 52 : 64;
      const fromRadiusY = from.shape === 'decision' ? 35 : from.shape === 'terminator' ? 28 : from.shape === 'database' ? 22 : 27;
      const toRadiusY = to.shape === 'decision' ? 35 : to.shape === 'terminator' ? 28 : to.shape === 'database' ? 22 : 27;
      const start = horizontal
        ? { x: from.x + directionX * (from.shape === 'delay' ? (directionX > 0 ? 47 : 64) : fromRadiusX), y: from.y }
        : { x: from.x, y: from.y + directionY * fromRadiusY };
      const end = horizontal
        ? { x: to.x - directionX * (to.shape === 'delay' ? (directionX > 0 ? 64 : 47) : toRadiusX), y: to.y }
        : { x: to.x, y: to.y - directionY * toRadiusY };
      svgElement(documentRef, 'path', {
        d: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
        fill: 'none', stroke: '#667085', 'stroke-width': 2, 'marker-end': `url(#${markerId})`
      }, svg);

      if (edge.label) {
        const labelLines = wrapLabel(edge.label, 12);
        const labelX = horizontal ? (start.x + end.x) / 2 : from.x + 9;
        const labelY = horizontal
          ? start.y - 8 - ((labelLines.length - 1) * 6)
          : ((start.y + end.y) / 2) - ((labelLines.length - 1) * 6);
        const labelText = svgElement(documentRef, 'text', {
          x: labelX, y: labelY, 'text-anchor': horizontal ? 'middle' : 'start',
          fill: '#344054', 'font-size': 10, 'font-family': 'system-ui, sans-serif',
          stroke: '#ffffff', 'stroke-width': 4, 'stroke-linejoin': 'round', 'paint-order': 'stroke'
        }, svg);
        labelLines.forEach((line, lineIndex) => {
          svgElement(documentRef, 'tspan', {
            x: labelX, dy: lineIndex === 0 ? 0 : 12
          }, labelText, line);
        });
      }
    });

    model.nodes.forEach((node, index) => {
      const point = positions.get(node.id);
      if (node.shape === 'delay') {
        svgElement(documentRef, 'path', {
          d: `M ${point.x - 64} ${point.y - 27} L ${point.x + 20} ${point.y - 27} A 27 27 0 0 1 ${point.x + 20} ${point.y + 27} L ${point.x - 64} ${point.y + 27} Z`,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      } else if (node.shape === 'subroutine') {
        svgElement(documentRef, 'rect', {
          x: point.x - 64, y: point.y - 27, width: 128, height: 54, rx: 2,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
        svgElement(documentRef, 'path', {
          d: `M ${point.x - 52} ${point.y - 27} L ${point.x - 52} ${point.y + 27} M ${point.x + 52} ${point.y - 27} L ${point.x + 52} ${point.y + 27}`,
          fill: 'none', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      } else if (node.shape === 'database') {
        svgElement(documentRef, 'path', {
          d: `M ${point.x - 64} ${point.y - 12} C ${point.x - 64} ${point.y - 30} ${point.x + 64} ${point.y - 30} ${point.x + 64} ${point.y - 12} L ${point.x + 64} ${point.y + 12} C ${point.x + 64} ${point.y + 30} ${point.x - 64} ${point.y + 30} ${point.x - 64} ${point.y + 12} Z`,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
        svgElement(documentRef, 'path', {
          d: `M ${point.x - 64} ${point.y - 12} C ${point.x - 64} ${point.y + 6} ${point.x + 64} ${point.y + 6} ${point.x + 64} ${point.y - 12}`,
          fill: 'none', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      } else if (node.shape === 'document') {
        svgElement(documentRef, 'path', {
          d: `M ${point.x - 64} ${point.y - 27} L ${point.x + 64} ${point.y - 27} L ${point.x + 64} ${point.y + 14} Q ${point.x + 48} ${point.y + 29} ${point.x + 32} ${point.y + 17} Q ${point.x + 16} ${point.y + 5} ${point.x} ${point.y + 17} Q ${point.x - 16} ${point.y + 29} ${point.x - 32} ${point.y + 17} Q ${point.x - 48} ${point.y + 5} ${point.x - 64} ${point.y + 17} Z`,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      } else if (node.shape === 'decision') {
        svgElement(documentRef, 'polygon', {
          points: `${point.x},${point.y - 35} ${point.x + 78},${point.y} ${point.x},${point.y + 35} ${point.x - 78},${point.y}`,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      } else if (node.shape === 'terminator') {
        svgElement(documentRef, 'ellipse', {
          cx: point.x, cy: point.y, rx: 70, ry: 28,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      } else if (node.shape === 'manual') {
        svgElement(documentRef, 'polygon', {
          points: `${point.x - 48},${point.y - 27} ${point.x + 64},${point.y - 27} ${point.x + 48},${point.y + 27} ${point.x - 64},${point.y + 27}`,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      } else if (node.shape === 'io') {
        svgElement(documentRef, 'polygon', {
          points: `${point.x - 64 + 12},${point.y - 27} ${point.x + 64},${point.y - 27} ${point.x + 64 - 12},${point.y + 27} ${point.x - 64},${point.y + 27}`,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      } else {
        svgElement(documentRef, 'rect', {
          x: point.x - 64, y: point.y - 27, width: 128, height: 54, rx: 9,
          fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
        }, svg);
      }
      const lines = wrapLabel(node.label, node.shape === 'decision' ? 12 : 17);
      const text = svgElement(documentRef, 'text', {
        x: point.x, y: point.y - ((lines.length - 1) * 7), 'text-anchor': 'middle',
        fill: '#26364d', 'font-size': 12, 'font-family': 'system-ui, sans-serif'
      }, svg);
      lines.forEach((line, lineIndex) => {
        svgElement(documentRef, 'tspan', {
          x: point.x, dy: lineIndex === 0 ? 0 : 15
        }, text, line);
      });
    });
    const nodeSummary = model.nodes.map(node => `${node.id}${node.shape === 'decision' ? ' (decision diamond)' : node.shape === 'terminator' ? ' (start/end terminator)' : node.shape === 'io' ? ' (input/output parallelogram)' : node.shape === 'document' ? ' (document)' : node.shape === 'database' ? ' (database cylinder)' : node.shape === 'subroutine' ? ' (predefined process)' : node.shape === 'delay' ? ' (delay)' : node.shape === 'manual' ? ' (manual operation)' : ''}: ${node.label}`).join('; ');
    const edgeSummary = model.edges.map(edge => `${edge.from} to ${edge.to}${edge.label ? ': ' + edge.label : ''}`).join('; ');
    addSvgTitle(svg, 'Flowchart',
      `${horizontal ? 'Left to right' : 'Top to bottom'}; nodes: ${nodeSummary}; connections: ${edgeSummary}.`, documentRef);
  }

  function renderSequenceDiagram(documentRef, svg, model) {
    const width = Math.max(360, 170 + (model.participants.length - 1) * 155);
    const rowHeight = 58;
    const top = 112;
    const height = top + model.messages.length * rowHeight + 35;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));

    const defs = svgElement(documentRef, 'defs', {}, svg);
    const marker = svgElement(documentRef, 'marker', {
      id: `notes-sequence-arrow-${nextSvgId++}`,
      markerWidth: 9, markerHeight: 7, refX: 8, refY: 3.5,
      orient: 'auto', markerUnits: 'strokeWidth'
    }, defs);
    const markerId = marker.getAttribute('id');
    svgElement(documentRef, 'path', { d: 'M0,0 L9,3.5 L0,7 z', fill: '#667085' }, marker);

    const positions = new Map();
    model.participants.forEach((name, index) => {
      const x = 85 + index * 155;
      positions.set(name, x);
      svgElement(documentRef, 'rect', {
        x: x - 54, y: 38, width: 108, height: 42, rx: 7,
        fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
      }, svg);
      const text = svgElement(documentRef, 'text', {
        x, y: 55, 'text-anchor': 'middle',
        fill: '#26364d', 'font-size': 11, 'font-family': 'system-ui, sans-serif'
      }, svg);
      wrapLabel(name, 14).slice(0, 2).forEach((line, lineIndex) => {
        svgElement(documentRef, 'tspan', {
          x, dy: lineIndex === 0 ? 0 : 13
        }, text, line);
      });
      svgElement(documentRef, 'line', {
        x1: x, y1: 80, x2: x, y2: height - 16,
        stroke: '#a7b4c2', 'stroke-width': 1.5, 'stroke-dasharray': '5 5'
      }, svg);
    });

    model.messages.forEach((message, index) => {
      const fromX = positions.get(message.from);
      const toX = positions.get(message.to);
      const y = top + index * rowHeight;
      let path;
      if (fromX === toX) {
        path = `M ${fromX + 54} ${y} L ${fromX + 76} ${y} L ${fromX + 76} ${y + 22} L ${fromX + 54} ${y + 22}`;
      } else {
        const direction = toX > fromX ? 1 : -1;
        const startX = fromX + direction * 54;
        const endX = toX - direction * 54;
        path = `M ${startX} ${y} L ${endX} ${y}`;
      }
      const attributes = {
        d: path, fill: 'none', stroke: '#667085', 'stroke-width': 2
      };
      if (message.dashed) attributes['stroke-dasharray'] = '6 4';
      if (message.arrow) attributes['marker-end'] = `url(#${markerId})`;
      svgElement(documentRef, 'path', attributes, svg);
      const labelX = fromX === toX ? fromX + 90 : (fromX + toX) / 2;
      svgElement(documentRef, 'text', {
        x: labelX, y: y - 8, 'text-anchor': 'middle',
        fill: '#405368', 'font-size': 10, 'font-family': 'system-ui, sans-serif'
      }, svg, message.label.length > 40 ? message.label.slice(0, 39) + '…' : message.label);
    });

    const messageSummary = model.messages.map(message =>
      `${message.from} to ${message.to}: ${message.label}`
    ).join('; ');
    addSvgTitle(svg, 'Sequence diagram',
      `Participants: ${model.participants.join(', ')}. Messages: ${messageSummary}.`, documentRef);
  }

  function renderGanttDiagram(documentRef, svg, model) {
    const width = 900;
    const left = 190;
    const right = 34;
    const plotWidth = width - left - right;
    const top = 72;
    const rowHeight = 34;
    const sectionHeight = 26;
    const minimumDate = Math.min(...model.tasks.map(task => task.startMs));
    const maximumDate = Math.max(...model.tasks.map(task => task.endMs));
    const totalDays = Math.max(1, (maximumDate - minimumDate) / 86400000 + 1);
    const scale = plotWidth / totalDays;
    let row = 0;
    const rowPositions = [];
    model.sections.forEach(section => {
      const sectionTasks = model.tasks.filter(task => task.section === section);
      if (!sectionTasks.length) return;
      rowPositions.push({ kind: 'section', section, y: top + row * rowHeight });
      row += 1;
      sectionTasks.forEach(task => {
        rowPositions.push({ kind: 'task', task, y: top + row * rowHeight });
        row += 1;
      });
      row += 0.25;
    });
    const height = top + row * rowHeight + 42;
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));

    if (model.title) {
      svgElement(documentRef, 'text', {
        x: width / 2, y: 30, 'text-anchor': 'middle',
        fill: '#26364d', 'font-size': 17, 'font-weight': 650,
        'font-family': 'system-ui, sans-serif'
      }, svg, model.title);
    }

    const tickCount = Math.min(6, Math.max(2, Math.ceil(totalDays / 7)));
    for (let tick = 0; tick <= tickCount; tick += 1) {
      const dayOffset = totalDays * tick / tickCount;
      const x = left + dayOffset * scale;
      svgElement(documentRef, 'line', {
        x1: x, y1: top - 17, x2: x, y2: height - 28,
        stroke: '#e5eaf0', 'stroke-width': 1
      }, svg);
      const date = new Date(minimumDate + Math.min(totalDays - 1, Math.round(dayOffset)) * 86400000);
      svgElement(documentRef, 'text', {
        x, y: top - 25, 'text-anchor': 'middle',
        fill: '#667085', 'font-size': 10, 'font-family': 'system-ui, sans-serif'
      }, svg, date.toISOString().slice(5, 10));
    }

    rowPositions.forEach((entry, index) => {
      if (entry.kind === 'section') {
        svgElement(documentRef, 'rect', {
          x: 8, y: entry.y - 14, width: width - 16, height: sectionHeight,
          rx: 4, fill: '#edf2f7'
        }, svg);
        svgElement(documentRef, 'text', {
          x: 18, y: entry.y + 3, fill: '#26364d',
          'font-size': 12, 'font-weight': 700, 'font-family': 'system-ui, sans-serif'
        }, svg, entry.section);
        return;
      }
      const task = entry.task;
      const startOffset = (task.startMs - minimumDate) / 86400000;
      const duration = (task.endMs - task.startMs) / 86400000 + 1;
      const x = left + startOffset * scale;
      const barWidth = Math.max(5, duration * scale);
      svgElement(documentRef, 'text', {
        x: 18, y: entry.y + 4, fill: '#405368',
        'font-size': 11, 'font-family': 'system-ui, sans-serif'
      }, svg, task.name);
      svgElement(documentRef, 'rect', {
        x, y: entry.y - 9, width: Math.min(plotWidth - startOffset * scale, barWidth),
        height: 18, rx: 4, fill: PALETTE[index % PALETTE.length]
      }, svg);
      svgElement(documentRef, 'text', {
        x: Math.min(width - right, x + Math.max(4, barWidth) + 6),
        y: entry.y + 4, fill: '#536579', 'font-size': 9,
        'font-family': 'system-ui, sans-serif'
      }, svg, task.startDate + ' – ' + task.endDate);
    });

    const summary = model.tasks.map(task =>
      task.name + ' in ' + task.section + ' from ' + task.startDate + ' to ' + task.endDate
    ).join('; ');
    addSvgTitle(svg, model.title || 'Gantt timeline',
      'Gantt schedule: ' + summary + '.', documentRef);
  }

  function renderStateDiagram(documentRef, svg, model) {
    const normalStates = model.states.filter(state => state.kind === 'normal');
    const columns = 3;
    const rows = Math.ceil(normalStates.length / columns);
    const width = 960;
    const height = Math.max(300, 190 + Math.max(1, rows) * 165);
    const boxWidth = 176;
    const boxHeight = 62;
    const positions = new Map();

    normalStates.forEach((state, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      positions.set(state.id, { x: 200 + column * 250, y: 125 + row * 165, state });
    });
    const firstY = positions.get(normalStates[0].id).y;
    const finalY = positions.get(normalStates[normalStates.length - 1].id).y;
    model.states.filter(state => state.kind === 'initial').forEach(state => {
      positions.set(state.id, { x: 58, y: firstY, state });
    });
    model.states.filter(state => state.kind === 'final').forEach(state => {
      positions.set(state.id, { x: width - 58, y: finalY, state });
    });

    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    const defs = svgElement(documentRef, 'defs', {}, svg);
    const marker = svgElement(documentRef, 'marker', {
      id: 'notes-state-arrow-' + nextSvgId++,
      markerWidth: 9, markerHeight: 7, refX: 8, refY: 3.5,
      orient: 'auto', markerUnits: 'strokeWidth'
    }, defs);
    const markerId = marker.getAttribute('id');
    svgElement(documentRef, 'path', { d: 'M0,0 L9,3.5 L0,7 z', fill: '#667085' }, marker);

    model.transitions.forEach((transition, index) => {
      const from = positions.get(transition.from);
      const to = positions.get(transition.to);
      if (!from || !to) return;
      let path;
      let labelX;
      let labelY;
      if (transition.from === transition.to) {
        path = 'M ' + (from.x + 48) + ' ' + (from.y - 22) +
          ' C ' + (from.x + 142) + ' ' + (from.y - 112) + ', ' +
          (from.x + 142) + ' ' + (from.y + 112) + ', ' +
          (from.x + 48) + ' ' + (from.y + 22);
        labelX = from.x + 96;
        labelY = from.y - 54;
      } else {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        let startPoint, endPoint;
        if (from.state.kind === 'initial') {
          startPoint = { x: from.x + 9, y: from.y };
        } else if (Math.abs(dx) >= Math.abs(dy)) {
          startPoint = { x: from.x + Math.sign(dx) * (boxWidth / 2), y: from.y };
        } else {
          startPoint = { x: from.x, y: from.y + Math.sign(dy) * (boxHeight / 2) };
        }
        if (to.state.kind === 'final') {
          endPoint = { x: to.x - 10, y: to.y };
        } else if (Math.abs(dx) >= Math.abs(dy)) {
          endPoint = { x: to.x - Math.sign(dx) * (boxWidth / 2), y: to.y };
        } else {
          endPoint = { x: to.x, y: to.y - Math.sign(dy) * (boxHeight / 2) };
        }
        path = 'M ' + startPoint.x + ' ' + startPoint.y + ' L ' + endPoint.x + ' ' + endPoint.y;
        labelX = (startPoint.x + endPoint.x) / 2;
        labelY = (startPoint.y + endPoint.y) / 2 - 8;
      }
      svgElement(documentRef, 'path', {
        d: path, fill: 'none', stroke: '#667085', 'stroke-width': 2,
        'marker-end': 'url(#' + markerId + ')'
      }, svg);
      if (transition.label) {
        svgElement(documentRef, 'text', {
          x: labelX, y: labelY, 'text-anchor': 'middle',
          fill: '#405368', 'font-size': 11, 'font-family': 'system-ui, sans-serif'
        }, svg, transition.label);
      }
    });

    model.states.forEach((state, index) => {
      const point = positions.get(state.id);
      if (!point) return;
      if (state.kind === 'initial') {
        svgElement(documentRef, 'circle', {
          cx: point.x, cy: point.y, r: 8, fill: '#26364d'
        }, svg);
        return;
      }
      if (state.kind === 'final') {
        svgElement(documentRef, 'circle', {
          cx: point.x, cy: point.y, r: 11, fill: 'none', stroke: '#26364d', 'stroke-width': 2
        }, svg);
        svgElement(documentRef, 'circle', {
          cx: point.x, cy: point.y, r: 6, fill: '#26364d'
        }, svg);
        return;
      }
      svgElement(documentRef, 'rect', {
        x: point.x - boxWidth / 2, y: point.y - boxHeight / 2,
        width: boxWidth, height: boxHeight, rx: 18,
        fill: '#f4f8fb', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
      }, svg);
      const lines = wrapLabel(state.label, 22);
      const text = svgElement(documentRef, 'text', {
        x: point.x, y: point.y - ((lines.length - 1) * 7),
        'text-anchor': 'middle', fill: '#26364d',
        'font-size': 12, 'font-weight': 600, 'font-family': 'system-ui, sans-serif'
      }, svg);
      lines.slice(0, 3).forEach((line, lineIndex) => {
        svgElement(documentRef, 'tspan', {
          x: point.x, dy: lineIndex === 0 ? 0 : 15
        }, text, line);
      });
    });

    const stateSummary = normalStates.map(state => state.label).join(', ');
    const transitionSummary = model.transitions.map(transition =>
      (transition.from === '__start' ? 'initial' : positions.get(transition.from)?.state.label || transition.from) +
      ' to ' +
      (transition.to === '__final' ? 'final' : positions.get(transition.to)?.state.label || transition.to) +
      (transition.label ? ': ' + transition.label : '')
    ).join('; ');
    addSvgTitle(svg, 'State transition diagram',
      'States: ' + stateSummary + '. Transitions: ' + transitionSummary + '.', documentRef);
  }

  function renderErDiagram(documentRef, svg, model) {
    const boxWidth = 210;
    const columnGap = 270;
    const top = 190;
    const width = Math.max(420, 240 + (model.entities.length - 1) * columnGap);
    const maxBoxHeight = Math.max(...model.entities.map(entity => 56 + entity.attributes.length * 22));
    const routeStartY = top + maxBoxHeight / 2 + 34;
    const height = routeStartY + model.relationships.length * 22 + 36;
    const positions = new Map();

    model.entities.forEach((entity, index) => {
      const boxHeight = 54 + entity.attributes.length * 22;
      positions.set(entity.id, {
        x: 120 + index * columnGap,
        y: top,
        boxHeight,
        entity
      });
    });

    model.relationships.forEach((relation, index) => {
      const from = positions.get(relation.from);
      const to = positions.get(relation.to);
      const routeY = routeStartY + index * 22;
      const startY = from.y + from.boxHeight / 2;
      const endY = to.y + to.boxHeight / 2;
      svgElement(documentRef, 'path', {
        d: 'M ' + from.x + ' ' + startY + ' L ' + from.x + ' ' + routeY +
          ' L ' + to.x + ' ' + routeY + ' L ' + to.x + ' ' + endY,
        fill: 'none', stroke: '#667085', 'stroke-width': 1.8
      }, svg);
      svgElement(documentRef, 'text', {
        x: from.x + (to.x - from.x) * 0.22,
        y: routeY - 7,
        'text-anchor': 'middle',
        fill: '#405368', 'font-size': 11, 'font-weight': 600,
        'font-family': 'system-ui, sans-serif'
      }, svg, relation.fromCardinality);
      svgElement(documentRef, 'text', {
        x: to.x - (to.x - from.x) * 0.22,
        y: routeY - 7,
        'text-anchor': 'middle',
        fill: '#405368', 'font-size': 11, 'font-weight': 600,
        'font-family': 'system-ui, sans-serif'
      }, svg, relation.toCardinality);
      if (relation.label) {
        svgElement(documentRef, 'text', {
          x: (from.x + to.x) / 2,
          y: routeY - 7,
          'text-anchor': 'middle',
          fill: '#536579', 'font-size': 10,
          'font-family': 'system-ui, sans-serif'
        }, svg, relation.label);
      }
    });

    model.entities.forEach((entity, index) => {
      const point = positions.get(entity.id);
      const boxTop = point.y - point.boxHeight / 2;
      svgElement(documentRef, 'rect', {
        x: point.x - boxWidth / 2,
        y: boxTop,
        width: boxWidth,
        height: point.boxHeight,
        rx: 8,
        fill: '#f7f9fc',
        stroke: PALETTE[index % PALETTE.length],
        'stroke-width': 2
      }, svg);
      svgElement(documentRef, 'text', {
        x: point.x,
        y: boxTop + 23,
        'text-anchor': 'middle',
        fill: '#26364d',
        'font-size': 13,
        'font-weight': 700,
        'font-family': 'system-ui, sans-serif'
      }, svg, entity.id);
      if (entity.attributes.length) {
        svgElement(documentRef, 'line', {
          x1: point.x - boxWidth / 2,
          y1: boxTop + 34,
          x2: point.x + boxWidth / 2,
          y2: boxTop + 34,
          stroke: '#dce4ec',
          'stroke-width': 1
        }, svg);
      }
      entity.attributes.forEach((attribute, attributeIndex) => {
        svgElement(documentRef, 'text', {
          x: point.x - boxWidth / 2 + 10,
          y: boxTop + 53 + attributeIndex * 22,
          fill: '#405368',
          'font-size': 11,
          'font-family': 'ui-monospace, SFMono-Regular, Consolas, monospace'
        }, svg, attribute.length > 26 ? attribute.slice(0, 25) + '…' : attribute);
      });
    });

    const entitySummary = model.entities.map(entity =>
      entity.id + (entity.attributes.length ? ' with ' + entity.attributes.join(', ') : '')
    ).join('; ');
    const relationSummary = model.relationships.map(relation =>
      relation.from + ' ' + relation.fromCardinality + ' to ' +
      relation.toCardinality + ' ' + relation.to +
      (relation.label ? ': ' + relation.label : '')
    ).join('; ');
    addSvgTitle(svg, 'Entity relationship diagram',
      'Entities: ' + entitySummary + '. Relationships: ' + (relationSummary || 'none specified') + '.', documentRef);
  }

  function renderClassDiagram(documentRef, svg, model) {
    const boxWidth = 220;
    const rowStep = 250;
    const positions = new Map();
    const rows = Math.ceil(model.classes.length / 2);
    const width = 700;
    const maxBoxHeight = Math.max(...model.classes.map(klass => 56 + klass.members.length * 22));
    const topMargin = Math.ceil(maxBoxHeight / 2) + 35;
    const height = Math.max(250, topMargin + (rows - 1) * rowStep + Math.ceil(maxBoxHeight / 2) + 35);

    model.classes.forEach((klass, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = column === 0 ? 170 : 530;
      const y = topMargin + row * rowStep;
      const boxHeight = 56 + klass.members.length * 22;
      positions.set(klass.id, { x, y, boxHeight, klass });
    });

    const defs = svgElement(documentRef, 'defs', {}, svg);
    const marker = svgElement(documentRef, 'marker', {
      id: `notes-class-arrow-${nextSvgId++}`,
      markerWidth: 9, markerHeight: 7, refX: 8, refY: 3.5,
      orient: 'auto', markerUnits: 'strokeWidth'
    }, defs);
    const markerId = marker.getAttribute('id');
    svgElement(documentRef, 'path', { d: 'M0,0 L9,3.5 L0,7 z', fill: '#667085' }, marker);

    model.relationships.forEach(relation => {
      const from = positions.get(relation.from), to = positions.get(relation.to);
      let start, end;
      if (Math.abs(to.x - from.x) >= Math.abs(to.y - from.y)) {
        const direction = to.x >= from.x ? 1 : -1;
        start = { x: from.x + direction * (boxWidth / 2), y: from.y };
        end = { x: to.x - direction * (boxWidth / 2), y: to.y };
      } else {
        const direction = to.y >= from.y ? 1 : -1;
        start = { x: from.x, y: from.y + direction * (from.boxHeight / 2) };
        end = { x: to.x, y: to.y - direction * (to.boxHeight / 2) };
      }
      const attributes = {
        d: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
        fill: 'none', stroke: '#667085', 'stroke-width': 2
      };
      if (relation.kind === 'dependency') attributes['stroke-dasharray'] = '6 4';
      if (relation.kind !== 'link') attributes['marker-end'] = `url(#${markerId})`;
      svgElement(documentRef, 'path', attributes, svg);
      if (relation.label) {
        svgElement(documentRef, 'text', {
          x: (start.x + end.x) / 2,
          y: (start.y + end.y) / 2 - 8,
          'text-anchor': 'middle',
          fill: '#536579', 'font-size': 10, 'font-family': 'system-ui, sans-serif'
        }, svg, relation.label);
      }
    });

    model.classes.forEach((klass, index) => {
      const point = positions.get(klass.id);
      const top = point.y - point.boxHeight / 2;
      svgElement(documentRef, 'rect', {
        x: point.x - boxWidth / 2, y: top, width: boxWidth, height: point.boxHeight,
        rx: 8, fill: '#f7f9fc', stroke: PALETTE[index % PALETTE.length], 'stroke-width': 2
      }, svg);
      svgElement(documentRef, 'text', {
        x: point.x, y: top + 22, 'text-anchor': 'middle',
        fill: '#26364d', 'font-size': 13, 'font-weight': 700,
        'font-family': 'system-ui, sans-serif'
      }, svg, klass.id);
      if (klass.members.length) {
        svgElement(documentRef, 'line', {
          x1: point.x - boxWidth / 2, y1: top + 34,
          x2: point.x + boxWidth / 2, y2: top + 34,
          stroke: '#dce4ec', 'stroke-width': 1
        }, svg);
      }
      klass.members.forEach((member, memberIndex) => {
        svgElement(documentRef, 'text', {
          x: point.x - boxWidth / 2 + 12,
          y: top + 54 + memberIndex * 22,
          fill: '#405368', 'font-size': 11,
          'font-family': 'ui-monospace, SFMono-Regular, Consolas, monospace'
        }, svg, member.length > 28 ? member.slice(0, 27) + '…' : member);
      });
    });

    const classSummary = model.classes.map(klass =>
      `${klass.id}${klass.members.length ? ` with ${klass.members.join(', ')}` : ''}`
    ).join('; ');
    const relationSummary = model.relationships.map(relation =>
      `${relation.from} ${relation.kind} ${relation.to}${relation.label ? `: ${relation.label}` : ''}`
    ).join('; ');
    addSvgTitle(svg, 'Class diagram',
      `Classes: ${classSummary}. Relationships: ${relationSummary || 'none specified'}.`, documentRef);
  }

  function mindmapBranchPaths(node, parentPath = [], output = []) {
    const current = [...parentPath, node.label];
    if (!node.children.length) output.push(current.join(' → '));
    else node.children.forEach(child => mindmapBranchPaths(child, current, output));
    return output;
  }

  function renderMindmap(documentRef, svg, model) {
    const verticalStep = 72;
    const horizontalStep = 180;
    const positions = new Map();
    let leafIndex = 0;

    function leafCount(node) {
      return node.children.length
        ? node.children.reduce((sum, child) => sum + leafCount(child), 0)
        : 1;
    }

    function assign(node, depth) {
      const children = node.children.map(child => assign(child, depth + 1));
      let y;
      if (!children.length) {
        y = 44 + leafIndex * verticalStep;
        leafIndex += 1;
      } else {
        y = children.reduce((sum, child) => sum + child.y, 0) / children.length;
      }
      const point = { x: 88 + depth * horizontalStep, y, depth };
      positions.set(node, point);
      return point;
    }

    const leaves = leafCount(model.root);
    assign(model.root, 0);
    const width = 220 + model.maxDepth * horizontalStep;
    const height = Math.max(170, 88 + leaves * verticalStep);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));

    function drawConnections(node) {
      const from = positions.get(node);
      node.children.forEach(child => {
        const to = positions.get(child);
        const startX = from.x + 62;
        const endX = to.x - 62;
        const middleX = (startX + endX) / 2;
        svgElement(documentRef, 'path', {
          d: `M ${startX} ${from.y} C ${middleX} ${from.y}, ${middleX} ${to.y}, ${endX} ${to.y}`,
          fill: 'none', stroke: '#a7b4c2', 'stroke-width': 2
        }, svg);
        drawConnections(child);
      });
    }
    drawConnections(model.root);

    function drawNodes(node, index = 0) {
      const point = positions.get(node);
      const isRoot = point.depth === 0;
      svgElement(documentRef, 'rect', {
        x: point.x - 62, y: point.y - 23, width: 124, height: 46, rx: 10,
        fill: isRoot ? '#eaf3f8' : '#f7f9fc',
        stroke: PALETTE[(point.depth + index) % PALETTE.length],
        'stroke-width': isRoot ? 2.5 : 1.7
      }, svg);
      const lines = wrapLabel(node.label, 16);
      const text = svgElement(documentRef, 'text', {
        x: point.x, y: point.y - ((lines.length - 1) * 6),
        'text-anchor': 'middle', fill: '#26364d',
        'font-size': isRoot ? 12 : 11,
        'font-weight': isRoot ? 700 : 500,
        'font-family': 'system-ui, sans-serif'
      }, svg);
      lines.slice(0, 3).forEach((line, lineIndex) => {
        svgElement(documentRef, 'tspan', {
          x: point.x, dy: lineIndex === 0 ? 0 : 13
        }, text, line);
      });
      node.children.forEach((child, childIndex) => drawNodes(child, index + childIndex + 1));
    }
    drawNodes(model.root);
    const paths = mindmapBranchPaths(model.root);
    addSvgTitle(svg, 'Mind map',
      `Root: ${model.root.label}. Branches: ${paths.join('; ')}.`, documentRef);
  }

  function renderCartesianChart(documentRef, svg, model) {
    const width = 720, height = 380;
    const left = 62, top = 62, plotWidth = 610, plotHeight = 235;
    const bottom = top + plotHeight;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));

    if (model.title) {
      svgElement(documentRef, 'text', {
        x: width / 2, y: 30, 'text-anchor': 'middle',
        fill: '#26364d', 'font-size': 17, 'font-weight': 650,
        'font-family': 'system-ui, sans-serif'
      }, svg, model.title);
    }
    const maximum = Math.max(1, ...model.data.map(point => point.value));
    for (let tick = 0; tick <= 4; tick++) {
      const y = top + (plotHeight * tick / 4);
      svgElement(documentRef, 'line', {
        x1: left, y1: y, x2: left + plotWidth, y2: y,
        stroke: tick === 4 ? '#8492a3' : '#e6ebf0', 'stroke-width': 1
      }, svg);
      const value = maximum * (4 - tick) / 4;
      svgElement(documentRef, 'text', {
        x: left - 9, y: y + 4, 'text-anchor': 'end',
        fill: '#667085', 'font-size': 10, 'font-family': 'system-ui, sans-serif'
      }, svg, Number(value.toFixed(2)).toString());
    }

    const step = plotWidth / model.data.length;
    const points = model.data.map((point, index) => ({
      x: left + step * (index + 0.5),
      y: bottom - (point.value / maximum) * plotHeight,
      ...point
    }));

    if (model.type === 'bar') {
      const barWidth = Math.min(54, step * 0.58);
      points.forEach((point, index) => {
        svgElement(documentRef, 'rect', {
          x: point.x - barWidth / 2, y: point.y,
          width: barWidth, height: Math.max(1, bottom - point.y),
          rx: 4, fill: PALETTE[index % PALETTE.length]
        }, svg);
        svgElement(documentRef, 'text', {
          x: point.x, y: Math.max(top + 12, point.y - 8), 'text-anchor': 'middle',
          fill: '#405368', 'font-size': 10, 'font-family': 'system-ui, sans-serif'
        }, svg, String(point.value));
      });
    } else {
      svgElement(documentRef, 'polyline', {
        points: points.map(point => `${point.x},${point.y}`).join(' '),
        fill: 'none', stroke: '#287fa5', 'stroke-width': 3,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }, svg);
      points.forEach(point => {
        svgElement(documentRef, 'circle', {
          cx: point.x, cy: point.y, r: 5, fill: '#fff', stroke: '#287fa5', 'stroke-width': 3
        }, svg);
        svgElement(documentRef, 'text', {
          x: point.x, y: Math.max(top + 12, point.y - 10), 'text-anchor': 'middle',
          fill: '#405368', 'font-size': 10, 'font-family': 'system-ui, sans-serif'
        }, svg, String(point.value));
      });
    }

    points.forEach(point => {
      svgElement(documentRef, 'text', {
        x: point.x, y: bottom + 22, 'text-anchor': 'middle',
        fill: '#536579', 'font-size': 11, 'font-family': 'system-ui, sans-serif'
      }, svg, point.label.length > 15 ? point.label.slice(0, 14) + '…' : point.label);
    });
    const dataSummary = model.data.map(point => `${point.label}: ${point.value}`).join('; ');
    addSvgTitle(svg, model.title || (model.type === 'bar' ? 'Bar chart' : 'Line chart'),
      `${model.type === 'bar' ? 'Bar' : 'Line'} chart data: ${dataSummary}.`, documentRef);
  }

  function polarPoint(cx, cy, radius, angle) {
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  }

  function renderPieChart(documentRef, svg, model) {
    const width = 720, height = 360, cx = 220, cy = 185, radius = 128;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    if (model.title) {
      svgElement(documentRef, 'text', {
        x: width / 2, y: 30, 'text-anchor': 'middle',
        fill: '#26364d', 'font-size': 17, 'font-weight': 650,
        'font-family': 'system-ui, sans-serif'
      }, svg, model.title);
    }

    const total = model.data.reduce((sum, point) => sum + point.value, 0);
    let angle = -Math.PI / 2;
    model.data.forEach((point, index) => {
      const nextAngle = angle + (point.value / total) * Math.PI * 2;
      const start = polarPoint(cx, cy, radius, angle);
      const end = polarPoint(cx, cy, radius, nextAngle);
      const largeArc = nextAngle - angle > Math.PI ? 1 : 0;
      const path = [
        `M ${cx} ${cy}`, `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
        `A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`, 'Z'
      ].join(' ');
      svgElement(documentRef, 'path', {
        d: path, fill: PALETTE[index % PALETTE.length],
        stroke: '#fff', 'stroke-width': 2
      }, svg);
      const legendY = 90 + index * 25;
      svgElement(documentRef, 'rect', {
        x: 420, y: legendY - 11, width: 13, height: 13, rx: 2,
        fill: PALETTE[index % PALETTE.length]
      }, svg);
      const percentage = (point.value / total * 100).toFixed(1);
      svgElement(documentRef, 'text', {
        x: 442, y: legendY, fill: '#405368', 'font-size': 12,
        'font-family': 'system-ui, sans-serif'
      }, svg, `${point.label} · ${percentage}%`);
      angle = nextAngle;
    });
    const dataSummary = model.data.map(point =>
      `${point.label}: ${point.value} (${(point.value / total * 100).toFixed(1)}%)`
    ).join('; ');
    addSvgTitle(svg, model.title || 'Pie chart', `Pie chart data: ${dataSummary}.`, documentRef);
  }

  function createDiagramSvg(documentRef, source) {
    if (!documentRef || typeof documentRef.createElementNS !== 'function') {
      throw new Error('A document is required to render a Brightdesk Notes diagram.');
    }
    const model = parseDiagramSource(source);
    const svg = documentRef.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', `notes-diagram-svg notes-diagram-${model.type}`);
    if (model.type === 'flowchart') renderFlowchart(documentRef, svg, model);
    else if (model.type === 'sequence') renderSequenceDiagram(documentRef, svg, model);
    else if (model.type === 'mindmap') renderMindmap(documentRef, svg, model);
    else if (model.type === 'class') renderClassDiagram(documentRef, svg, model);
    else if (model.type === 'er') renderErDiagram(documentRef, svg, model);
    else if (model.type === 'state') renderStateDiagram(documentRef, svg, model);
    else if (model.type === 'gantt') renderGanttDiagram(documentRef, svg, model);
    else if (model.type === 'pie') renderPieChart(documentRef, svg, model);
    else renderCartesianChart(documentRef, svg, model);
    return svg;
  }

  function renderStoredDiagrams(editor, editLabel = 'Edit source') {
    if (!editor || typeof editor.querySelectorAll !== 'function') return 0;
    const sources = [...editor.querySelectorAll('pre.notes-diagram-source[data-notes-diagram="1"]')];
    let rendered = 0;
    sources.forEach(source => {
      const previous = source.nextElementSibling;
      if (previous?.getAttribute('data-notes-diagram-render') === '1') previous.remove();
      const preview = editor.ownerDocument.createElement('div');
      preview.className = 'notes-diagram-preview';
      preview.setAttribute('data-notes-diagram-render', '1');
      preview.setAttribute('contenteditable', 'false');
      const editButton = editor.ownerDocument.createElement('button');
      editButton.type = 'button';
      editButton.className = 'notes-diagram-edit-source';
      editButton.textContent = String(editLabel || 'Edit source');
      editButton.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        if (typeof root?.BrightdeskNotesEditDiagramSource === 'function') {
          root.BrightdeskNotesEditDiagramSource(source);
        }
      });
      try {
        const svg = createDiagramSvg(editor.ownerDocument, source.textContent || '');
        preview.appendChild(svg);
      } catch (error) {
        preview.classList.add('notes-diagram-error');
        preview.setAttribute('role', 'status');
        preview.textContent = error.message || 'This diagram could not be rendered.';
      }
      preview.appendChild(editButton);
      source.parentNode.insertBefore(preview, source.nextSibling);
      rendered += 1;
    });
    return rendered;
  }

  const api = Object.freeze({
    MAX_DIAGRAM_SOURCE_CHARS,
    MAX_FLOWCHART_NODES,
    MAX_FLOWCHART_EDGES,
    MAX_SEQUENCE_PARTICIPANTS,
    MAX_SEQUENCE_MESSAGES,
    MAX_MINDMAP_NODES,
    MAX_MINDMAP_DEPTH,
    MAX_CLASS_DIAGRAM_CLASSES,
    MAX_CLASS_MEMBERS,
    MAX_CLASS_DIAGRAM_RELATIONSHIPS,
    MAX_ER_DIAGRAM_ENTITIES,
    MAX_ER_ENTITY_ATTRIBUTES,
    MAX_ER_DIAGRAM_RELATIONSHIPS,
    MAX_STATE_DIAGRAM_STATES,
    MAX_STATE_DIAGRAM_TRANSITIONS,
    MAX_GANTT_TASKS,
    MAX_GANTT_SECTIONS,
    MAX_GANTT_DURATION_DAYS,
    MAX_CHART_POINTS,
    parseDiagramSource,
    createDiagramSvg,
    renderStoredDiagrams
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BrightdeskNotesDiagrams = api;
})(typeof window !== 'undefined' ? window : globalThis);
