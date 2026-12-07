import React from 'react';
import { THIS_PC_PATH, getBaseName } from '../../shared/format';
import { useNativeFileIcon } from '../hooks/useFileIcon';

export type SpecialFolderKind =
  | 'desktop'
  | 'downloads'
  | 'documents'
  | 'pictures'
  | 'music'
  | 'videos'
  | 'default';

export function detectSpecialFolder(dirPath: string): SpecialFolderKind {
  const lower = dirPath.toLowerCase();
  // Only apply special folder icons to standard top-level user folders (e.g. C:\Users\<name>\Downloads)
  const match = /^[a-z]:\\users\\[^\\]+\\([^\\]+)$/.exec(lower);
  if (!match) return 'default';
  switch (match[1]) {
    case 'desktop':
      return 'desktop';
    case 'downloads':
      return 'downloads';
    case 'documents':
      return 'documents';
    case 'pictures':
      return 'pictures';
    case 'music':
      return 'music';
    case 'videos':
      return 'videos';
    default:
      return 'default';
  }
}

export const ThisPcIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="2.5"
      y="4"
      width="19"
      height="13"
      rx="2"
      fill="#E6F2FB"
      stroke="#3B78C4"
      strokeWidth="1.6"
    />
    <rect
      x="5"
      y="6.5"
      width="14"
      height="8"
      rx="1"
      fill="#3B78C4"
      opacity="0.25"
    />
    <path
      d="M9 20h6M12 17v3"
      stroke="#3B78C4"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

export const DriveIcon: React.FC<{
  size?: number;
  isOsDrive?: boolean;
}> = ({ size = 16, isOsDrive = false }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    {/* Metallic drive top */}
    <path
      d="M4.5 9.5L7 5.5h10l2.5 4H4.5z"
      fill="#D8DEE4"
      stroke="#6E7781"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    {/* Metallic drive body */}
    <rect
      x="3.5"
      y="9.5"
      width="17"
      height="8.5"
      rx="1.8"
      fill="#ECEFF2"
      stroke="#6E7781"
      strokeWidth="1.4"
    />
    {/* Front slot */}
    <rect x="6" y="13" width="6.5" height="1.6" rx="0.8" fill="#8C959F" />
    {/* Status LED / OS accent */}
    {isOsDrive ? (
      <g>
        <rect
          x="14.5"
          y="11.6"
          width="1.9"
          height="1.9"
          rx="0.3"
          fill="#0067C0"
        />
        <rect
          x="16.9"
          y="11.6"
          width="1.9"
          height="1.9"
          rx="0.3"
          fill="#0067C0"
        />
        <rect
          x="14.5"
          y="14"
          width="1.9"
          height="1.9"
          rx="0.3"
          fill="#0067C0"
        />
        <rect
          x="16.9"
          y="14"
          width="1.9"
          height="1.9"
          rx="0.3"
          fill="#0067C0"
        />
      </g>
    ) : (
      <circle cx="17.2" cy="13.8" r="1.4" fill="#107C10" />
    )}
  </svg>
);

