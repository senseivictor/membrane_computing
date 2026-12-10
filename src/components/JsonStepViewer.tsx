import { useEffect, useState } from 'react';
import { createInitialSimulation } from '../simulation/runSimulation';
import { snapshotTree } from '../simulation/membraneTree';

function isSnapshotMembrane(value: any): boolean {
  return Boolean(value && typeof value === 'object' && typeof value.id === 'string' &&
    value.id.startsWith('Cell_') && value.objects && typeof value.objects === 'object');
}

function snapshotChildren(cell: any): any[] {
  return Object.values(cell?.objects || {}).filter(isSnapshotMembrane);
}

function snapshotTokens(cell: any): Record<string, any> {
  return Object.fromEntries(Object.entries(cell?.objects || {}).filter(([id, value]) =>
    !isSnapshotMembrane(value) && !id.startsWith('Choice_')
  ));
}

function isHiddenProperty(property: string) {
  return property === 'id' || property === 'alive' || property === 'objects' || property === 'binding_site';
}

function displayProperties(value: Record<string, any>): [string, any][] {
  const entries = Object.entries(value).filter(([property, propertyValue]) =>
    !isHiddenProperty(property) &&
    !(/^binding_site_\d+$/.test(property) && propertyValue && typeof propertyValue === 'object' && propertyValue.hidden === true)
  );
  const sites = Array.isArray(value.binding_site)
    ? value.binding_site
    : value.binding_site && typeof value.binding_site === 'object'
      ? Object.values(value.binding_site)
      : [];
  let siteNumber = 1;
  const siteDetails = new Map<string, { type: any; name: any }>();

  for (const site of sites) {
    for (let index = 0; index < (site.quantity || 0); index++) {
      siteDetails.set(`binding_site_${siteNumber++}`, { type: site.type, name: site.name });
    }
  }

  return entries.map(([property, propertyValue]) => {
    const details = siteDetails.get(property);
    return details
      ? [property, propertyValue && typeof propertyValue === 'object' && 'bound' in propertyValue
          ? propertyValue
          : { ...details, bound: propertyValue }]
      : [property, propertyValue];
  });
}

export default function JsonStepViewer() {
  const [simulation, setSimulation] = useState(() => createInitialSimulation());
  const [selection, setSelection] = useState<any>(null);
  const [tree, setTree] = useState(() => simulation.tree);

  function bindAll() {
    bindTokensRecursively(simulation.skin);
    setTree(snapshotTree(simulation.skin));
  }

  function unbindAll() {
    const resetSimulation = createInitialSimulation();
    setSimulation(resetSimulation);
    setTree(resetSimulation.tree);
  }

  return (
    <main className="json-page">
      <section className="division-tree-section">
        <h1 className="initial-cell-title">Celula inițială</h1>
        <CellTree tree={tree} onSelect={setSelection} />
      </section>
      {selection && <CellModal selection={selection} tree={tree} onBindAll={bindAll} onUnbindAll={unbindAll}
        onClose={() => setSelection(null)} />}
    </main>
  );
}

function CellTree({ tree, onSelect }: { tree: any; onSelect: (selection: any) => void }) {
  const initialCell = snapshotChildren(tree)[0];
  if (!initialCell) return null;

  return (
    <div className="division-tree">
      <ul>
        <li>
          <button className="division-tree-cell" onClick={() => onSelect({ cellId: initialCell.id, cellNumber: 1 })}>
            C_1
          </button>
        </li>
      </ul>
    </div>
  );
}

function CellModal({ selection, tree, onBindAll, onUnbindAll, onClose }: any) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const cell = findCell(tree, selection.cellId);

  return (
    <div className="cell-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <section className="cell-modal" role="dialog" aria-modal="true" aria-labelledby="cellModalTitle">
        <header className="cell-modal-header">
          <h2 id="cellModalTitle">C_{selection.cellNumber}</h2>
          <div className="cell-modal-actions">
            <button className="sandbox-bind-button" onClick={onBindAll}>Bind all</button>
            <button className="sandbox-bind-button" onClick={onUnbindAll}>Unbind all</button>
          </div>
          <button className="cell-modal-close" onClick={onClose} aria-label="Închide">×</button>
        </header>
        <div className="cell-modal-content">
          {cell && <CellContents cell={cell} className="modal-root-content" />}
        </div>
      </section>
    </div>
  );
}

