import koffi from 'koffi';
import path from 'node:path';
import type { DriveInfo } from '../../shared/types';

// Lazy-initialized Win32 bindings so unit tests on non-Windows or without native calls stay clean
interface Win32RawEntry {
  name: string;
  attributes: number;
  size: number;
  createdAt: number;
  modifiedAt: number;
}

export interface Win32EnumResult {
  entries: Win32RawEntry[];
  accessDenied: boolean;
  errorCode?: number;
}

const FILETIME_EPOCH_DIFF_MS = 11644473600000;
const ERROR_ACCESS_DENIED = 5;
const FIND_EX_INFO_BASIC = 1;
const FIND_EX_SEARCH_NAME_MATCH = 0;
const FIND_FIRST_EX_LARGE_FETCH = 2;

const CF_HDROP = 15;
const GMEM_MOVEABLE = 0x0002;
const GMEM_ZEROINIT = 0x0040;
const DROPEFFECT_COPY = 1;
const DROPEFFECT_MOVE = 2;
const SEE_MASK_INVOKEIDLIST = 0x0000000c;
const SW_SHOW = 5;

function fileTimeToMs(low: number, high: number): number {
  if (low === 0 && high === 0) return 0;
  const ticks = high * 4294967296 + low;
  const ms = Math.floor(ticks / 10000) - FILETIME_EPOCH_DIFF_MS;
  return ms > 0 ? ms : 0;
}

function toLongPath(p: string): string {
  if (p.startsWith('\\\\?\\')) return p;
  if (p.startsWith('\\\\')) {
    return `\\\\?\\UNC\\${p.slice(2)}`;
  }
  return p.length > 240 ? `\\\\?\\${p}` : p;
}

function decodeUtf16Array(arr: Uint16Array | number[]): string {
  let end = 0;
  while (end < arr.length && arr[end] !== 0) {
    end++;
  }
  if (end === 0) return '';
  const slice =
    arr instanceof Uint16Array
      ? arr.subarray(0, end)
      : Uint16Array.from(arr.slice(0, end));
  return Buffer.from(slice.buffer, slice.byteOffset, slice.byteLength).toString(
    'utf16le',
  );
}

interface Win32Bindings {
  FindFirstFileExW: (
    lpFileName: string,
    fInfoLevelId: number,
    lpFindFileData: unknown,
    fSearchOp: number,
    lpSearchFilter: null,
    dwAdditionalFlags: number,
  ) => unknown;
  FindNextFileW: (hFindFile: unknown, lpFindFileData: unknown) => number;
  FindClose: (hFindFile: unknown) => number;
  GetLastError: () => number;
  GetLogicalDrives: () => number;
  GetDiskFreeSpaceExW: (
    lpDirectoryName: string,
    lpFreeBytesAvailableToCaller: BigUint64Array,
    lpTotalNumberOfBytes: BigUint64Array,
    lpTotalNumberOfFreeBytes: BigUint64Array,
  ) => number;
  GetVolumeInformationW: (
    lpRootPathName: string,
    lpVolumeNameBuffer: Uint16Array,
    nVolumeNameSize: number,
    lpVolumeSerialNumber: null,
    lpMaximumComponentLength: null,
    lpFileSystemFlags: null,
    lpFileSystemNameBuffer: null,
    nFileSystemNameSize: number,
  ) => number;
  ShellExecuteExW: (pExecInfo: unknown) => number;
  shellExecuteInfoSize: number;
  OpenClipboard: (hWndNewOwner: null) => number;
  EmptyClipboard: () => number;
  SetClipboardData: (uFormat: number, hMem: unknown) => unknown;
  GetClipboardData: (uFormat: number) => unknown;
  CloseClipboard: () => number;
  RegisterClipboardFormatW: (lpszFormat: string) => number;
  GlobalAlloc: (uFlags: number, dwBytes: number) => unknown;
  GlobalLock: (hMem: unknown) => unknown;
  GlobalUnlock: (hMem: unknown) => number;
  GlobalFree: (hMem: unknown) => unknown;
  DragQueryFileW: (
    hDrop: unknown,
    iFile: number,
    lpszFile: Uint16Array | null,
    cch: number,
  ) => number;
  preferredDropEffectFormat: number;
}

let cachedBindings: Win32Bindings | null = null;

