import { createElement } from 'react';
import { File, FileArchive, FileAudio, FileCode, FileImage, FileSpreadsheet, FileText, FileVideo, Presentation, type LucideIcon } from 'lucide-react';
import { fileExtension } from '../lib/model';

const groups: [LucideIcon, string[]][] = [
  [FileText, ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'pages', 'epub']],
  [FileSpreadsheet, ['xls', 'xlsx', 'xlsm', 'csv', 'ods', 'numbers']],
  [Presentation, ['ppt', 'pptx', 'odp', 'key']],
  [FileArchive, ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz']],
  [FileVideo, ['mp4', 'mov', 'mkv', 'avi', 'webm', 'wmv', 'm4v']],
  [FileAudio, ['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac', 'wma']],
  [FileImage, ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'heic', 'tif', 'tiff', 'bmp', 'psd', 'ai', 'fig', 'sketch']],
  [FileCode, ['js', 'ts', 'tsx', 'jsx', 'py', 'json', 'html', 'css', 'java', 'c', 'cpp', 'cs', 'go', 'rs', 'rb', 'php', 'sql', 'xml', 'yml', 'yaml', 'sh']],
];
const icons = new Map(groups.flatMap(([icon, extensions]) => extensions.map(extension => [extension, icon] as const)));
/** A plain icon for a linked file, chosen by its extension. */
export function FileGlyph({ name, size = 16 }: { name: string; size?: number }) {
  return createElement(icons.get(fileExtension(name)) || File, { size, strokeWidth: 1.9 });
}