export const FolderSvgIcon: React.FC<{
  size?: number;
  kind?: SpecialFolderKind;
  locked?: boolean;
}> = ({ size = 16, kind = 'default', locked = false }) => {
  if (locked) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M2.5 6.5A2 2 0 0 1 4.5 4.5h4.3l2 2h8.7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-11z"
          fill="#C8C8C8"
          stroke="#8A8A8A"
          strokeWidth="1.3"
        />
        <rect x="13" y="12.5" width="7" height="6" rx="1.2" fill="#5C5C5C" />
        <path
          d="M14.7 12.5v-1.4a1.8 1.8 0 1 1 3.6 0v1.4"
          stroke="#5C5C5C"
          strokeWidth="1.4"
        />
      </svg>
    );
  }

  if (kind === 'desktop') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="3"
          y="4.5"
          width="18"
          height="12"
          rx="2"
          fill="#DCEEFF"
          stroke="#0067C0"
          strokeWidth="1.5"
        />
        <path
          d="M8.5 19.5h7M12 16.5v3"
          stroke="#0067C0"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === 'downloads') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="3.5"
          y="3.5"
          width="17"
          height="17"
          rx="3.5"
          fill="#E6F2FB"
          stroke="#0078D4"
          strokeWidth="1.4"
        />
        <path
          d="M12 7v8m0 0l-3.5-3.5M12 15l3.5-3.5M7.5 17.5h9"
          stroke="#0078D4"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (kind === 'documents') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M6 3.5h8l4.5 4.5v12.5a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5z"
          fill="#EEF4FA"
          stroke="#2B6CB0"
          strokeWidth="1.4"
        />
        <path
          d="M14 3.5V8h4.5"
          stroke="#2B6CB0"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path
          d="M8 11.5h8M8 14.5h8M8 17.5h5"
          stroke="#2B6CB0"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === 'pictures') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="3"
          y="4.5"
          width="18"
          height="15"
          rx="2"
          fill="#F3EEFA"
          stroke="#8764B8"
          strokeWidth="1.5"
        />
        <circle cx="8.5" cy="9.5" r="1.6" fill="#8764B8" />
        <path
          d="M4.5 17.5l4.5-4.5 3 2.8 3.2-3.8 4.3 5.5H4.5z"
          fill="#8764B8"
          opacity="0.65"
        />
      </svg>
    );
  }

  if (kind === 'music') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="3.5"
          y="3.5"
          width="17"
          height="17"
          rx="3.5"
          fill="#FBEAF8"
          stroke="#C239B3"
          strokeWidth="1.4"
        />
        <path
          d="M10.5 15.8V9.2l6-1.4v6.6"
          stroke="#C239B3"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8.8" cy="15.8" r="1.7" fill="#C239B3" />
        <circle cx="14.8" cy="14.4" r="1.7" fill="#C239B3" />
      </svg>
    );
  }

  if (kind === 'videos') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="3"
          y="5"
          width="18"
          height="14"
          rx="2.2"
          fill="#FDF0EB"
          stroke="#D83B01"
          strokeWidth="1.5"
        />
        <path d="M10 9.2l5.5 2.8-5.5 2.8V9.2z" fill="#D83B01" />
      </svg>
    );
  }

  // Classic Windows 11 warm amber folder
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      {/* Back tab */}
      <path
        d="M2.5 6.5A1.8 1.8 0 0 1 4.3 4.7h4.5l1.9 2h9a1.8 1.8 0 0 1 1.8 1.8v2H2.5v-4z"
        fill="#E09F00"
      />
      {/* Front flap */}
      <rect
        x="2.5"
        y="8"
        width="19"
        height="11.5"
        rx="1.8"
        fill="#F7C948"
        stroke="#D49400"
        strokeWidth="1.1"
      />
      {/* Subtle top highlight */}
      <path
        d="M4 9.3h16"
        stroke="#FFE28A"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
};

type FileCategory =
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'word'
  | 'excel'
  | 'ppt'
  | 'text'
  | 'archive'
  | 'code'
  | 'config'
  | 'script'
  | 'exe'
  | 'font'
  | 'binary'
  | 'generic';