function getBindings(): Win32Bindings {
  if (cachedBindings) return cachedBindings;

  const kernel32 = koffi.load('kernel32.dll');
  const shell32 = koffi.load('shell32.dll');
  const user32 = koffi.load('user32.dll');

  const FILETIME = koffi.struct('FILETIME', {
    dwLowDateTime: 'uint32',
    dwHighDateTime: 'uint32',
  });

  const WIN32_FIND_DATAW = koffi.struct('WIN32_FIND_DATAW', {
    dwFileAttributes: 'uint32',
    ftCreationTime: FILETIME,
    ftLastAccessTime: FILETIME,
    ftLastWriteTime: FILETIME,
    nFileSizeHigh: 'uint32',
    nFileSizeLow: 'uint32',
    dwReserved0: 'uint32',
    dwReserved1: 'uint32',
    cFileName: koffi.array('uint16', 260),
    cAlternateFileName: koffi.array('uint16', 14),
  });

  const SHELLEXECUTEINFOW = koffi.struct('SHELLEXECUTEINFOW', {
    cbSize: 'uint32',
    fMask: 'uint32',
    hwnd: 'void *',
    lpVerb: 'str16',
    lpFile: 'str16',
    lpParameters: 'str16',
    lpDirectory: 'str16',
    nShow: 'int',
    hInstApp: 'void *',
    lpIDList: 'void *',
    lpClass: 'str16',
    hkeyClass: 'void *',
    dwHotKey: 'uint32',
    hIconOrMonitor: 'void *',
    hProcess: 'void *',
  });

  const FindFirstFileExW = kernel32.func('FindFirstFileExW', 'void *', [
    'str16',
    'int',
    koffi.out(koffi.pointer(WIN32_FIND_DATAW)),
    'int',
    'void *',
    'uint32',
  ]);
  const FindNextFileW = kernel32.func('FindNextFileW', 'int', [
    'void *',
    koffi.out(koffi.pointer(WIN32_FIND_DATAW)),
  ]);
  const FindClose = kernel32.func('FindClose', 'int', ['void *']);
  const GetLastError = kernel32.func('GetLastError', 'uint32', []);
  const GetLogicalDrives = kernel32.func('GetLogicalDrives', 'uint32', []);
  const GetDiskFreeSpaceExW = kernel32.func('GetDiskFreeSpaceExW', 'int', [
    'str16',
    koffi.out(koffi.pointer('uint64')),
    koffi.out(koffi.pointer('uint64')),
    koffi.out(koffi.pointer('uint64')),
  ]);
  const GetVolumeInformationW = kernel32.func('GetVolumeInformationW', 'int', [
    'str16',
    koffi.out(koffi.pointer('uint16')),
    'uint32',
    'void *',
    'void *',
    'void *',
    'void *',
    'uint32',
  ]);

  const ShellExecuteExW = shell32.func('ShellExecuteExW', 'int', [
    koffi.inout(koffi.pointer(SHELLEXECUTEINFOW)),
  ]);

  const OpenClipboard = user32.func('OpenClipboard', 'int', ['void *']);
  const EmptyClipboard = user32.func('EmptyClipboard', 'int', []);
  const SetClipboardData = user32.func('SetClipboardData', 'void *', [
    'uint32',
    'void *',
  ]);
  const GetClipboardData = user32.func('GetClipboardData', 'void *', [
    'uint32',
  ]);
  const CloseClipboard = user32.func('CloseClipboard', 'int', []);
  const RegisterClipboardFormatW = user32.func(
    'RegisterClipboardFormatW',
    'uint32',
    ['str16'],
  );

  const GlobalAlloc = kernel32.func('GlobalAlloc', 'void *', [
    'uint32',
    'size_t',
  ]);
  const GlobalLock = kernel32.func('GlobalLock', 'void *', ['void *']);
  const GlobalUnlock = kernel32.func('GlobalUnlock', 'int', ['void *']);
  const GlobalFree = kernel32.func('GlobalFree', 'void *', ['void *']);

  const DragQueryFileW = shell32.func('DragQueryFileW', 'uint32', [
    'void *',
    'uint32',
    koffi.out(koffi.pointer('uint16')),
    'uint32',
  ]);

  const preferredDropEffectFormat = RegisterClipboardFormatW(
    'Preferred DropEffect',
  );

  cachedBindings = {
    FindFirstFileExW,
    FindNextFileW,
    FindClose,
    GetLastError,
    GetLogicalDrives,
    GetDiskFreeSpaceExW,
    GetVolumeInformationW,
    ShellExecuteExW,
    shellExecuteInfoSize: koffi.sizeof(SHELLEXECUTEINFOW),
    OpenClipboard,
    EmptyClipboard,
    SetClipboardData,
    GetClipboardData,
    CloseClipboard,
    RegisterClipboardFormatW,
    GlobalAlloc,
    GlobalLock,
    GlobalUnlock,
    GlobalFree,
    DragQueryFileW,
    preferredDropEffectFormat,
  };
  return cachedBindings;
}

