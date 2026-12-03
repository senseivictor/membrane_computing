import { useEffect, useState } from 'react';
import { createInitialSimulation } from '../simulation/runSimulation';

const simulation = createInitialSimulation();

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

export default function JsonStepViewer() {
  const [selection, setSelection] = useState<any>(null);

  return (
    <main className="json-page">
      <section className="division-tree-section">
        <h1 className="initial-cell-title">Celula inițială</h1>
        <CellTree onSelect={setSelection} />
      </section>
      {selection && <CellModal selection={selection} onClose={() => setSelection(null)} />}
    </main>
  );
}

function CellTree({ onSelect }: { onSelect: (selection: any) => void }) {
  const initialCell = snapshotChildren(simulation.tree)[0];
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

function CellModal({ selection, onClose }: any) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const cell = findCell(simulation.tree, selection.cellId);

  return (
    <div className="cell-modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <section className="cell-modal" role="dialog" aria-modal="true" aria-labelledby="cellModalTitle">
        <header className="cell-modal-header">
          <h2 id="cellModalTitle">C_{selection.cellNumber}</h2>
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

function CellDetails({ cell, cellNumber }: any) {
  const [showProperties, setShowProperties] = useState(false);
  const isObjectCell = cell.id.startsWith('Cell_') && !cell.id.startsWith('Cell_gen') && cell.id !== 'Cell_skin';
  const objectTitle = isObjectCell ? cell.id.replace(/^Cell_/, '') : null;
  const hasProperties = isObjectCell && Object.keys(snapshotTokens(cell)).length > 0;

  return (
    <div className={`modal-cell${isObjectCell ? ' modal-object-cell' : ''}`}>
      {hasProperties ? (
        <button className="modal-cell-title modal-cell-title-button"
          onClick={() => setShowProperties(value => !value)} aria-expanded={showProperties}>
          <strong>{`C_${objectTitle}`}</strong>
        </button>
      ) : (
        <div className="modal-cell-title"><strong>{isObjectCell ? `C_${objectTitle}` : `C_${cellNumber}`}</strong></div>
      )}
      <CellContents cell={cell} objectCell={isObjectCell} showProperties={showProperties} />
    </div>
  );
}

function CellContents({ cell, className = '', objectCell = false, showProperties = false }: any) {
  const useColumns = className.includes('modal-root-content');
  return (
    <div className={`modal-cell-content ${className}${useColumns ? ' modal-cell-columns' : ''}`}>
      <div className="modal-object-column">
        {snapshotChildren(cell).map((child: any, index: number) => (
          <CellDetails cell={child} cellNumber={index + 1} key={`${child.id}-${index}`} />
        ))}
      </div>
      <div className="modal-token-column">
        <TokenList objects={snapshotTokens(cell)} objectCell={objectCell} showProperties={showProperties} />
      </div>
    </div>
  );
}

function TokenList({ objects, objectCell = false, showProperties = false }: {
  objects: Record<string, any>;
  objectCell?: boolean;
  showProperties?: boolean;
}) {
  if (objectCell) return <ObjectProperties objects={objects} showProperties={showProperties} />;

  return (
    <div className="modal-token-list">
      {Object.entries(objects).map(([name, value]) => (
        <TokenEntry name={name} value={value} key={name} />
      ))}
    </div>
  );
}

function ObjectProperties({ objects, showProperties }: { objects: Record<string, any>; showProperties: boolean }) {
  if (!showProperties) return null;

  return (
    <div className="modal-object-properties modal-indented-properties">
      {Object.entries(objects).map(([name, value]) => (
        <PropertyValue key={name} name={name} value={value} />
      ))}
    </div>
  );
}

function PropertyValue({ name, value, depth = 0 }: { name: string; value: any; depth?: number }) {
  if (value && typeof value === 'object') {
    const isInstance = typeof value.id === 'string';
    const properties = Object.entries(value).filter(([key]) => !['id', 'alive', 'objects'].includes(key));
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
  const properties = value && typeof value === 'object' && value.id
    ? Object.fromEntries(Object.entries(value).filter(([key]) => !['id', 'alive', 'objects'].includes(key)))
    : value;

  if (name === 'E_div_count') {
    const sites = Object.entries(properties || {}).filter(([property]) => property.startsWith('binding_site_'));
    return (
      <div className="modal-token-box">
        <strong>E_div_count</strong>
        <div className="modal-extra-properties modal-indented-properties">
          {sites.map(([property, propertyValue]) => (
            <div className="modal-property" key={property}>{property}: {String(propertyValue)}</div>
          ))}
        </div>
      </div>
    );
  }

  const tokenName = name.startsWith('E_') || name.startsWith('T_') ? <strong>{name}</strong> : name;
  return (
    <div className="modal-token-box">
      <div>{tokenName}</div>
      <div className="modal-extra-properties modal-indented-properties">
        {Object.entries(properties || {}).map(([property, propertyValue]) => (
          <PropertyValue key={property} name={property} value={propertyValue} />
        ))}
      </div>
    </div>
  );
}