const EXT_CATEGORY: Record<string, FileCategory> = {
  // Images
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.gif': 'image',
  '.webp': 'image',
  '.bmp': 'image',
  '.svg': 'image',
  '.heic': 'image',
  '.psd': 'image',
  '.tif': 'image',
  '.tiff': 'image',
  '.avif': 'image',
  // Video
  '.mp4': 'video',
  '.mkv': 'video',
  '.avi': 'video',
  '.mov': 'video',
  '.webm': 'video',
  '.wmv': 'video',
  '.flv': 'video',
  '.m4v': 'video',
  // Audio
  '.mp3': 'audio',
  '.wav': 'audio',
  '.flac': 'audio',
  '.aac': 'audio',
  '.ogg': 'audio',
  '.m4a': 'audio',
  '.wma': 'audio',
  // PDF & Office
  '.pdf': 'pdf',
  '.doc': 'word',
  '.docx': 'word',
  '.odt': 'word',
  '.xls': 'excel',
  '.xlsx': 'excel',
  '.csv': 'excel',
  '.ods': 'excel',
  '.ppt': 'ppt',
  '.pptx': 'ppt',
  '.odp': 'ppt',
  // Text
  '.txt': 'text',
  '.md': 'text',
  '.rtf': 'text',
  '.log': 'text',
  // Archives
  '.zip': 'archive',
  '.rar': 'archive',
  '.7z': 'archive',
  '.tar': 'archive',
  '.gz': 'archive',
  '.xz': 'archive',
  '.bz2': 'archive',
  '.iso': 'archive',
  // Code
  '.ts': 'code',
  '.tsx': 'code',
  '.js': 'code',
  '.jsx': 'code',
  '.mjs': 'code',
  '.cjs': 'code',
  '.mts': 'code',
  '.py': 'code',
  '.cs': 'code',
  '.cpp': 'code',
  '.c': 'code',
  '.h': 'code',
  '.go': 'code',
  '.rs': 'code',
  '.java': 'code',
  '.kt': 'code',
  '.php': 'code',
  '.rb': 'code',
  '.html': 'code',
  '.htm': 'code',
  '.css': 'code',
  '.scss': 'code',
  '.sql': 'code',
  '.vue': 'code',
  '.svelte': 'code',
  // Config & Data
  '.json': 'config',
  '.yaml': 'config',
  '.yml': 'config',
  '.toml': 'config',
  '.xml': 'config',
  '.ini': 'config',
  '.env': 'config',
  '.lock': 'config',
  '.cfg': 'config',
  '.conf': 'config',
  // Scripts
  '.bat': 'script',
  '.cmd': 'script',
  '.ps1': 'script',
  '.sh': 'script',
  '.bash': 'script',
  // Executables
  '.exe': 'exe',
  '.msi': 'exe',
  '.appx': 'exe',
  // Fonts
  '.ttf': 'font',
  '.otf': 'font',
  '.woff': 'font',
  '.woff2': 'font',
  // Binary / System / DB
  '.dll': 'binary',
  '.sys': 'binary',
  '.bin': 'binary',
  '.dat': 'binary',
  '.db': 'binary',
  '.sqlite': 'binary',
  '.sqlite3': 'binary',
};

export function getFileCategory(ext: string): FileCategory {
  return EXT_CATEGORY[ext.toLowerCase()] ?? 'generic';
}

const DocShell: React.FC<{
  size: number;
  stroke: string;
  fill?: string;
  children?: React.ReactNode;
}> = ({ size, stroke, fill = '#FFFFFF', children }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M5.5 3h8.2L18.5 7.8V19.5A1.5 1.5 0 0 1 17 21H5.5A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3z"
      fill={fill}
      stroke={stroke}
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path
      d="M13.5 3v4.8h5"
      stroke={stroke}
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
    {children}
  </svg>
);