function isInvalidHandle(handle: unknown): boolean {
  if (!handle) return true;
  const addr = koffi.address(handle);
  // INVALID_HANDLE_VALUE is (HANDLE)-1 => 0xffffffffffffffffn on x64 or 0xffffffffn on x86
  return addr === 0xffffffffffffffffn || addr === 0xffffffffn || addr === 0n;
}

export function enumerateDirectoryWin32(dirPath: string): Win32EnumResult {
  const b = getBindings();
  const base = dirPath.endsWith('\\') ? dirPath : `${dirPath}\\`;
  const searchPattern = toLongPath(`${base}*`);
  const data: Record<string, unknown> = {};

  const handle = b.FindFirstFileExW(
    searchPattern,
    FIND_EX_INFO_BASIC,
    data,
    FIND_EX_SEARCH_NAME_MATCH,
    null,
    FIND_FIRST_EX_LARGE_FETCH,
  );

  if (isInvalidHandle(handle)) {
    const err = b.GetLastError();
    return {
      entries: [],
      accessDenied: err === ERROR_ACCESS_DENIED,
      errorCode: err,
    };
  }

  const entries: Win32RawEntry[] = [];
  try {
    do {
      const name = decodeUtf16Array(data.cFileName as Uint16Array);
      if (name && name !== '.' && name !== '..') {
        const attributes = data.dwFileAttributes as number;
        const sizeHigh = data.nFileSizeHigh as number;
        const sizeLow = data.nFileSizeLow as number;
        const size = sizeHigh * 4294967296 + sizeLow;
        const creation = data.ftCreationTime as {
          dwLowDateTime: number;
          dwHighDateTime: number;
        };
        const write = data.ftLastWriteTime as {
          dwLowDateTime: number;
          dwHighDateTime: number;
        };
        entries.push({
          name,
          attributes,
          size,
          createdAt: fileTimeToMs(
            creation.dwLowDateTime,
            creation.dwHighDateTime,
          ),
          modifiedAt: fileTimeToMs(write.dwLowDateTime, write.dwHighDateTime),
        });
      }
    } while (b.FindNextFileW(handle, data) !== 0);
  } finally {
    b.FindClose(handle);
  }

  return { entries, accessDenied: false };
}

export function listDrivesWin32(): DriveInfo[] {
  const b = getBindings();
  const mask = b.GetLogicalDrives();
  const drives: DriveInfo[] = [];

  for (let i = 0; i < 26; i++) {
    if ((mask & (1 << i)) === 0) continue;
    const letter = String.fromCharCode(65 + i);
    const root = `${letter}:\\`;
    const freeAvail = new BigUint64Array(1);
    const total = new BigUint64Array(1);
    const totalFree = new BigUint64Array(1);

    const okSpace = b.GetDiskFreeSpaceExW(root, freeAvail, total, totalFree);
    const totalBytes = okSpace ? Number(total[0]) : 0;
    const freeBytes = okSpace ? Number(freeAvail[0]) : 0;

    const volBuf = new Uint16Array(261);
    const okVol = b.GetVolumeInformationW(
      root,
      volBuf,
      260,
      null,
      null,
      null,
      null,
      0,
    );
    const label = okVol ? decodeUtf16Array(volBuf) : '';

    drives.push({
      letter,
      path: root,
      label: label || 'Local Disk',
      totalBytes,
      freeBytes,
      usedBytes: Math.max(0, totalBytes - freeBytes),
    });
  }

  return drives;
}

export function showPropertiesWin32(targetPath: string): boolean {
  const b = getBindings();
  const info = {
    cbSize: b.shellExecuteInfoSize,
    fMask: SEE_MASK_INVOKEIDLIST,
    hwnd: null,
    lpVerb: 'properties',
    lpFile: path.resolve(targetPath),
    lpParameters: null,
    lpDirectory: null,
    nShow: SW_SHOW,
    hInstApp: null,
    lpIDList: null,
    lpClass: null,
    hkeyClass: null,
    dwHotKey: 0,
    hIconOrMonitor: null,
    hProcess: null,
  };
  return b.ShellExecuteExW(info) !== 0;
}

