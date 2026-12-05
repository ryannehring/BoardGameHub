import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Box, ChevronLeft, ChevronRight, Download, ExternalLink, Search, X } from 'lucide-react';
import { workshopMediaUrl } from '../workshopArt';
import { filterWorkshopItems, type WorkshopItem } from '../workshopCollection';
import './workshopCollection.css';

const pageSize = 24;
let cachedItems: WorkshopItem[] | undefined;

function fileKindLabel(item: WorkshopItem) {
  if (item.category === 'Spirit panels') return item.kind === 'Reverse image' ? 'Lore and setup' : 'Growth and powers';
  return item.kind;
}

export function WorkshopCollection({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const resultsPanel = useRef<HTMLDivElement>(null);
  const lastItemButton = useRef<HTMLButtonElement | null>(null);
  const [items, setItems] = useState(cachedItems);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [set, chooseSet] = useState('');
  const [page, setPage] = useState(0);
  const [selected, selectItem] = useState<WorkshopItem | null>(null);

  useEffect(() => {
    const el = dialog.current;
    const opener = document.activeElement;
    el?.showModal();
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      el?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (cachedItems) {
      setItems(cachedItems);
      return;
    }
    const controller = new AbortController();
    setFailed(false);
    fetch(workshopMediaUrl('catalog', 'json'), { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(String(response.status));
        const data: WorkshopItem[] = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid collection');
        if (controller.signal.aborted) return;
        cachedItems = data;
        setItems(data);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);

  const options = useMemo(() => ({
    categories: Array.from(new Set(items?.map(item => item.category))).sort(),
    sets: Array.from(new Set(items?.flatMap(item => item.sets))).sort(),
  }), [items]);
  const matches = useMemo(() => filterWorkshopItems(items ?? [], query, category, set), [items, query, category, set]);
  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  const first = page * pageSize;

  useEffect(() => {
    if (resultsPanel.current) resultsPanel.current.scrollTop = 0;
  }, [page, query, category, set]);

  useEffect(() => {
    if (selected) backButton.current?.focus({ preventScroll: true });
    else lastItemButton.current?.focus({ preventScroll: true });
  }, [selected]);

  function resetFilters() {
    setQuery('');
    setCategory('');
    chooseSet('');
    setPage(0);
  }

  const assetUrl = selected ? workshopMediaUrl(selected.id, selected.format) : '';
  const downloadableName = selected ? selected.name.replace(/[\\/:*?"<>|]/g, '-') + '.' + selected.format : '';

  return (
    <dialog
      ref={dialog}
      className="si-workshop"
      aria-labelledby="workshop-heading"
      onCancel={event => {
        event.preventDefault();
        if (selected) selectItem(null);
        else onClose();
      }}
      onClick={event => {
        if (event.target !== dialog.current) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
      }}
    >
      <div className="si-workshop__shell">
        <header className="si-workshop__header">
          <div>
            <h2 id="workshop-heading">Workshop collection</h2>
            <p>Spirit Island by MJ &amp; iakona · v4.7.0</p>
          </div>
          <button ref={closeButton} type="button" className="si-workshop__icon" aria-label="Close Workshop collection" onClick={onClose}>
            <X size={21} aria-hidden="true" />
          </button>
        </header>

        <div className="si-workshop__browse" hidden={Boolean(selected)}>
          <div className="si-workshop__filters">
            <label className="si-workshop__search">
              <span>Search</span>
              <span className="si-workshop__input">
                <Search size={17} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  placeholder="Name, spirit, or piece"
                  onChange={event => { setQuery(event.target.value); setPage(0); }}
                />
              </span>
            </label>
            <div className="si-workshop__field">
              <label htmlFor="si-workshop-category">Category</label>
              <select id="si-workshop-category" value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}>
                <option value="">All categories</option>
                {options.categories.map(name => <option key={name}>{name}</option>)}
              </select>
            </div>
            <div className="si-workshop__field">
              <label htmlFor="si-workshop-set">Game set</label>
              <select id="si-workshop-set" value={set} onChange={event => { chooseSet(event.target.value); setPage(0); }}>
                <option value="">All sets</option>
                {options.sets.map(name => <option key={name}>{name}</option>)}
              </select>
            </div>
          </div>

          {failed ? (
            <div className="si-workshop__notice" role="alert">
              <p>The collection could not be loaded.</p>
              <button type="button" className="si-workshop__action" onClick={() => setAttempt(n => n + 1)}>Try again</button>
            </div>
          ) : !items ? (
            <p className="si-workshop__notice" role="status">Loading the collection…</p>
          ) : matches.length === 0 ? (
            <div className="si-workshop__notice" role="status">
              <p>No files match these filters.</p>
              <button type="button" className="si-workshop__action" onClick={resetFilters}>Clear filters</button>
            </div>
          ) : (
            <>
              <div className="si-workshop__range" role="status" aria-live="polite">
                {first + 1}–{Math.min(first + pageSize, matches.length)} of {matches.length.toLocaleString('en-US')} files
              </div>
              <div className="si-workshop__results" ref={resultsPanel}>
                <ul className="si-workshop__grid">
                  {matches.slice(first, first + pageSize).map(item => (
                    <li key={item.id}>
                      <button type="button" className="si-workshop__item" onClick={event => {
                        lastItemButton.current = event.currentTarget;
                        selectItem(item);
                      }}>
                        <span className="si-workshop__thumb">
                          {item.format === 'unity3d'
                            ? <Box size={35} strokeWidth={1.2} aria-hidden="true" />
                            : <img src={workshopMediaUrl('thumbs/' + item.id)} loading="lazy" decoding="async" alt="" />}
                        </span>
                        <span className="si-workshop__name">{item.name}</span>
                        <span className="si-workshop__kind">{fileKindLabel(item)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {pageCount > 1 && (
                <nav className="si-workshop__pages" aria-label="Collection pages">
                  <button type="button" className="si-workshop__icon" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(n => n - 1)}>
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <span>Page {page + 1} of {pageCount}</span>
                  <button type="button" className="si-workshop__icon" aria-label="Next page" disabled={page + 1 >= pageCount} onClick={() => setPage(n => n + 1)}>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </nav>
              )}
            </>
          )}
        </div>

        {selected && (
          <div className="si-workshop__detail">
            <button ref={backButton} type="button" className="si-workshop__back" onClick={() => selectItem(null)}>
              <ArrowLeft size={16} aria-hidden="true" /> Back to collection
            </button>
            <div className="si-workshop__detail-scroll">
              <div className="si-workshop__preview">
                {selected.format === 'unity3d'
                  ? <Box size={88} strokeWidth={1} aria-hidden="true" />
                  : <img src={selected.format === 'webp' ? assetUrl : workshopMediaUrl('previews/' + selected.id)} alt={selected.name} />}
              </div>
              <div className="si-workshop__caption">
                <h3>{selected.name}</h3>
                <p>{fileKindLabel(selected)} · {selected.format.toUpperCase()}</p>
                <p>{selected.sets.join(' · ')}</p>
                <div className="si-workshop__actions">
                  {(selected.format === 'pdf' || selected.format === 'webp') && (
                    <a href={assetUrl} target="_blank" rel="noopener noreferrer" className="si-workshop__action">
                      <ExternalLink size={15} aria-hidden="true" /> {selected.format === 'pdf' ? 'Open rulebook' : 'Open full image'}
                    </a>
                  )}
                  <a className="si-workshop__action" href={assetUrl} download={downloadableName}>
                    <Download size={15} aria-hidden="true" /> Download {selected.format === 'unity3d' ? 'bundle' : selected.format.toUpperCase()}
                  </a>
                </div>
                {Boolean(selected.related?.length) && (
                  <details className="si-workshop__related">
                    <summary>Related pieces</summary>
                    <p>{selected.related?.join(' · ')}</p>
                  </details>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

export default WorkshopCollection;