const FileCategorySvg: React.FC<{ category: FileCategory; size: number }> = ({
  category,
  size,
}) => {
  switch (category) {
    case 'image':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="4"
            width="18"
            height="16"
            rx="2"
            fill="#F5EFFC"
            stroke="#8764B8"
            strokeWidth="1.4"
          />
          <circle cx="8.5" cy="9" r="1.6" fill="#8764B8" />
          <path
            d="M4.5 18l4.5-4.8 3 2.8 3.2-3.8 4.3 5.8H4.5z"
            fill="#8764B8"
            opacity="0.7"
          />
        </svg>
      );
    case 'video':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="4.5"
            width="18"
            height="15"
            rx="2.2"
            fill="#FDF0EB"
            stroke="#D83B01"
            strokeWidth="1.4"
          />
          <path d="M9.8 8.8l6 3.2-6 3.2V8.8z" fill="#D83B01" />
        </svg>
      );
    case 'audio':
      return (
        <DocShell size={size} stroke="#C239B3" fill="#FDF2FB">
          <path
            d="M10.5 16.5v-5.2l4.5-1.1v5.2"
            stroke="#C239B3"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="9.2" cy="16.5" r="1.4" fill="#C239B3" />
          <circle cx="13.7" cy="15.4" r="1.4" fill="#C239B3" />
        </DocShell>
      );
    case 'pdf':
      return (
        <DocShell size={size} stroke="#C42B1C" fill="#FFF5F5">
          <rect
            x="5.5"
            y="12"
            width="11.5"
            height="5.5"
            rx="1"
            fill="#C42B1C"
          />
          <text
            x="11.25"
            y="16.2"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="4.8"
            fontWeight="700"
            fontFamily="Segoe UI, sans-serif"
          >
            PDF
          </text>
        </DocShell>
      );
    case 'word':
      return (
        <DocShell size={size} stroke="#185ABD" fill="#F0F6FC">
          <rect x="6" y="11.5" width="10.5" height="6" rx="1" fill="#185ABD" />
          <text
            x="11.25"
            y="16"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="5.4"
            fontWeight="700"
            fontFamily="Segoe UI, sans-serif"
          >
            W
          </text>
        </DocShell>
      );
    case 'excel':
      return (
        <DocShell size={size} stroke="#107C41" fill="#F0FAF4">
          <rect
            x="6.5"
            y="11.2"
            width="9.5"
            height="6.5"
            rx="0.8"
            stroke="#107C41"
            strokeWidth="1.2"
            fill="#DFF5E7"
          />
          <path
            d="M6.5 14.4h9.5M11.2 11.2v6.5"
            stroke="#107C41"
            strokeWidth="1.1"
          />
        </DocShell>
      );
    case 'ppt':
      return (
        <DocShell size={size} stroke="#C43E1C" fill="#FFF4F0">
          <rect x="6" y="11.5" width="10.5" height="6" rx="1" fill="#C43E1C" />
          <text
            x="11.25"
            y="16"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="5.4"
            fontWeight="700"
            fontFamily="Segoe UI, sans-serif"
          >
            P
          </text>
        </DocShell>
      );
    case 'text':
      return (
        <DocShell size={size} stroke="#5C5C5C" fill="#FAFAFA">
          <path
            d="M7.2 11h8M7.2 14h8M7.2 17h5"
            stroke="#5C5C5C"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </DocShell>
      );
    case 'archive':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="3.5"
            y="4.5"
            width="17"
            height="15.5"
            rx="2"
            fill="#FBF5E6"
            stroke="#8E6B23"
            strokeWidth="1.4"
          />
          <path
            d="M11.2 5v14.5"
            stroke="#8E6B23"
            strokeWidth="1.6"
            strokeDasharray="1.8 1.8"
          />
          <rect
            x="9.8"
            y="10.5"
            width="4.4"
            height="3.2"
            rx="0.8"
            fill="#8E6B23"
          />
        </svg>
      );
    case 'code':
      return (
        <DocShell size={size} stroke="#0078D4" fill="#F0F8FF">
          <path
            d="M9 12.2L6.8 14.4 9 16.6M13.5 12.2l2.2 2.2-2.2 2.2M12 11.4l-1.5 6"
            stroke="#0078D4"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </DocShell>
      );
    case 'config':
      return (
        <DocShell size={size} stroke="#038387" fill="#EFFAFA">
          <text
            x="11.2"
            y="16.5"
            textAnchor="middle"
            fill="#038387"
            fontSize="7"
            fontWeight="700"
            fontFamily="Consolas, monospace"
          >
            {'{}'}
          </text>
        </DocShell>
      );
    case 'script':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="4.5"
            width="18"
            height="15"
            rx="2"
            fill="#2B2B2B"
            stroke="#1F1F1F"
            strokeWidth="1.3"
          />
          <path
            d="M6.8 10l3 2.3-3 2.3M11.5 14.8h5"
            stroke="#FFFFFF"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'exe':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="3"
            y="4.5"
            width="18"
            height="15"
            rx="2"
            fill="#EBF4FC"
            stroke="#0067C0"
            strokeWidth="1.4"
          />
          <path d="M3 8.5h18" stroke="#0067C0" strokeWidth="1.3" />
          <circle cx="6" cy="6.5" r="0.8" fill="#0067C0" />
          <circle cx="8.5" cy="6.5" r="0.8" fill="#0067C0" />
        </svg>
      );
    case 'font':
      return (
        <DocShell size={size} stroke="#4F6BED" fill="#F2F4FF">
          <text
            x="11.2"
            y="16.8"
            textAnchor="middle"
            fill="#4F6BED"
            fontSize="6.8"
            fontWeight="700"
            fontFamily="Georgia, serif"
          >
            Aa
          </text>
        </DocShell>
      );
    case 'binary':
      return (
        <DocShell size={size} stroke="#7A7A7A" fill="#F5F5F5">
          <circle
            cx="11.2"
            cy="14.5"
            r="2.2"
            stroke="#7A7A7A"
            strokeWidth="1.4"
          />
          <path
            d="M11.2 11v1.2M11.2 16.8V18M7.8 14.5H9M13.4 14.5h1.2"
            stroke="#7A7A7A"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </DocShell>
      );
    default:
      return <DocShell size={size} stroke="#8A8A8A" fill="#FFFFFF" />;
  }
};