function findCell(tree: any, id: string): any {
  if (!tree) return null;
  if (tree.id === id) return tree;
  for (const child of snapshotChildren(tree)) {
    const match = findCell(child, id);
    if (match) return match;
  }
  return null;
}

function bindTokensRecursively(cell: any) {
  const objects = Object.values(cell.objects || {}) as any[];
  for (const object of objects) {
    if (typeof object.findAndBind === 'function') object.findAndBind(objects);
  }
  for (const object of objects) {
    if (object.objects) bindTokensRecursively(object);
  }
}

function CellDetails({ cell, cellNumber }: any) {
  const isObjectCell = cell.id.startsWith('Cell_') && !cell.id.startsWith('Cell_gen') && cell.id !== 'Cell_skin';
  const objectTitle = isObjectCell ? cell.id.replace(/^Cell_/, '') : null;

  return (
    <div className={`modal-cell${isObjectCell ? ' modal-object-cell' : ''}`}>
      <div className="modal-cell-title"><strong>{isObjectCell ? `C_${objectTitle}` : `C_${cellNumber}`}</strong></div>
      <div className="modal-extra-properties modal-indented-properties">
        {displayProperties(cell).map(([property, value]) => (
          <PropertyValue key={property} name={property} value={value} />
        ))}
      </div>
      <CellContents cell={cell} />
    </div>
  );
}

function CellContents({ cell, className = '' }: any) {
  const useColumns = className.includes('modal-root-content');
  return (
    <div className={`modal-cell-content ${className}${useColumns ? ' modal-cell-columns' : ''}`}>
      <div className="modal-object-column">
        {snapshotChildren(cell).map((child: any, index: number) => (
          <CellDetails cell={child} cellNumber={index + 1} key={`${child.id}-${index}`} />
        ))}
      </div>
      <div className="modal-token-column">
        <TokenList objects={snapshotTokens(cell)} />
      </div>
    </div>
  );
}

function TokenList({ objects }: {
  objects: Record<string, any>;
}) {
  return (
    <div className="modal-token-list">
      {Object.entries(objects).map(([name, value]) => (
        <TokenEntry name={name} value={value} key={name} />
      ))}
    </div>
  );
}

function PropertyValue({ name, value, depth = 0 }: { name: string; value: any; depth?: number }) {
  if (typeof value === 'function') {
    return <div className={`modal-property${depth ? ' modal-property-nested' : ''}`}>{name}: {value.name || 'function'}</div>;
  }

  if (value && typeof value === 'object') {
    const isInstance = typeof value.id === 'string';
    const properties = displayProperties(value);
    return (
      <div className={depth ? 'modal-property-nested' : undefined}>
        <div className="modal-property">{isInstance ? <strong>{name}</strong> : `${name}:`}</div>
        {properties.map(([property, propertyValue]) => (
          <PropertyValue key={`${name}.${property}`} name={property} value={propertyValue} depth={depth + 1} />
        ))}
      </div>
    );
  }

  return <div className={`modal-property${depth ? ' modal-property-nested' : ''}`}>{name}: {String(value)}</div>;
}

function TokenEntry({ name, value }: { name: string; value: any }) {
  const tokenName = name.startsWith('E_') || name.startsWith('T_') ? <strong>{name}</strong> : name;
  return (
    <div className="modal-token-box">
      <div>{tokenName}</div>
      <div className="modal-extra-properties modal-indented-properties">
        {(value && typeof value === 'object' ? displayProperties(value) : []).map(([property, propertyValue]) => (
          <PropertyValue key={property} name={property} value={propertyValue} />
        ))}
      </div>
    </div>
  );
}