export function setWindowsFileClipboard(
  paths: string[],
  mode: 'copy' | 'cut',
): boolean {
  if (paths.length === 0) return false;
  const b = getBindings();

  // DROPFILES struct is 20 bytes:
  // DWORD pFiles (20), POINT pt (0,0), BOOL fNC (0), BOOL fWide (1)
  const resolved = paths.map((p) => path.resolve(p));
  const joined = `${resolved.join('\0')}\0\0`;
  const strBuf = Buffer.from(joined, 'utf16le');
  const dropSize = 20 + strBuf.length;
  const dropBuf = Buffer.alloc(dropSize);
  dropBuf.writeUInt32LE(20, 0); // pFiles
  dropBuf.writeInt32LE(0, 4); // pt.x
  dropBuf.writeInt32LE(0, 8); // pt.y
  dropBuf.writeUInt32LE(0, 12); // fNC
  dropBuf.writeUInt32LE(1, 16); // fWide = TRUE
  strBuf.copy(dropBuf, 20);

  if (b.OpenClipboard(null) === 0) return false;
  try {
    b.EmptyClipboard();

    const hDrop = b.GlobalAlloc(GMEM_MOVEABLE | GMEM_ZEROINIT, dropSize);
    if (!hDrop) return false;
    const pDrop = b.GlobalLock(hDrop);
    if (!pDrop) {
      b.GlobalFree(hDrop);
      return false;
    }
    koffi.encode(pDrop, koffi.array('uint8', dropSize), dropBuf);
    b.GlobalUnlock(hDrop);
    if (!b.SetClipboardData(CF_HDROP, hDrop)) {
      b.GlobalFree(hDrop);
      return false;
    }

    // Set Preferred DropEffect so Windows Explorer knows Copy vs Cut
    if (b.preferredDropEffectFormat) {
      const hEffect = b.GlobalAlloc(GMEM_MOVEABLE | GMEM_ZEROINIT, 4);
      if (hEffect) {
        const pEffect = b.GlobalLock(hEffect);
        if (pEffect) {
          const effectBuf = Buffer.alloc(4);
          effectBuf.writeUInt32LE(
            mode === 'cut' ? DROPEFFECT_MOVE : DROPEFFECT_COPY,
            0,
          );
          koffi.encode(pEffect, koffi.array('uint8', 4), effectBuf);
          b.GlobalUnlock(hEffect);
          if (!b.SetClipboardData(b.preferredDropEffectFormat, hEffect)) {
            b.GlobalFree(hEffect);
          }
        } else {
          b.GlobalFree(hEffect);
        }
      }
    }
    return true;
  } finally {
    b.CloseClipboard();
  }
}

export function getWindowsFileClipboard(): {
  mode: 'copy' | 'cut';
  paths: string[];
} | null {
  const b = getBindings();
  if (b.OpenClipboard(null) === 0) return null;
  try {
    const hDrop = b.GetClipboardData(CF_HDROP);
    if (!hDrop) return null;

    const count = b.DragQueryFileW(hDrop, 0xffffffff, null, 0);
    if (count === 0) return null;

    const paths: string[] = [];
    for (let i = 0; i < count; i++) {
      const len = b.DragQueryFileW(hDrop, i, null, 0);
      if (len === 0) continue;
      const buf = new Uint16Array(len + 1);
      b.DragQueryFileW(hDrop, i, buf, len + 1);
      const filePath = decodeUtf16Array(buf);
      if (filePath) paths.push(filePath);
    }

    let mode: 'copy' | 'cut' = 'copy';
    if (b.preferredDropEffectFormat) {
      const hEffect = b.GetClipboardData(b.preferredDropEffectFormat);
      if (hEffect) {
        const pEffect = b.GlobalLock(hEffect);
        if (pEffect) {
          const val = koffi.decode(pEffect, 'uint32') as number;
          b.GlobalUnlock(hEffect);
          if ((val & DROPEFFECT_MOVE) !== 0 && (val & DROPEFFECT_COPY) === 0) {
            mode = 'cut';
          }
        }
      }
    }

    return paths.length > 0 ? { mode, paths } : null;
  } finally {
    b.CloseClipboard();
  }
}