export interface ObjectIconProps {
  path: string;
  isDirectory: boolean;
  extension: string;
  isAccessDenied?: boolean;
  size?: number;
}

/**
 * Unified Fluent-style icon component for files & folders.
 * Uses native Windows shell icons only for .exe/.msi/.ico/.lnk/.url where each app has its own logo.
 */
export const ObjectIcon: React.FC<ObjectIconProps> = React.memo(
  ({ path, isDirectory, extension, isAccessDenied = false, size = 16 }) => {
    const nativeSize = size >= 40 ? 'large' : size >= 24 ? 'normal' : 'small';
    const nativeUrl = useNativeFileIcon(
      path,
      isDirectory,
      extension,
      nativeSize,
    );

    if (nativeUrl) {
      return (
        <img
          src={nativeUrl}
          alt=""
          style={{ width: size, height: size, objectFit: 'contain' }}
          draggable={false}
        />
      );
    }

    if (isDirectory) {
      const kind = detectSpecialFolder(path);
      return <FolderSvgIcon size={size} kind={kind} locked={isAccessDenied} />;
    }

    return (
      <FileCategorySvg category={getFileCategory(extension)} size={size} />
    );
  },
);

/**
 * Location-aware icon for Tabs and Sidebar folders (handles This PC, Drive roots, Special folders, normal folders).
 */
export const LocationIcon: React.FC<{ path: string; size?: number }> = ({
  path,
  size = 15,
}) => {
  if (path === THIS_PC_PATH) {
    return <ThisPcIcon size={size} />;
  }
  if (/^[a-zA-Z]:\\?$/.test(path)) {
    const letter = path[0].toUpperCase();
    return <DriveIcon size={size} isOsDrive={letter === 'C'} />;
  }
  const kind = detectSpecialFolder(path);
  // Also fallback to base name check for pinned special folders if outside C:\Users
  const base = getBaseName(path).toLowerCase();
  const resolvedKind: SpecialFolderKind =
    kind !== 'default'
      ? kind
      : base === 'downloads'
        ? 'downloads'
        : base === 'desktop'
          ? 'desktop'
          : base === 'documents'
            ? 'documents'
            : base === 'pictures'
              ? 'pictures'
              : base === 'music'
                ? 'music'
                : base === 'videos'
                  ? 'videos'
                  : 'default';

  return <FolderSvgIcon size={size} kind={resolvedKind} />;
};
