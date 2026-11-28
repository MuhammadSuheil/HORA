import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useWorkspace } from '../lib/store';
import { allItems, ATTACHMENT_SCHEME, isImageSource, linkTarget, type Item } from '../lib/model';
import { rewriteOutsideCode, splitFrontmatter } from '../lib/importer';
import { openLinkedFile } from '../lib/files';
import { FileGlyph } from './FileGlyph';

const escapeLabel = (value: string) => value.replace(/[[\]]/g, '');

/**
 * Renders a note. Beyond GitHub-flavoured Markdown it understands Obsidian-style syntax:
 * - frontmatter, shown as a small properties table;
 * - [[Note]], [[Note|alias]], [[Note#Heading]] links, and ![[image.png]] / ![[Note]] embeds;
 * - attachment: links to stored images (shown inline) and linked files (opened with their own app).
 */
export function Markdown({ content }: { content: string }) {
  const workspace = useWorkspace(state => state.workspace)!; const navigate = useNavigate();
  const items = allItems(workspace); const byId = new Map(items.map(item => [item.id, item]));
  const findNote = (title: string) => items.find(item => item.type === 'note' && item.title.toLowerCase() === title.toLowerCase());
  const findAsset = (name: string) => items.find(item => (item.type === 'attachment' || item.type === 'file') && item.title.toLowerCase() === name.toLowerCase());
  const { properties, body } = splitFrontmatter(content);
  const linked = rewriteOutsideCode(body, chunk => chunk
    .replace(/!\[\[([^\]\n]+)\]\]/g, (_, inner: string) => {
      const [target, alias] = inner.split('|'); const asset = findAsset(target.trim());
      const label = escapeLabel(alias && !/^\d+(x\d+)?$/.test(alias.trim()) ? alias.trim() : target.trim());
      if (asset) return asset.type === 'attachment' ? `![${label}](${ATTACHMENT_SCHEME}${asset.id})` : `[${label}](${ATTACHMENT_SCHEME}${asset.id})`;
      const note = findNote(linkTarget(inner)); return note ? `[${escapeLabel(note.title)}](#note/${note.id})` : `**${label}**`;
    })
    .replace(/\[\[([^\]\n]+)\]\]/g, (_, inner: string) => {
      const pipe = inner.indexOf('|'); const label = escapeLabel(pipe >= 0 ? inner.slice(pipe + 1).trim() : inner.trim());
      const note = findNote(linkTarget(inner)); return note ? `[${label}](#note/${note.id})` : `**${label}**`;
    }));
  const asset = (url?: string): Item | undefined => url?.startsWith(ATTACHMENT_SCHEME) ? byId.get(url.slice(ATTACHMENT_SCHEME.length)) : undefined;
  return <div className="markdown">
    {properties.length > 0 && <dl className="note-properties-table">{properties.map(([key, value], index) => <div key={`${key}-${index}`}><dt>{key}</dt><dd>{value || '—'}</dd></div>)}</dl>}
    <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={url => url.startsWith(ATTACHMENT_SCHEME) || url.startsWith('#note/') ? url : defaultUrlTransform(url)} components={{
      a: ({ href, children }) => {
        if (href?.startsWith(ATTACHMENT_SCHEME)) {
          const item = asset(href);
          if (!item) return <span className="attachment-link missing" title="This attachment was removed">{children}</span>;
          return <a href={href} className="attachment-link" title={item.type === 'file' ? item.content : item.title} onClick={event => { event.preventDefault(); if (item.type === 'file') openLinkedFile(item); else navigate(`/note/${item.id}`); }}>{item.type === 'file' && <FileGlyph name={item.title} size={14}/>}{children}</a>;
        }
        return <a href={href} onClick={event => { event.preventDefault(); if (href?.startsWith('#note/')) navigate(`/note/${href.slice(6)}`); else if (href && /^https?:\/\//i.test(href)) void api.openExternal(href).catch(() => useWorkspace.getState().notify('This link could not be opened.', true)); }}>{children}</a>;
      },
      img: ({ src, alt }) => {
        const source = typeof src === 'string' ? src : '';
        const item = asset(source); const url = item?.type === 'attachment' ? item.content : isImageSource(source) ? source : '';
        if (url) return <img className="markdown-image" src={url} alt={alt || item?.title || ''} loading="lazy" decoding="async" onDoubleClick={() => { if (item) navigate(`/note/${item.id}`); }}/>;
        if (item?.type === 'file') return <a href={source} className="attachment-link" onClick={event => { event.preventDefault(); openLinkedFile(item); }}><FileGlyph name={item.title} size={14}/>{alt || item.title}</a>;
        // Web images aren't loaded (HORA makes no network requests); show where the image would be.
        return <span className="markdown-image-link">Image: {alt || source}</span>;
      },
    }}>{linked}</ReactMarkdown>
  </div>;
}
