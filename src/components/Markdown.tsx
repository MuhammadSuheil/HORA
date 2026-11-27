import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useWorkspace } from '../lib/store';
import { allItems } from '../lib/model';

export function Markdown({ content }: { content: string }) {
  const workspace = useWorkspace(state => state.workspace)!; const navigate = useNavigate();
  const notes = allItems(workspace).filter(item => item.type === 'note');
  const linked = content.replace(/\[\[([^\]\n]+)\]\]/g, (_, title: string) => {
    const note = notes.find(item => item.title.toLowerCase() === title.trim().toLowerCase());
    return note ? `[${title.replace(/[[\]]/g, '')}](#note/${note.id})` : `**${title}**`;
  });
  return <div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{
    a: ({ href, children }) => <a href={href} onClick={event => { event.preventDefault(); if (href?.startsWith('#note/')) navigate(`/note/${href.slice(6)}`); else if (href && /^https?:\/\//i.test(href)) void api.openExternal(href).catch(() => useWorkspace.getState().notify('This link could not be opened.', true)); }}>{children}</a>,
    img: ({ src, alt }) => <span className="markdown-image-link">Image: {alt || src} <small>(add images through Shelter)</small></span>,
  }}>{linked}</ReactMarkdown></div>;
}
